#!/usr/bin/env python3
"""Sync Fasto news from GitHub issues labelled "novinka" into news/news.json.

Run by .github/workflows/fasto-news.yml on every change of such an issue. Every open
"novinka" issue written by someone with write access to the repository becomes one news
item (id "issue-<number>"); closed issues are removed. Photos attached to the issue are
downloaded, resized and stored in news/issue-<number>/. Items that do not come from
issues (any other id) are left alone.

Reads:  the issues, news/news.json, news/categories.json
Writes: news/news.json, news/issue-<number>/<n>.jpg and, when photos of an issue fail,
        $RUNNER_TEMP/news-errors.json, from which the workflow takes its reply on the issue

Failed photos do not fail the run. Any other error stops it before news.json is written.

Environment: GITHUB_TOKEN, GITHUB_REPOSITORY. Needs Pillow.

The numbered headings match the tree in README.md, "How the program works: news_sync.py".
"""
import io
import json
import os
import re
import shutil
import sys
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

from PIL import Image, ImageOps

HERE = Path(__file__).parent
NEWS_DIR = HERE / "news"
NEWS_FILE = NEWS_DIR / "news.json"
CATEGORIES_FILE = NEWS_DIR / "categories.json"

TOKEN = os.environ["GITHUB_TOKEN"]
REPO = os.environ["GITHUB_REPOSITORY"]
API = "https://api.github.com"
USER_AGENT = "fasto-news-sync"

LABEL = "novinka"
# GitHub returns at most 100 issues per page.
ISSUES_PER_PAGE = 100
# Anybody can open an issue in a public repository; only these may publish on the website.
ALLOWED_PERMISSIONS = {"admin", "maintain", "write"}
# Category of an item whose issue names none, or one that is not in categories.json.
DEFAULT_CATEGORY = "obecne"

MAX_SIDE = 1600  # pixels; the longer side of a stored photo
JPEG_QUALITY = 82  # 0-100
DOWNLOAD_TIMEOUT = 60  # seconds for one photo
# Photos are taken only from GitHub: uploads in issues and files of our two repositories.
IMAGE_HOSTS = (
    "https://github.com/user-attachments/",
    "https://user-images.githubusercontent.com/",
    "https://private-user-images.githubusercontent.com/",
    "https://raw.githubusercontent.com/liberland/site/",
    "https://raw.githubusercontent.com/liberland/fasto/",
)

# Headings of the issue form (.github/ISSUE_TEMPLATE/novinka.yml) and our names for them.
# A label changed in the form has to be changed here too, or its text is lost.
FIELDS = {
    "Kategorie": "category",
    "Místo": "location",
    "Datum": "date",
    "Text (česky)": "text_cs",
    "Fotky": "photos",
    "Title (English)": "title_en",
    "Text (English)": "text_en",
    "Naslov (hrvatski)": "title_hr",
    "Tekst (hrvatski)": "text_hr",
}

# The three ways a photo appears in an issue: ![name](address), <img src="address"> and,
# for some uploads, just the address.
IMG_MD = re.compile(r"!\[[^\]]*\]\((\S+?)\)")
IMG_HTML = re.compile(r"<img\b[^>]*?\bsrc=[\"']([^\"']+)[\"'][^>]*>", re.I)
UPLOAD_URL = r"https://github\.com/user-attachments/assets/[\w-]+"
# An address after ( " or ' belongs to one of the first two forms.
IMG_BARE = re.compile(r"(?<![(\"'])(" + UPLOAD_URL + ")")

# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------


def api(path):
    """GET a path of the GitHub API and return the decoded JSON.

    Raises urllib.error.HTTPError when GitHub refuses.
    """
    request = urllib.request.Request(API + path, headers={
        "Authorization": f"Bearer {TOKEN}", "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28", "User-Agent": USER_AGENT,
    })
    with urllib.request.urlopen(request) as response:
        return json.loads(response.read())


def item_id(issue):
    """Id of the news item of an issue. It is also the name of its photo folder."""
    return f"issue-{issue['number']}"


def delete_folder(folder):
    """Delete a photo folder with its content; a missing one is fine."""
    if folder.exists():
        shutil.rmtree(folder)


# ---------------------------------------------------------------------------
# 1. Load the current news and the issues
# ---------------------------------------------------------------------------


def load_categories():
    """Category keys by their Czech name in lower case, as the issue form gives it."""
    categories = json.loads(CATEGORIES_FILE.read_text(encoding="utf-8"))
    return {names["cs"].lower(): key for key, names in categories.items()}


def load_news():
    """The items now in news.json, as a list."""
    return json.loads(NEWS_FILE.read_text(encoding="utf-8")).get("items", [])


def fetch_issues():
    """All issues with our label, open and closed.

    The closed ones are needed too, because their news has to be taken down.
    """
    issues, page = [], 1
    while True:
        batch = api(f"/repos/{REPO}/issues?labels={LABEL}&state=all&per_page={ISSUES_PER_PAGE}&page={page}")
        # The API lists pull requests among issues.
        issues += [i for i in batch if "pull_request" not in i]
        # A page that is not full is the last one.
        if len(batch) < ISSUES_PER_PAGE:
            return issues
        page += 1


# ---------------------------------------------------------------------------
# 2. Turn each issue into a news item
# ---------------------------------------------------------------------------

# 2.1 May the issue be published?

# Answers already received, so that GitHub is asked only once about each author.
_permission_cache = {}


def can_write(login):
    """Whether a GitHub user has write access to this repository."""
    if login not in _permission_cache:
        try:
            permission = api(f"/repos/{REPO}/collaborators/{login}/permission")["permission"]
        except urllib.error.HTTPError:
            # When GitHub does not answer the question, the author must not publish.
            permission = "none"
        _permission_cache[login] = permission in ALLOWED_PERMISSIONS
    return _permission_cache[login]


def may_publish(issue):
    """Only open issues by people with write access go on the website."""
    return issue["state"] == "open" and can_write(issue["user"]["login"])


# 2.2 Get its photos


def get_photos(issue, previous):
    """The photos of an issue as a list of {"src", "w", "h"}.

    previous is the item published from this issue last time, or None. If the issue has not
    changed since then, its photos are not downloaded again. Any failure is raised.
    """
    unchanged = previous and previous.get("updated_at") == issue["updated_at"]
    if unchanged and (NEWS_DIR / item_id(issue)).exists():
        return previous.get("images", [])
    return save_photos(item_id(issue), image_urls(issue.get("body") or ""))


def image_urls(text):
    """Addresses of the photos in a text, each once and only from IMAGE_HOSTS.

    The order is by the way they are written: Markdown, then <img>, then bare addresses.
    """
    found = IMG_MD.findall(text) + IMG_HTML.findall(text) + IMG_BARE.findall(text)
    # dict.fromkeys drops repeated addresses and keeps the order.
    return [url for url in dict.fromkeys(found) if url.startswith(IMAGE_HOSTS)]


def download(url):
    """Content of a file, first without the token and then with it.

    Public files need no token, so it is sent only after GitHub refuses. Raises
    urllib.error.HTTPError when neither works.
    """
    headers = {"User-Agent": USER_AGENT}
    try:
        return fetch_bytes(url, headers)
    except urllib.error.HTTPError as error:
        # GitHub answers 404, not 403, for a private file it does not want to admit to.
        if error.code not in (401, 403, 404):
            raise
    return fetch_bytes(url, {**headers, "Authorization": f"Bearer {TOKEN}"})


def fetch_bytes(url, headers):
    """Content of a file, asked for once with the given headers."""
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(request, timeout=DOWNLOAD_TIMEOUT) as response:
        return response.read()


def save_photos(folder_name, urls):
    """Download photos into news/<folder_name>/ as 1.jpg, 2.jpg, … and return their list.

    The earlier photos are replaced only after all the new ones are ready. When one fails,
    the folder stays as it was, because the previous version of the item still uses it.
    """
    photos, files = [], []
    for number, url in enumerate(urls, 1):
        # Phones store a photo lying on its side with a note how to turn it. Turn it for
        # real, because the note is not kept in the saved file.
        photo = ImageOps.exif_transpose(Image.open(io.BytesIO(download(url)))).convert("RGB")
        # Only makes a photo smaller, never larger, and keeps its proportions.
        photo.thumbnail((MAX_SIDE, MAX_SIDE))
        file = io.BytesIO()
        photo.save(file, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)
        files.append(file.getvalue())
        width, height = photo.size
        # The size goes into the page, so that the text does not jump while photos load.
        photos.append({"src": f"news/{folder_name}/{number}.jpg", "w": width, "h": height})

    folder = NEWS_DIR / folder_name
    delete_folder(folder)
    folder.mkdir(parents=True)
    for number, content in enumerate(files, 1):
        (folder / f"{number}.jpg").write_bytes(content)
    return photos


# 2.3 Build the item


def make_item(issue, photos, categories):
    """The news item as it is stored in news.json. categories comes from load_categories()."""
    fields = parse_body(issue.get("body"))
    return {
        "id": item_id(issue),
        "date": item_date(fields, issue),
        "category": categories.get(fields.get("category", "").lower(), DEFAULT_CATEGORY),
        "location": fields.get("location", ""),
        "title": {"cs": clean_title(issue["title"]), "en": fields.get("title_en", ""), "hr": fields.get("title_hr", "")},
        "text": {lang: strip_images(fields.get(f"text_{lang}", "")) for lang in ("cs", "en", "hr")},
        "images": photos,
        "issue": issue["number"],
        # Compared in get_photos on the next run
        "updated_at": issue["updated_at"],
    }


def parse_body(body):
    """Split an issue-form body ("### Label" sections) into our fields.

    Text before the first known label is dropped. An issue without the form gives {}.
    """
    fields, current = {}, None
    for line in (body or "").replace("\r\n", "\n").split("\n"):
        heading = re.match(r"^### (.+?)\s*$", line)
        if heading and heading.group(1) in FIELDS:
            current = FIELDS[heading.group(1)]
            fields[current] = []
        elif current:
            # Also "### something" that is not a label: it is part of what the author wrote.
            fields[current].append(line)
    texts = {name: "\n".join(lines).strip() for name, lines in fields.items()}
    # GitHub writes "_No response_" into fields that were left empty.
    return {name: "" if text == "_No response_" else text for name, text in texts.items()}


def item_date(fields, issue):
    """The date from the form, or the day the issue was created if it is not a real YYYY-MM-DD."""
    written = fields.get("date", "")
    # The shape is checked separately, because fromisoformat also accepts 20261015.
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", written):
        try:
            date.fromisoformat(written)
            return written
        except ValueError:
            pass  # an impossible date such as 2026-13-45
    return issue["created_at"][:10]


def clean_title(title):
    """The issue title without the "Novinka: " that the form puts in front of it."""
    return re.sub(r"^\s*(novinka|fasto)\s*[:–-]\s*", "", title, flags=re.I).strip()


def strip_images(text):
    """A text without its photos; those are shown in the gallery of the item."""
    text = IMG_MD.sub("", text)
    text = IMG_HTML.sub("", text)
    text = re.sub(UPLOAD_URL, "", text)
    # A removed photo leaves empty lines behind; keep only one between paragraphs.
    return re.sub(r"\n{3,}", "\n\n", text).strip()


# ---------------------------------------------------------------------------
# 3. Delete photos that no item uses
# ---------------------------------------------------------------------------


def delete_orphan_folders(published):
    """Delete photo folders of issues that are not published, e.g. deleted or without the label."""
    live = {item["id"] for item in published}
    for folder in NEWS_DIR.glob("issue-*"):
        if folder.is_dir() and folder.name not in live:
            shutil.rmtree(folder)


# ---------------------------------------------------------------------------
# 4. Save the news
# ---------------------------------------------------------------------------


def save_news(items):
    """Write news.json, newest first. ISO dates sort correctly as plain text."""
    items = sorted(items, key=lambda item: item.get("date", ""), reverse=True)
    NEWS_FILE.write_text(json.dumps({"items": items}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------
# 5. Report
# ---------------------------------------------------------------------------


def report(published, own_items, errors):
    """Print the counts and hand the failed photos over to the workflow.

    errors is a list of (issue number, message). The file is written only when there are any;
    the workflow looks for "[<number>," in it.
    """
    print(f"{len(published)} issue news, {len(own_items)} other news")
    if not errors:
        return
    errors_file = Path(os.environ.get("RUNNER_TEMP", "/tmp"), "news-errors.json")
    errors_file.write_text(json.dumps(errors, ensure_ascii=False))
    for number, message in errors:
        # "::warning::" makes GitHub Actions show the line as a warning of the run.
        print(f"::warning::#{number}: {message}")


def main():
    # 1. Load the current news and the issues
    categories = load_categories()
    current_items = load_news()
    previous_items = {item["id"]: item for item in current_items}
    # Items written into news.json by hand; they pass through unchanged.
    own_items = [item for item in current_items if not item["id"].startswith("issue-")]
    issues = fetch_issues()

    # 2. Turn each issue into a news item
    published, errors = [], []
    for issue in issues:
        # 2.1 May it be published?
        if not may_publish(issue):
            delete_folder(NEWS_DIR / item_id(issue))
            continue

        # 2.2 Get its photos. One issue with a bad photo must not stop the others: its
        # previous version stays, and a new issue waits until the photo is fixed.
        previous = previous_items.get(item_id(issue))
        try:
            photos = get_photos(issue, previous)
        except Exception as error:
            errors.append((issue["number"], f"Fotky se nepodařilo stáhnout: {error}"))
            if previous:
                published.append(previous)
            continue

        # 2.3 Build the item
        published.append(make_item(issue, photos, categories))

    # 3. Delete photos that no item uses
    delete_orphan_folders(published)

    # 4. Save the news
    save_news(own_items + published)

    # 5. Report
    report(published, own_items, errors)


if __name__ == "__main__":
    sys.exit(main())
