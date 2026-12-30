"""Tests of news_sync.py: which issues become news and what the news contains.

Run from the root of the repository:  python3 -m unittest discover tests
Needs Pillow, like the script itself.

Faked: GitHub. FakeGitHub answers instead of urllib.request.urlopen, so no test touches the
network. The news folder is a temporary one, so the real news are never changed.
"""
import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

from PIL import Image

# news_sync.py reads both when it is imported.
os.environ["GITHUB_TOKEN"] = "secret-token"
os.environ["GITHUB_REPOSITORY"] = "liberland/fasto"
sys.path.insert(0, str(Path(__file__).parent.parent))
import news_sync  # noqa: E402

UPLOADS = "https://github.com/user-attachments/assets/"


def make_issue(number=1, **changes):
    """An open issue by the owner, as the GitHub API returns it."""
    return {
        "number": number, "state": "open", "title": "Novinka: Nová kuchyň", "body": "",
        "user": {"login": "owner"}, "created_at": "2026-11-30T23:10:00Z",
        "updated_at": "2026-12-01T08:00:00Z", **changes,
    }


def make_previous(number=1, **changes):
    """The item published from the same issue by an earlier run."""
    return {
        "id": f"issue-{number}", "date": "2026-11-30", "title": {"cs": "Starý nadpis"},
        "images": [{"src": f"news/issue-{number}/1.jpg", "w": 8, "h": 6}],
        "updated_at": "2026-12-01T08:00:00Z", **changes,
    }


def make_photo(width=8, height=6, orientation=None):
    """Bytes of a one-colour photo. orientation is the EXIF note of a phone held sideways."""
    exif = Image.Exif()
    if orientation:
        exif[0x0112] = orientation
    data = io.BytesIO()
    Image.new("RGB", (width, height), "red").save(data, "JPEG", exif=exif)
    return data.getvalue()


class FakeGitHub:
    """Answers the requests of news_sync.py and remembers them in .requests."""

    def __init__(self):
        self.issues = []
        self.permissions = {"owner": "admin"}
        self.files = {}        # address -> bytes, or the HTTP code of a refusal
        self.private = set()   # addresses that answer only with a token
        self.requests = []

    def urlopen(self, request, timeout=None):
        url = request.full_url
        with_token = request.has_header("Authorization")
        self.requests.append((url, with_token))
        if "/issues?" in url:
            page = int(url.rsplit("page=", 1)[1])
            return self.answer(self.issues[(page - 1) * 100:page * 100])
        if "/collaborators/" in url:
            login = url.split("/")[-2]
            if login not in self.permissions:
                raise self.refusal(url, 404)
            return self.answer({"permission": self.permissions[login]})
        content = self.files.get(url, 404)
        if url in self.private and not with_token:
            content = 404
        if isinstance(content, int):
            raise self.refusal(url, content)
        return io.BytesIO(content)

    @staticmethod
    def answer(data):
        return io.BytesIO(json.dumps(data).encode())

    @staticmethod
    def refusal(url, code):
        return urllib.error.HTTPError(url, code, "refused", {}, None)

    def asked_for(self, part):
        return [url for url, _ in self.requests if part in url]


class NewsSyncTest(unittest.TestCase):
    """Gives every test its own GitHub and its own empty news folder."""

    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.news_dir = self.root / "news"
        self.news_dir.mkdir()
        self.write_news([])
        (self.news_dir / "categories.json").write_text(json.dumps({
            "skrine": {"cs": "Skříně na míru"}, "obecne": {"cs": "Novinka"},
        }), encoding="utf-8")
        self.github = FakeGitHub()
        news_sync._permission_cache.clear()
        for patch in (
            mock.patch("urllib.request.urlopen", self.github.urlopen),
            mock.patch.multiple(news_sync, NEWS_DIR=self.news_dir, NEWS_FILE=self.news_dir / "news.json",
                                CATEGORIES_FILE=self.news_dir / "categories.json"),
            mock.patch.dict(os.environ, RUNNER_TEMP=str(self.root)),
        ):
            patch.start()
            self.addCleanup(patch.stop)

    def write_news(self, items):
        (self.news_dir / "news.json").write_text(json.dumps({"items": items}), encoding="utf-8")

    def write_old_photo(self, number=1):
        folder = self.news_dir / f"issue-{number}"
        folder.mkdir()
        (folder / "1.jpg").write_bytes(b"old photo")
        return folder

    def run_sync(self):
        """Run the whole script. Returns the published items and what it printed."""
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            news_sync.main()
        return json.loads((self.news_dir / "news.json").read_text(encoding="utf-8"))["items"], output.getvalue()


class LoadTest(NewsSyncTest):
    """1. Load the current news and the issues"""

    def test_categories_are_found_by_their_czech_name_in_lower_case(self):
        self.assertEqual(news_sync.load_categories(), {"skříně na míru": "skrine", "novinka": "obecne"})

    def test_all_pages_of_issues_are_read(self):
        # GitHub gives at most 100 issues at once. Without the next page, older news would vanish.
        self.github.issues = [make_issue(n) for n in range(1, 102)]

        issues = news_sync.fetch_issues()

        self.assertEqual(len(issues), 101)
        self.assertEqual(issues[-1]["number"], 101)

    def test_exactly_one_full_page_is_read_to_the_end(self):
        # Limit case: a full page can be the last one, so one more, empty page is asked for.
        self.github.issues = [make_issue(n) for n in range(1, 101)]

        issues = news_sync.fetch_issues()

        self.assertEqual(len(issues), 100)
        self.assertEqual(len(self.github.asked_for("/issues?")), 2)

    def test_pull_requests_are_not_news(self):
        # The API lists pull requests among issues, and they can have the same label.
        self.github.issues = [make_issue(1, pull_request={"url": "x"}), make_issue(2)]

        issues = news_sync.fetch_issues()

        self.assertEqual([i["number"] for i in issues], [2])


class PermissionTest(NewsSyncTest):
    """2.1 May the issue be published?"""

    def test_people_with_write_access_may_publish(self):
        for permission in ("admin", "maintain", "write"):
            with self.subTest(permission):
                news_sync._permission_cache.clear()
                self.github.permissions = {"owner": permission}

                self.assertTrue(news_sync.may_publish(make_issue()))

    def test_people_who_can_only_read_may_not_publish(self):
        # Anybody can open an issue in a public repository. This keeps strangers off the website.
        for permission in ("read", "triage", "none"):
            with self.subTest(permission):
                news_sync._permission_cache.clear()
                self.github.permissions = {"owner": permission}

                self.assertFalse(news_sync.may_publish(make_issue()))

    def test_unknown_person_may_not_publish(self):
        # GitHub answers 404 for a stranger. No answer must never mean "yes".
        self.assertFalse(news_sync.may_publish(make_issue(user={"login": "stranger"})))

    def test_closed_issue_is_not_published_even_from_the_owner(self):
        self.assertFalse(news_sync.may_publish(make_issue(state="closed")))

    def test_github_is_asked_once_about_each_author(self):
        # Hundreds of issues by one person must not use up the limit of requests.
        news_sync.can_write("owner")
        news_sync.can_write("owner")

        self.assertEqual(len(self.github.asked_for("/collaborators/")), 1)


class ImageUrlsTest(unittest.TestCase):
    """2.2 Finding photos in the text of an issue"""

    def test_all_three_ways_of_writing_a_photo_are_found(self):
        # GitHub itself inserts any of them, depending on how the photo was added.
        text = f'![foto]({UPLOADS}a) <img width="5" src="{UPLOADS}b"> {UPLOADS}c'

        self.assertEqual(news_sync.image_urls(text), [UPLOADS + "a", UPLOADS + "b", UPLOADS + "c"])

    def test_photo_used_twice_is_downloaded_once(self):
        text = f"![1]({UPLOADS}a) ![2]({UPLOADS}b) ![3]({UPLOADS}a)"

        self.assertEqual(news_sync.image_urls(text), [UPLOADS + "a", UPLOADS + "b"])

    def test_photos_from_other_servers_are_ignored(self):
        # The script must not download from an address that somebody just wrote into an issue.
        text = "![x](https://example.com/a.png) ![y](https://github.com.evil.test/user-attachments/a)"

        self.assertEqual(news_sync.image_urls(text), [])

    def test_text_without_photos_gives_nothing(self):
        self.assertEqual(news_sync.image_urls(""), [])


class DownloadTest(NewsSyncTest):
    """2.2 Downloading one photo"""

    def test_public_file_is_downloaded_without_the_token(self):
        # The token is a secret; it has no business in a request that works without it.
        self.github.files[UPLOADS + "a"] = b"photo"

        self.assertEqual(news_sync.download(UPLOADS + "a"), b"photo")
        self.assertEqual(self.github.requests, [(UPLOADS + "a", False)])

    def test_private_file_is_downloaded_with_the_token(self):
        self.github.files[UPLOADS + "a"] = b"photo"
        self.github.private.add(UPLOADS + "a")

        self.assertEqual(news_sync.download(UPLOADS + "a"), b"photo")
        self.assertEqual(self.github.requests, [(UPLOADS + "a", False), (UPLOADS + "a", True)])

    def test_missing_file_is_an_error(self):
        with self.assertRaises(urllib.error.HTTPError):
            news_sync.download(UPLOADS + "missing")

    def test_broken_server_is_not_asked_again_with_the_token(self):
        # The token cannot repair a server error, so it is not sent.
        self.github.files[UPLOADS + "a"] = 500

        with self.assertRaises(urllib.error.HTTPError):
            news_sync.download(UPLOADS + "a")
        self.assertEqual(self.github.requests, [(UPLOADS + "a", False)])


class SavePhotosTest(NewsSyncTest):
    """2.2 Shrinking and storing photos"""

    def test_large_photo_is_shrunk_and_keeps_its_proportions(self):
        # Photos from phones have several MB; the page would load for a long time.
        self.github.files[UPLOADS + "a"] = make_photo(3200, 1600)

        photos = news_sync.save_photos("issue-1", [UPLOADS + "a"])

        self.assertEqual(photos, [{"src": "news/issue-1/1.jpg", "w": 1600, "h": 800}])
        with Image.open(self.news_dir / "issue-1" / "1.jpg") as stored:
            self.assertEqual((stored.format, stored.size), ("JPEG", (1600, 800)))

    def test_small_photo_is_not_enlarged(self):
        self.github.files[UPLOADS + "a"] = make_photo(1600, 10)

        photos = news_sync.save_photos("issue-1", [UPLOADS + "a"])

        self.assertEqual((photos[0]["w"], photos[0]["h"]), (1600, 10))

    def test_photo_from_a_phone_held_sideways_is_turned(self):
        # Orientation 6 means "turn by 90 degrees". Without it the photo would lie on its side.
        self.github.files[UPLOADS + "a"] = make_photo(8, 6, orientation=6)

        photos = news_sync.save_photos("issue-1", [UPLOADS + "a"])

        self.assertEqual((photos[0]["w"], photos[0]["h"]), (6, 8))

    def test_photos_removed_from_the_issue_do_not_stay_in_the_folder(self):
        folder = self.write_old_photo()

        photos = news_sync.save_photos("issue-1", [])

        self.assertEqual(photos, [])
        self.assertEqual(list(folder.iterdir()), [])


class ItemTextsTest(unittest.TestCase):
    """2.3 Build the item: reading the issue form"""

    def test_form_is_split_into_fields(self):
        # GitHub sends Windows line ends.
        body = "### Kategorie\r\n\r\nZomes\r\n\r\n### Text (česky)\r\n\r\nPrvní\r\n\r\nDruhý\r\n"

        self.assertEqual(news_sync.parse_body(body), {"category": "Zomes", "text_cs": "První\n\nDruhý"})

    def test_field_left_empty_is_empty(self):
        # GitHub writes this English sentence itself; it must not appear on the website.
        self.assertEqual(news_sync.parse_body("### Místo\n\n_No response_"), {"location": ""})

    def test_heading_written_by_the_author_stays_in_the_text(self):
        body = "### Text (česky)\n\nÚvod\n### Můj nadpis\nPokračování"

        self.assertEqual(news_sync.parse_body(body), {"text_cs": "Úvod\n### Můj nadpis\nPokračování"})

    def test_issue_without_the_form_has_no_fields(self):
        # The API gives None, not "", for an issue without any text.
        self.assertEqual(news_sync.parse_body(None), {})
        self.assertEqual(news_sync.parse_body("Jen tak napsaný text"), {})

    def test_every_label_of_the_form_is_known(self):
        # A label changed only in the form would silently lose its text.
        form = (Path(news_sync.__file__).parent / ".github/ISSUE_TEMPLATE/novinka.yml").read_text(encoding="utf-8")

        labels = [line.split("label: ")[1] for line in form.splitlines() if line.startswith("      label: ")]

        self.assertEqual(sorted(labels), sorted(news_sync.FIELDS))

    def test_date_from_the_form_is_used(self):
        self.assertEqual(news_sync.item_date({"date": "2026-10-15"}, make_issue()), "2026-10-15")

    def test_missing_or_unreadable_date_becomes_the_day_of_the_issue(self):
        for date in ("", "15. 10. 2026", "2026-1-5", "20261015", "zítra"):
            with self.subTest(date):
                self.assertEqual(news_sync.item_date({"date": date}, make_issue()), "2026-11-30")
        self.assertEqual(news_sync.item_date({}, make_issue()), "2026-11-30")

    def test_date_that_does_not_exist_becomes_the_day_of_the_issue(self):
        # It has the right shape. It used to reach the pages and stop every deploy.
        for date in ("2026-13-45", "2026-02-30", "2027-02-29", "0000-01-01"):
            with self.subTest(date):
                self.assertEqual(news_sync.item_date({"date": date}, make_issue()), "2026-11-30")

    def test_leap_day_is_a_real_date(self):
        self.assertEqual(news_sync.item_date({"date": "2028-02-29"}, make_issue()), "2028-02-29")

    def test_prefix_of_the_form_is_removed_from_the_title(self):
        for title in ("Novinka: Nová kuchyň", "novinka – Nová kuchyň", " Fasto - Nová kuchyň "):
            with self.subTest(title):
                self.assertEqual(news_sync.clean_title(title), "Nová kuchyň")

    def test_title_that_only_starts_with_the_same_word_is_kept(self):
        self.assertEqual(news_sync.clean_title("Novinka roku"), "Novinka roku")

    def test_photos_are_removed_from_the_text(self):
        # They are shown in the gallery, so in the text only an address would remain.
        text = f'Před\n\n![x]({UPLOADS}a)\n\n<img src="{UPLOADS}b">\n\n{UPLOADS}c\n\nPo'

        self.assertEqual(news_sync.strip_images(text), "Před\n\nPo")


class MakeItemTest(NewsSyncTest):
    """2.3 Build the item: the whole of it"""

    def test_item_has_everything_the_page_needs(self):
        body = ("### Kategorie\n\nSkříně na míru\n\n### Místo\n\nBatina\n\n### Datum\n\n2026-10-15\n\n"
                "### Text (česky)\n\nČesky\n\n### Title (English)\n\nNew kitchen\n\n### Text (English)\n\n_No response_")
        photos = [{"src": "news/issue-7/1.jpg", "w": 8, "h": 6}]

        item = news_sync.make_item(make_issue(7, body=body), photos, news_sync.load_categories())

        self.assertEqual(item, {
            "id": "issue-7", "date": "2026-10-15", "category": "skrine", "location": "Batina",
            "title": {"cs": "Nová kuchyň", "en": "New kitchen", "hr": ""},
            "text": {"cs": "Česky", "en": "", "hr": ""},
            "images": photos, "issue": 7, "updated_at": "2026-12-01T08:00:00Z",
        })

    def test_unknown_category_becomes_the_general_one(self):
        # build.py needs a category with a colour and a name.
        item = news_sync.make_item(make_issue(body="### Kategorie\n\nNesmysl"), [], news_sync.load_categories())

        self.assertEqual(item["category"], "obecne")


class SyncTest(NewsSyncTest):
    """The whole run: steps 1 to 5 together"""

    def test_news_are_sorted_from_the_newest(self):
        self.github.issues = [make_issue(n, body=f"### Datum\n\n{date}") for n, date in
                              ((1, "2026-02-01"), (2, "2026-03-01"), (3, "2026-01-01"))]

        items, _ = self.run_sync()

        self.assertEqual([i["id"] for i in items], ["issue-2", "issue-1", "issue-3"])

    def test_news_written_by_hand_are_left_alone(self):
        own = {"id": "otevreni", "date": "2020-01-01", "title": {"cs": "Otevřeno"}, "extra": 1}
        self.write_news([own])
        self.github.issues = [make_issue(1)]

        items, output = self.run_sync()

        self.assertIn(own, items)
        self.assertEqual(output, "1 issue news, 1 other news\n")

    def test_closing_an_issue_takes_the_news_and_its_photos_down(self):
        self.write_news([make_previous()])
        folder = self.write_old_photo()
        self.github.issues = [make_issue(state="closed")]

        items, _ = self.run_sync()

        self.assertEqual(items, [])
        self.assertFalse(folder.exists())

    def test_deleted_issue_leaves_no_photos_behind(self):
        # A deleted issue, or one that lost its label, is not in the answer of GitHub at all.
        self.write_news([make_previous()])
        folder = self.write_old_photo()

        items, _ = self.run_sync()

        self.assertEqual(items, [])
        self.assertFalse(folder.exists())

    def test_photos_of_an_unchanged_issue_are_not_downloaded_again(self):
        # The script runs for every change of any issue; it must not fetch everything each time.
        self.write_news([make_previous()])
        folder = self.write_old_photo()
        self.github.issues = [make_issue(body=f"![x]({UPLOADS}a)")]

        items, _ = self.run_sync()

        self.assertEqual(items[0]["images"], make_previous()["images"])
        self.assertEqual((folder / "1.jpg").read_bytes(), b"old photo")
        self.assertEqual(self.github.asked_for(UPLOADS), [])

    def test_photos_of_an_edited_issue_are_downloaded_again(self):
        self.write_news([make_previous(updated_at="2026-11-30T00:00:00Z")])
        self.write_old_photo()
        self.github.files[UPLOADS + "a"] = make_photo(20, 10)
        self.github.issues = [make_issue(body=f"![x]({UPLOADS}a)")]

        items, _ = self.run_sync()

        self.assertEqual(items[0]["images"], [{"src": "news/issue-1/1.jpg", "w": 20, "h": 10}])

    def test_lost_photo_folder_is_downloaded_again(self):
        self.write_news([make_previous()])
        self.github.files[UPLOADS + "a"] = make_photo(20, 10)
        self.github.issues = [make_issue(body=f"![x]({UPLOADS}a)")]

        items, _ = self.run_sync()

        self.assertEqual(items[0]["images"][0]["w"], 20)

    def test_failed_photo_keeps_the_previous_text_and_is_reported(self):
        # The workflow searches the file for "[1," to tell the author that something is wrong.
        previous = make_previous(updated_at="2026-11-30T00:00:00Z")
        self.write_news([previous])
        self.github.issues = [make_issue(body=f"![x]({UPLOADS}missing)")]

        items, output = self.run_sync()

        self.assertEqual(items, [previous])
        self.assertIn("::warning::#1: Fotky se nepodařilo stáhnout", output)
        self.assertTrue((self.root / "news-errors.json").read_text().startswith("[[1, "))

    def test_failed_photo_leaves_the_photos_of_the_previous_version(self):
        # The previous version stays on the website, so it needs them. They used to be deleted.
        # The first photo is fine: not even a part of the new ones may replace the old.
        self.write_news([make_previous(updated_at="2026-11-30T00:00:00Z")])
        folder = self.write_old_photo()
        self.github.files[UPLOADS + "a"] = make_photo()
        self.github.issues = [make_issue(body=f"![x]({UPLOADS}a) ![y]({UPLOADS}missing)")]

        self.run_sync()

        self.assertEqual([f.name for f in folder.iterdir()], ["1.jpg"])
        self.assertEqual((folder / "1.jpg").read_bytes(), b"old photo")

    def test_one_bad_photo_does_not_stop_other_news(self):
        # A file that is not a photo at all is one more way to fail.
        self.github.files[UPLOADS + "a"] = b"not a photo"
        self.github.issues = [make_issue(1, body=f"![x]({UPLOADS}a)"), make_issue(2)]

        items, _ = self.run_sync()

        self.assertEqual([i["id"] for i in items], ["issue-2"])
        self.assertFalse((self.news_dir / "issue-1").exists())

    def test_without_errors_there_is_no_error_file(self):
        # Otherwise the workflow would tell the author about a failure that did not happen.
        self.github.issues = [make_issue()]

        self.run_sync()

        self.assertFalse((self.root / "news-errors.json").exists())


if __name__ == "__main__":
    unittest.main()
