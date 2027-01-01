"""The text of each public page as simple HTML inside <app-root>, for whoever does not run
scripts. The app replaces it when it starts. It comes from the same files as the app reads.

Visitors with scripts do not see it: it would flash before the app draws the page."""

import json
import re
import unicodedata
from datetime import date
from functools import cache
from html import escape
from pathlib import Path
from typing import Any

from markdown_it import MarkdownIt
from markdown_it.token import Token

from api.link_previews import MONTHS, SITE_NAME

APP_ROOT = "<app-root></app-root>"

# Hidden unless scripts are off. Without scripts the stylesheet of the site styles it (styles.scss).
HIDDEN_WITH_SCRIPTS = (
    "<style>.page-text{display:none}</style>"
    "<noscript><style>.page-text{display:block}</style></noscript>"
)

# The pages that show a document from docs/, as in frontend/src/app/app.routes.ts.
DOCUMENTS = {
    "/achtergrond": "achtergrond",
    "/plan/beheerplan": "beheerplan",
    "/plan/bodem": "bodem",
    "/plan/water": "water",
}


def with_text(dist: Path, page: str, path: str) -> str:
    """The HTML of a public page, with the text of that page in it."""
    text = page_text(dist, path)
    page = page.replace(APP_ROOT, f'<app-root><div class="page-text">{text}</div></app-root>', 1)
    return page.replace("</head>", f"{HIDDEN_WITH_SCRIPTS}</head>", 1)


# Only asked for pages that exist, and the files of a build never change.
@cache
def page_text(dist: Path, path: str) -> str:
    """The links to all pages, and the heading and text of the page at `path`."""
    content = dist / "content"
    titles = {"/": SITE_NAME} | {
        address: preview["title"]
        for address, preview in _json(content / "previews.json").get("pages", {}).items()
    }
    links = "".join(f"<li>{_link(address, label)}</li>" for address, label in _menu(content))

    if path.startswith("/logboek/"):
        body = _entry(content, path.removeprefix("/logboek/"))
    elif path in DOCUMENTS:
        body = _document(dist, DOCUMENTS[path], path)
    else:
        heading = f"<h1>{escape(titles.get(path, SITE_NAME))}</h1>"
        match path:
            case "/":
                body = heading + _markdown(content / "home.md") + _residents_block(content)
            case "/plan":
                body = _plan(content)
            case "/plan/hoogte":
                body = heading + _markdown(content / "hoogte.md")
            case "/logboek":
                body = heading + _logbook(content)
            case "/fotos":
                body = heading + _photos(content)
            case "/bewoners":
                body = _residents(content, heading)
            case _:
                body = heading
    return f'<nav aria-label="Pagina\'s"><ul>{links}</ul></nav><main>{body}</main>'


def _json(file: Path) -> dict[str, Any]:
    if not file.is_file():
        return {}
    data: dict[str, Any] = json.loads(file.read_text(encoding="utf-8"))
    return data


def _menu(content: Path) -> list[tuple[str, str]]:
    """Home and the pages of menu.json in menu order, each before the pages below it."""
    links = [("/", SITE_NAME)]
    for page in _json(content / "menu.json").get("pages", []):
        links += [(one["path"], one["label"]) for one in [page, *page.get("children", [])]]
    return links


def _read(file: Path) -> str:
    return file.read_text(encoding="utf-8") if file.is_file() else ""


def _link(address: str, text: str) -> str:
    return f'<a href="{escape(address)}">{escape(text)}</a>'


def _long_date(day: str) -> str:
    """The date as the app writes it, in a <time> element."""
    value = date.fromisoformat(day)
    return (
        f'<time datetime="{escape(day)}">{value.day} {MONTHS[value.month - 1]} {value.year}</time>'
    )


def _parser(*, breaks: bool) -> MarkdownIt:
    # Without `html`, tags in a file show as text. Links such as `javascript:` stay text too.
    return MarkdownIt("commonmark", {"html": False, "breaks": breaks}).enable("table")


def _tokens(parser: MarkdownIt, markdown: str) -> list[Token]:
    """The Markdown without the open questions to the owner, paragraphs `[BART: …]`."""
    tokens = parser.parse(markdown)
    kept: list[Token] = []
    skipping = False
    for index, token in enumerate(tokens):
        if token.type == "paragraph_open" and tokens[index + 1].content.startswith("[BART:"):
            skipping = True
        if not skipping:
            kept.append(token)
        elif token.type == "paragraph_close":
            skipping = False
    return kept


def _render(parser: MarkdownIt, tokens: list[Token]) -> str:
    return str(parser.renderer.render(tokens, parser.options, {}))


def _markdown(file: Path) -> str:
    """A text file of public/content/. A `---` line only means something to the app."""
    parser = _parser(breaks=False)
    return _render(parser, [t for t in _tokens(parser, _read(file)) if t.type != "hr"])


def heading_id(text: str, used: set[str]) -> str:
    """The same ids as frontend/src/app/heading-id.ts makes."""
    plain = re.sub("[\u0300-\u036f]", "", unicodedata.normalize("NFD", text.lower()))
    slug = re.sub(r"[^a-z0-9 _-]", "", plain).replace(" ", "-")
    unique, number = slug, 2
    while unique in used:
        unique, number = f"{slug}-{number}", number + 1
    used.add(unique)
    return unique


def _document(dist: Path, name: str, path: str) -> str:
    # The build copies each document to media/, with a hash in its name (app.routes.ts).
    file = next(iter(sorted((dist / "media").glob(f"{name}-*.md"))), None)
    if file is None:
        return ""
    parser = _parser(breaks=True)
    tokens = _tokens(parser, _read(file))
    used: set[str] = set()
    for index, token in enumerate(tokens):
        if token.type == "heading_open" and token.tag != "h1":
            token.attrSet("id", heading_id(tokens[index + 1].content, used))
        elif token.type == "table_open":
            token.attrSet("class", "table")
        for child in token.children or []:
            if child.type == "link_open":
                # As frontend/src/app/doc-page/doc.ts: the documents link to each other by file name.
                href = re.sub(r"^(\w+)\.md(?=#|$)", r"/plan/\1", str(child.attrGet("href")))
                # With <base href="/">, a link to a heading needs the address of the page.
                child.attrSet("href", path + href if href.startswith("#") else href)
    return _render(parser, tokens)


def _plan(content: Path) -> str:
    """plan.md, with the height after its first section, where the app puts it."""
    parser = _parser(breaks=False)
    # Without the photos: they only illustrate the text.
    tokens = _tokens(parser, _read(content / "plan.md"))
    for token in tokens:
        if token.type == "inline":
            token.children = [child for child in token.children or [] if child.type != "image"]
    sections = [i for i, t in enumerate(tokens) if t.type == "heading_open" and t.tag == "h2"]
    after_first = sections[1] if len(sections) > 1 else len(tokens)
    above = _markdown(content / "boven.md") if (content / "boven" / "boven.json").is_file() else ""
    return (
        _render(parser, tokens[:after_first])
        + above
        + _markdown(content / "hoogte-kort.md")
        + _render(parser, tokens[after_first:])
    )


def _photos_by_id(content: Path) -> dict[str, dict[str, Any]]:
    return {photo["id"]: photo for photo in _json(content / "photos.json").get("photos", [])}


def _image(photo: dict[str, Any], alt: str) -> str:
    """The smallest file of a photo, loaded only when it comes into view."""
    image = photo["images"][0]
    return (
        f'<img src="/content/photos/{escape(image["file"])}" alt="{escape(alt)}"'
        f' width="{int(image["width"])}" height="{int(image["height"])}" loading="lazy">'
    )


def _figure(photo: dict[str, Any], *, with_date: bool = False) -> str:
    caption = escape(photo["caption"])
    if with_date and photo["date"]:
        caption += f" ({_long_date(photo['date'])})" if caption else _long_date(photo["date"])
    figure = _image(photo, photo["alt"] or photo["caption"])
    if caption:
        figure += f"<figcaption>{caption}</figcaption>"
    return f"<figure>{figure}</figure>"


def _season(day: str | None) -> str:
    """The same names as frontend/src/app/gallery/seasons.ts gives."""
    if not day:
        return "Zonder datum"
    value = date.fromisoformat(day)
    if value.month == 12 or value.month <= 2:
        first = value.year if value.month == 12 else value.year - 1
        return f"Winter {first}/{first + 1}"
    return f"{('Lente', 'Zomer', 'Herfst')[value.month // 3 - 1]} {value.year}"


def _photos(content: Path) -> str:
    # The order of the album (frontend/src/app/photos.ts): newest first, without a date last.
    album = [p for p in reversed(list(_photos_by_id(content).values())) if p["in_album"]]
    album.sort(key=lambda photo: photo["date"] or "", reverse=True)
    seasons: dict[str, str] = {}
    for photo in album:
        name = _season(photo["date"])
        seasons[name] = seasons.get(name, "") + _figure(photo, with_date=True)
    return "".join(f"<h2>{name}</h2>{figures}" for name, figures in seasons.items())


def _entries(content: Path) -> list[dict[str, Any]]:
    """Newest first."""
    entries: list[dict[str, Any]] = _json(content / "logboek.json").get("entries", [])
    return entries


def _entry_link(entry: dict[str, Any]) -> str:
    return _link(f"/logboek/{entry['slug']}", entry["title"])


def _logbook(content: Path) -> str:
    items = "".join(
        f"<li>{_long_date(entry['date'])}: {_entry_link(entry)}</li>" for entry in _entries(content)
    )
    return f"<ul>{items}</ul>" if items else "<p>Er staat nog niets in het logboek.</p>"


def _entry(content: Path, slug: str) -> str:
    entries = _entries(content)
    index = next((i for i, entry in enumerate(entries) if entry["slug"] == slug), None)
    if index is None:
        return ""
    entry = entries[index]
    photos = _photos_by_id(content)
    text = "".join(f"<p>{escape(paragraph)}</p>" for paragraph in entry["paragraphs"])
    figures = "".join(_figure(photos[id]) for id in entry["photos"] if id in photos)
    neighbours = ""
    if index + 1 < len(entries):
        neighbours += f"<li>Eerder: {_entry_link(entries[index + 1])}</li>"
    if index > 0:
        neighbours += f"<li>Later: {_entry_link(entries[index - 1])}</li>"
    return (
        f"<h1>{escape(entry['title'])}</h1><p>{_long_date(entry['date'])}</p>{text}{figures}"
        f"<ul>{neighbours}</ul>"
    )


def _residents_block(content: Path) -> str:
    """The link to "Wie woont hier", as in the block on the home page (home.html)."""
    count = _json(content / "photos.json").get("home", {}).get("species")
    if count is None:
        return ""
    species = "soort" if count == 1 else "soorten"
    return (
        f"<h2>{_link('/bewoners', 'Wie woont hier')}</h2>"
        f"<p>{int(count)} {species} die ik op het land heb gezien</p>"
    )


def _residents(content: Path, heading: str) -> str:
    """bewoners.md with its photos, and the part about Waarneming.nl."""
    parser = _parser(breaks=False)
    tokens = _tokens(parser, _read(content / "bewoners.md"))
    photos = _photos_by_id(content)

    # The first argument is the renderer: add_render_rule makes the function a method of it.
    def image(_: object, tokens: list[Token], index: int, *__: object) -> str:
        # ![description](photo ID); a photo that does not exist is left out, as in the app.
        token = tokens[index]
        photo = photos.get(str(token.attrGet("src")))
        return _image(photo, token.content or photo["alt"] or photo["caption"]) if photo else ""

    parser.add_render_rule("image", image)
    # Without the file the page still has its title (residents.ts).
    text = _render(parser, tokens) or heading
    return text + _markdown(content / "waarneming.md")
