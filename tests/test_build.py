"""Tests of build.py: typography, news, language switch and the finished pages.

Run from the root of the repository:  python3 -m unittest discover tests

Faked: the news. Each test puts its own items into build.NEWS, so the result does not depend
on what is published today. The last class builds the real pages, only in memory.
"""
import json
import re
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent.parent))
import build  # noqa: E402

TEXTS = {"news_eyebrow": "Novinky", "news_title": "Co je nového", "news_photos": "fotek", "news_photo": "Fotka"}


def make_item(**changes):
    """A news item with only what every item has."""
    return {"id": "issue-1", "date": "2026-10-05", "category": "zomes", "title": {"cs": "Nadpis"}, **changes}


def make_photos(count):
    return [{"src": f"news/issue-1/{n}.jpg", "w": 40, "h": 30} for n in range(1, count + 1)]


def render_item(item, lang="cs"):
    return build.render_news_item(0, item, lang, TEXTS, "")


class HelpersTest(unittest.TestCase):
    """Shared helpers"""

    def test_plain_text_has_no_tags_or_entities(self):
        # Used for <title> and search engines, which would show the marks to people.
        self.assertEqual(build.strip_tags('Kupole <span class="x">a&nbsp;světla</span> &amp; dům'), "Kupole a světla & dům")

    def test_attribute_text_cannot_end_the_attribute(self):
        self.assertEqual(build.attr('Dům "Zome" <b>nový</b>'), "Dům &quot;Zome&quot; nový")

    def test_missing_translation_is_shown_in_czech(self):
        # Only Czech is required in the form, so the other pages must have something to show.
        self.assertEqual(build.pick({"cs": "česky", "en": ""}, "en"), "česky")
        self.assertEqual(build.pick({"cs": "česky"}, "hr"), "česky")
        self.assertEqual(build.pick({"cs": "česky", "en": " English "}, "en"), "English")
        self.assertEqual(build.pick({}, "en"), "")

    def test_question_about_formaldehyde_is_the_second_one(self):
        texts = {"faq": [("první", "1"), ("druhá", "2")], "faq_extra": ("formaldehyd", "x")}

        self.assertEqual([q for q, _ in build.all_questions(texts)], ["první", "formaldehyd", "druhá"])

    def test_language_switch_marks_the_current_language(self):
        flags = build.render_flags("en", "../")

        self.assertEqual(re.findall(r'hreflang="(\w+)"[^>]*aria-current', flags), ["en"])
        self.assertEqual(re.findall(r'<a class="flag" href="([^"]*)"', flags), ["../", "../en/", "../hr/"])

    def test_link_to_the_root_page_is_never_empty(self):
        # An empty href keeps ?query of the current address.
        self.assertIn('href="./" hreflang="cs"', build.render_flags("cs", ""))


class NbspTest(unittest.TestCase):
    """1. Prepare the texts"""

    def test_one_letter_word_is_glued_to_the_next_one(self):
        # Czech and Croatian typography: "v" must not stay alone at the end of a line.
        self.assertEqual(build.nbsp("Prodejna v Batině a V domě", "cs"), "Prodejna v&nbsp;Batině a&nbsp;V&nbsp;domě")

    def test_last_letter_of_a_longer_word_is_left_alone(self):
        self.assertEqual(build.nbsp("nová kuchyň do bytu", "cs"), "nová kuchyň do bytu")

    def test_html_is_not_damaged(self):
        # "a" in a link is not a conjunction; "<a&nbsp;href" would not be a link at all.
        self.assertEqual(build.nbsp('<a href="#x">y</a>', "cs"), '<a href="#x">y</a>')

    def test_lists_are_processed_inside_and_keep_their_type(self):
        self.assertEqual(build.nbsp([("k domu", "x"), 5], "hr"), [("k&nbsp;domu", "x"), 5])

    def test_english_is_left_alone(self):
        self.assertEqual(build.nbsp("a house", "en"), "a house")


class HeadTest(unittest.TestCase):
    """2. Page head"""

    def test_text_cannot_close_the_script_with_the_data(self):
        texts = {**build.T["cs"], "description": "</script><b>"}

        data = build.json_ld("cs", texts, build.BASE)

        self.assertNotIn("</", data)
        self.assertEqual(json.loads(data)["@graph"][0]["description"], "</script><b>")

    def test_all_questions_are_in_the_data(self):
        faq = json.loads(build.json_ld("cs", build.T["cs"], build.BASE))["@graph"][2]["mainEntity"]

        self.assertEqual(len(faq), len(build.T["cs"]["faq"]) + 1)

    def test_redirect_leads_to_the_folders_of_the_languages(self):
        # Which language is chosen is decided in the browser; see "Not covered" in the README.
        self.assertIn("cur='cs',P={cs:'./',en:'en/',hr:'hr/'}", build.lang_redirect("cs", ""))
        self.assertIn("cur='hr',P={cs:'../',en:'../en/',hr:'../hr/'}", build.lang_redirect("hr", "../"))


class WorkPhotosTest(unittest.TestCase):
    """4.2 What Fasto makes: photos of finished work"""

    def render(self, count, shown):
        texts = {"real_alt": [f"popis {n}" for n in range(count)], "real_more": "dalších"}
        with mock.patch.multiple(build, WORKS=[(100, 200)] * count, WORKS_SHOWN=shown):
            return build.render_work_photos(texts, "../")

    def test_photos_over_the_limit_are_hidden_and_counted(self):
        # The viewer goes through all buttons, so the hidden ones must be there too.
        page = self.render(count=5, shown=3)

        self.assertEqual(page.count("<button"), 5)
        self.assertEqual(page.count(" hidden "), 2)
        self.assertEqual(page.count("+2<"), 1)

    def test_nothing_is_counted_when_everything_is_shown(self):
        page = self.render(count=3, shown=3)

        self.assertNotIn(" hidden ", page)
        self.assertNotIn("news__more", page)

    def test_thumbnail_and_full_photo_belong_together(self):
        page = self.render(count=1, shown=3)

        self.assertIn('data-full="../assets/realizace/01.webp"', page)
        self.assertIn('src="../assets/realizace/01-n.webp" width="45" height="90"', page)


class NewsTest(unittest.TestCase):
    """4.4 News"""

    def render_section(self, items):
        with mock.patch.object(build, "NEWS", {"items": items}):
            return build.render_news("cs", TEXTS, "")

    def test_without_news_there_is_no_section(self):
        self.assertEqual(self.render_section([]), "")

    def test_newest_item_is_first(self):
        page = self.render_section([make_item(id="stara", date="2025-12-31"), make_item(id="nova", date="2026-01-01")])

        self.assertEqual(re.findall(r'id="novinka-(\w+)"', page), ["nova", "stara"])

    def test_date_is_written_as_each_language_does(self):
        self.assertEqual(build.fmt_date("2026-10-05", "cs"), "5. 10. 2026")
        self.assertEqual(build.fmt_date("2026-10-05", "hr"), "5. 10. 2026.")
        self.assertEqual(build.fmt_date("2026-10-05", "en"), "5 October 2026")

    def test_first_and_last_month_have_the_right_name(self):
        # Limit cases of counting months from 0 in the list and from 1 in the date.
        self.assertEqual(build.fmt_date("2026-01-31", "en"), "31 January 2026")
        self.assertEqual(build.fmt_date("2026-12-01", "en"), "1 December 2026")

    def test_item_with_an_impossible_date_is_shown_without_it(self):
        # A typing error in one item used to stop the build, and so every change of the website.
        for date in ("2026-13-45", "2026-02-30", "", "zítra"):
            for lang in ("cs", "en", "hr"):
                with self.subTest(date, lang=lang):
                    page = render_item(make_item(date=date), lang)

                    self.assertIn("Nadpis", page)
                    self.assertNotIn("<time", page)

    def test_real_date_is_shown_with_its_machine_form(self):
        self.assertIn('<time datetime="2026-10-05">5. 10. 2026</time>', render_item(make_item()))

    def test_html_from_an_issue_is_only_text(self):
        # Whatever somebody writes into an issue must not run on the website.
        page = render_item(make_item(title={"cs": "<script>x"}, text={"cs": "<img onerror=x>"}, location="<i>"))

        self.assertNotIn("<script>", page)
        self.assertNotIn("<img", page)
        self.assertNotIn("<i>", page)
        self.assertIn("&lt;script&gt;x", page)

    def test_empty_line_starts_a_paragraph_and_line_end_stays(self):
        page = render_item(make_item(text={"cs": "první\nřádek\n\n\n\ndruhý"}))

        self.assertIn("<p>první<br>řádek</p><p>druhý</p>", page)

    def test_unknown_category_is_shown_as_the_general_one(self):
        self.assertIn(">Novinka</span>", render_item(make_item(category="neznama")))

    def test_place_is_shown_only_when_filled_in(self):
        self.assertIn("Batina</span>", render_item(make_item(location=" Batina ")))
        self.assertNotIn("news__loc", render_item(make_item(location=" ")))

    def test_item_without_photos_has_no_gallery(self):
        page = render_item(make_item())

        self.assertNotIn("news__gallery", page)
        self.assertNotIn("news__count", page)

    def test_number_of_photos_is_shown_from_two(self):
        self.assertNotIn("news__count", render_item(make_item(images=make_photos(1))))
        self.assertIn("2 fotek", render_item(make_item(images=make_photos(2))))

    def test_five_photos_are_all_shown(self):
        # Limit case: the fifth photo is the last with a thumbnail, and nothing is left over.
        page = render_item(make_item(images=make_photos(5)))

        self.assertEqual(page.count("<img"), 5)
        self.assertNotIn(" hidden ", page)
        self.assertNotIn("news__more", page)

    def test_sixth_photo_is_hidden_and_counted(self):
        page = render_item(make_item(images=make_photos(6)))

        self.assertEqual(page.count("<img"), 5)
        self.assertEqual(page.count(" hidden "), 1)
        self.assertIn(">+1</span>", page)
        self.assertIn('data-alt="Nadpis – Fotka 6"', page)

    def test_photo_with_its_own_description_uses_it(self):
        photo = {**make_photos(1)[0], "alt": {"cs": 'Schody "A"'}}

        page = render_item(make_item(images=[photo]))

        self.assertIn('alt="Schody &quot;A&quot;"', page)
        self.assertNotIn("Fotka 1", page)


class PageTest(unittest.TestCase):
    """The whole pages, built from the real texts"""

    @classmethod
    def setUpClass(cls):
        cls.pages = {lang: build.render_page(lang, path, locale) for lang, path, locale, *_ in build.LANGS}

    def test_every_menu_link_has_its_section(self):
        # A section without news is missing on purpose, so the link "novinky" may lead nowhere.
        for lang, page in self.pages.items():
            with self.subTest(lang):
                ids = set(re.findall(r' id="([^"]+)"', page)) | {"novinky"}

                self.assertEqual(set(re.findall(r'href="#([^"]+)"', page)) - ids, set())

    def test_email_is_the_same_as_in_both_shops(self):
        # It is written in three files, so it is easy to change only one of them.
        written = [build.EMAIL]
        for path in ("b2b/products.js", "liberlife/data.js"):
            written += re.findall(r"email: '([^']*@[^']*)'", (build.HERE / path).read_text(encoding="utf-8"))

        self.assertEqual(written, [build.EMAIL] * 5)
        for lang, page in self.pages.items():
            with self.subTest(lang):
                self.assertEqual(page.count(f'href="mailto:{build.EMAIL}"'), 3)

    def test_no_id_is_used_twice(self):
        for lang, page in self.pages.items():
            with self.subTest(lang):
                ids = re.findall(r' id="([^"]+)"', page)

                self.assertEqual(len(ids), len(set(ids)))

    def test_all_languages_have_the_same_texts(self):
        # A text added only in Czech would stop the build of the other pages.
        for lang in ("en", "hr"):
            with self.subTest(lang):
                self.assertEqual(set(build.T[lang]), set(build.T["cs"]))

    def test_every_picture_exists(self):
        for lang, page in self.pages.items():
            folder = build.HERE / dict((code, path) for code, path, *_ in build.LANGS)[lang]
            for src in set(re.findall(r'(?:src|data-full)="([^"]+)"', page)):
                with self.subTest(lang, src=src):
                    self.assertTrue((folder / src).resolve().is_file())

    def test_committed_pages_are_up_to_date(self):
        # Somebody may edit the texts and forget to run build.py, or edit the HTML by hand;
        # the deploy would then overwrite it.
        for lang, path, *_ in build.LANGS:
            with self.subTest(lang):
                committed = (build.HERE / path / "index.html").read_text(encoding="utf-8")

                self.assertTrue(committed == self.pages[lang], "run python3 build.py and commit the HTML")


if __name__ == "__main__":
    unittest.main()
