"""Link previews per page and logbook entry. Apps that show them read the HTML and run no
scripts."""

import json
import re
from datetime import date
from html import escape
from pathlib import Path
from urllib.parse import urljoin

SITE_NAME = "Landje Beesd"
# Written out, so the date does not depend on the locale of the server.
MONTHS = (
    "januari",
    "februari",
    "maart",
    "april",
    "mei",
    "juni",
    "juli",
    "augustus",
    "september",
    "oktober",
    "november",
    "december",
)


def page_preview(dist: Path, path: str) -> str | None:
    """index.html with the title, text and photo of a page, or None for a page without those."""
    index = dist / "index.html"
    previews = dist / "content" / "previews.json"
    if not index.is_file() or not previews.is_file():
        return None
    path = path.rstrip("/")
    preview = json.loads(previews.read_text(encoding="utf-8"))["pages"].get(path)
    if preview is None:
        return None

    title = f"{preview['title']} · {SITE_NAME}"
    return _with_preview(
        index.read_text(encoding="utf-8"),
        path=path,
        tab_title=title,
        title=title,
        text=preview["text"],
        image=preview["image"],
    )


def entry_page(dist: Path, slug: str) -> str | None:
    """index.html with the date, title, text and photo of an entry, or None without that entry."""
    index = dist / "index.html"
    logbook = dist / "content" / "logboek.json"
    if not index.is_file() or not logbook.is_file():
        return None
    entries = json.loads(logbook.read_text(encoding="utf-8"))["entries"]
    entry = next((entry for entry in entries if entry["slug"] == slug), None)
    if entry is None:
        return None

    day = date.fromisoformat(entry["date"])
    return _with_preview(
        index.read_text(encoding="utf-8"),
        path=f"/logboek/{slug}",
        tab_title=f"{entry['title']} · {SITE_NAME}",
        # The date first, so it stays visible when an app cuts off a long title.
        title=f"{day.day} {MONTHS[day.month - 1]} {day.year}: {entry['title']}",
        text=entry["paragraphs"][0] if entry["paragraphs"] else None,
        image=f"/content/logboek/{slug}.jpg" if entry["photos"] else None,
        kind="article",
    )


def _with_preview(
    page: str,
    *,
    path: str,
    tab_title: str,
    title: str,
    text: str | None,
    image: str | None,
    kind: str = "website",
) -> str:
    """index.html for another address. Without a text or image, those of the site stay."""
    site = re.search(r'property="og:url" content="([^"]*)"', page)
    base = site[1] if site else "/"
    page = re.sub(r"(?<=<title>)[^<]*", lambda _: escape(tab_title), page)
    page = _set_meta(page, "og:type", kind)
    page = _set_meta(page, "og:url", urljoin(base, path))
    page = _set_meta(page, "og:title", title)
    if text:
        page = _set_meta(page, "description", text)
        page = _set_meta(page, "og:description", text)
    if image:
        page = _set_meta(page, "og:image", urljoin(base, image))
    return page


def _set_meta(page: str, name: str, value: str) -> str:
    tag = re.compile(rf'(<meta\s+(?:name|property)="{name}"\s+content=")[^"]*')
    return tag.sub(lambda match: match[1] + escape(value), page)
