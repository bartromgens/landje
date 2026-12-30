"""Link previews per logbook entry. Apps that show them read the HTML and run no scripts."""

import json
import re
from html import escape
from pathlib import Path
from urllib.parse import urljoin


def entry_page(dist: Path, slug: str) -> str | None:
    """index.html with the title, text and photo of an entry, or None without that entry."""
    index = dist / "index.html"
    logbook = dist / "content" / "logboek.json"
    if not index.is_file() or not logbook.is_file():
        return None
    entries = json.loads(logbook.read_text(encoding="utf-8"))["entries"]
    entry = next((entry for entry in entries if entry["slug"] == slug), None)
    if entry is None:
        return None

    page = index.read_text(encoding="utf-8")
    site = re.search(r'property="og:url" content="([^"]*)"', page)
    base = site[1] if site else "/"
    title = f"{entry['title']} · Landje Beesd"
    page = re.sub(r"(?<=<title>)[^<]*", lambda _: escape(title), page)
    page = _set_meta(page, "og:type", "article")
    page = _set_meta(page, "og:url", urljoin(base, f"/logboek/{slug}"))
    page = _set_meta(page, "og:title", entry["title"])
    if entry["paragraphs"]:
        page = _set_meta(page, "description", entry["paragraphs"][0])
        page = _set_meta(page, "og:description", entry["paragraphs"][0])
    if entry["photos"]:
        page = _set_meta(page, "og:image", urljoin(base, f"/content/logboek/{slug}.jpg"))
    return page


def _set_meta(page: str, name: str, value: str) -> str:
    tag = re.compile(rf'(<meta\s+(?:name|property)="{name}"\s+content=")[^"]*')
    return tag.sub(lambda match: match[1] + escape(value), page)
