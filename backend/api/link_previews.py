"""What the HTML says about each address: its link preview, its official address and whether
search engines may index it. Also the sitemap. Apps and crawlers read these without running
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


def group_page(dist: Path, slug: str) -> str | None:
    """index.html with the title, text and photo of a group on "Wie woont hier", or None without
    that group. Its official address is that of the whole page."""
    index = dist / "index.html"
    previews = dist / "content" / "previews.json"
    if not index.is_file() or not previews.is_file():
        return None
    group = json.loads(previews.read_text(encoding="utf-8")).get("groups", {}).get(slug)
    if group is None:
        return None

    title = f"{group['title']} · {SITE_NAME}"
    return _with_preview(
        index.read_text(encoding="utf-8"),
        path=f"/bewoners/{slug}",
        canonical="/bewoners",
        tab_title=title,
        title=title,
        text=group["text"],
        image=group.get("image"),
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


def not_indexed_page(dist: Path) -> str | None:
    """index.html for an address that search engines must leave out, or None without the build."""
    index = dist / "index.html"
    if not index.is_file():
        return None
    # Without a canonical address: that of the home page would be wrong here.
    page = re.sub(r'\s*<link rel="canonical"[^>]*>', "", index.read_text(encoding="utf-8"))
    return page.replace("</head>", '<meta name="robots" content="noindex" /></head>', 1)


def sitemap_xml(dist: Path) -> str | None:
    """All public pages and logbook entries, or None without the build and its data."""
    index = dist / "index.html"
    previews = dist / "content" / "previews.json"
    logbook = dist / "content" / "logboek.json"
    if not (index.is_file() and previews.is_file() and logbook.is_file()):
        return None
    base = _site_address(index.read_text(encoding="utf-8"))
    pages = json.loads(previews.read_text(encoding="utf-8"))["pages"]
    entries = json.loads(logbook.read_text(encoding="utf-8"))["entries"]
    # Each address, with the date of the page where one is known.
    addresses: list[tuple[str, str | None]] = [("/", None)]
    addresses += [(path, None) for path in pages]
    addresses += [(f"/logboek/{entry['slug']}", entry["date"]) for entry in entries]
    urls = "".join(
        f"<url><loc>{escape(urljoin(base, path))}</loc>"
        + (f"<lastmod>{escape(day)}</lastmod>" if day else "")
        + "</url>\n"
        for path, day in addresses
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{urls}</urlset>\n"
    )


def _site_address(page: str) -> str:
    """The address of the site, as index.html names it."""
    site = re.search(r'property="og:url" content="([^"]*)"', page)
    return site[1] if site else "/"


def _with_preview(
    page: str,
    *,
    path: str,
    tab_title: str,
    title: str,
    text: str | None,
    image: str | None,
    kind: str = "website",
    canonical: str | None = None,
) -> str:
    """index.html for another address. Without a text or image, those of the site stay."""
    base = _site_address(page)
    address = urljoin(base, path)
    page = re.sub(r"(?<=<title>)[^<]*", lambda _: escape(tab_title), page)
    page = re.sub(
        r'(<link rel="canonical" href=")[^"]*',
        lambda match: match[1] + escape(urljoin(base, canonical or path)),
        page,
    )
    page = _set_meta(page, "og:type", kind)
    page = _set_meta(page, "og:url", address)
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
