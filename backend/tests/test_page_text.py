"""The text of each page in the HTML, for whoever does not run scripts."""

import gzip
import json
import re
import shutil
from collections.abc import Iterator
from html import unescape
from pathlib import Path

import pytest
from django.test import Client, override_settings

from api.page_text import page_text

ROOT = Path(__file__).resolve().parents[2]
INDEX = ROOT / "frontend/src/index.html"
CONTENT = ROOT / "frontend/public/content"
DOCUMENTS = ("achtergrond", "beheerplan", "bodem", "water")
PAGES = list(json.loads((CONTENT / "previews.json").read_text())["pages"])
ENTRIES = json.loads((CONTENT / "logboek.json").read_text())["entries"]
PHOTOS = json.loads((CONTENT / "photos.json").read_text())["photos"]

# Address, heading and a piece of the text.
EXPECTED = [
    ("/", "Landje Beesd", "Ik graaf poelen voor kikkers en libellen."),
    ("/plan", "Het plan", "Met een zeis kan ik om een mooie plant heen maaien."),
    ("/plan/beheerplan", "Beheerplan Land Kooiweg", "Het land mag verwilderen."),
    ("/plan/bodem", "Bodem", "Het grasland ligt op zware, kalkloze rivierklei."),
    ("/plan/water", "Water en poelen", "In de winter is het land nat en lopen de poelen vol."),
    ("/plan/hoogte", "Hoogte en planten", "Op de ruggen droogt de grond het eerst uit"),
    ("/achtergrond", "Achtergrond", "Voor wie meer wil weten over het land"),
    ("/logboek", "Logboek", ENTRIES[-1]["title"]),
    ("/fotos", "Foto's", next(p["caption"] for p in PHOTOS if p["in_album"] and p["caption"])),
    ("/bewoners", "Wie woont hier", "De rupsen eten van ooievaarsbekken."),
]


def build(folder: Path) -> Path:
    """What the build makes of the committed files, without the photos and scripts."""
    (folder / "media").mkdir(parents=True)
    shutil.copytree(CONTENT, folder / "content", ignore=shutil.ignore_patterns("*.webp", "*.jpg"))
    shutil.copy(INDEX, folder)
    for name in DOCUMENTS:
        shutil.copy(ROOT / "docs" / f"{name}.md", folder / "media" / f"{name}-ABCD1234.md")
    return folder


@pytest.fixture
def dist(tmp_path: Path) -> Iterator[Path]:
    folder = build(tmp_path / "dist")
    with override_settings(FRONTEND_DIST=folder, WHITENOISE_ROOT=folder):
        yield folder


def text_of(path: str) -> str:
    """What the server puts inside <app-root> for a page."""
    response = Client().get(path)
    assert response.status_code == 200
    page = response.getvalue().decode()
    match = re.search(r'<app-root><div class="page-text">(.*)</div></app-root>', page, re.DOTALL)
    assert match
    return match[1]


def words(html: str) -> str:
    return " ".join(unescape(re.sub(r"<[^>]+>", " ", html)).split())


def test_every_public_page_is_expected() -> None:
    assert {path for path, *_ in EXPECTED} == {"/", *PAGES}


@pytest.mark.parametrize(("path", "heading", "sentence"), EXPECTED)
def test_each_page_has_its_heading_and_text(
    dist: Path, path: str, heading: str, sentence: str
) -> None:
    text = text_of(path)

    assert f"<h1>{heading}</h1>" in unescape(text)
    assert sentence in words(text)
    assert "[BART" not in text
    # Every other page can be reached.
    for other in ["/", *PAGES]:
        assert f'<a href="{other}">' in text


def test_home_links_to_the_residents_with_the_number_of_species(dist: Path) -> None:
    count = json.loads((CONTENT / "photos.json").read_text())["home"]["species"]

    text = text_of("/")

    assert (
        '<h2><a href="/bewoners">Wie woont hier</a></h2>'
        f"<p>{count} soorten die ik op het land heb gezien</p>"
    ) in text


@pytest.mark.parametrize(
    ("species", "text"),
    [(None, None), (1, "1 soort die ik op het land heb gezien")],
)
def test_the_residents_on_home_follow_the_number(
    tmp_path: Path, species: int | None, text: str | None
) -> None:
    (tmp_path / "content").mkdir()
    (tmp_path / "content/photos.json").write_text(json.dumps({"home": {"species": species}}))

    body = page_text(tmp_path, "/")

    assert ("Wie woont hier</a></h2>" in body) == (text is not None)
    assert text is None or text in body


def test_the_links_are_in_menu_order(dist: Path) -> None:
    links = re.findall(r'<li><a href="([^"]*)">', text_of("/").partition("</nav>")[0])

    assert links == [
        "/",
        "/fotos",
        "/logboek",
        "/bewoners",
        "/plan",
        "/plan/beheerplan",
        "/plan/bodem",
        "/plan/water",
        "/plan/hoogte",
        "/achtergrond",
    ]
    # No public page is left out of the menu.
    assert set(links) == {"/", *PAGES}


def test_the_documents_do_have_open_questions() -> None:
    assert "[BART:" in (ROOT / "docs/beheerplan.md").read_text()


def test_the_text_is_hidden_only_with_scripts(dist: Path) -> None:
    page = Client().get("/plan").getvalue().decode()

    assert (
        "<style>.page-text{display:none}</style>"
        "<noscript><style>.page-text{display:block}</style></noscript></head>"
    ) in page


@pytest.mark.parametrize("path", ["/login", "/status", "/onbekend", "/logboek/2020-01-01"])
def test_other_addresses_have_no_text(dist: Path, path: str) -> None:
    page = Client().get(path).getvalue().decode()

    assert "<app-root></app-root>" in page
    assert "page-text" not in page


@pytest.mark.parametrize("entry", ENTRIES, ids=lambda entry: entry["slug"])
def test_an_entry_has_its_date_title_text_and_photos(dist: Path, entry: dict[str, object]) -> None:
    text = text_of(f"/logboek/{entry['slug']}")

    assert f"<h1>{entry['title']}</h1>" in unescape(text)
    assert f'<time datetime="{entry["date"]}">' in text
    for paragraph in entry["paragraphs"]:  # type: ignore[attr-defined]  # a list in the JSON
        assert " ".join(paragraph.split()) in words(text)
    photos = {photo["id"]: photo for photo in PHOTOS}
    for id in entry["photos"]:  # type: ignore[attr-defined]  # a list in the JSON
        assert f'alt="{photos[id]["alt"] or photos[id]["caption"]}"' in unescape(text)
        assert photos[id]["caption"] in words(text)


def test_the_logbook_lists_every_entry(dist: Path) -> None:
    text = text_of("/logboek")

    for entry in ENTRIES:
        assert f'<a href="/logboek/{entry["slug"]}">' in text
        assert f'datetime="{entry["date"]}"' in text


def test_the_photos_are_small_and_lazy(dist: Path) -> None:
    images = re.findall(r"<img [^>]*>", text_of("/fotos"))

    assert len(images) == sum(photo["in_album"] for photo in PHOTOS)
    assert all('loading="lazy"' in image and "-480.webp" in image for image in images)


def test_the_plan_has_the_height_after_its_first_section(dist: Path) -> None:
    text = words(text_of("/plan"))

    order = [
        "Het doel: veel bloemen en insecten",
        "Het land van boven",
        "Een paar decimeter maakt het verschil",
        "Maaien met de zeis, stukje voor stukje",
    ]
    assert sorted(order, key=text.index) == order


def test_the_links_in_the_documents_lead_to_headings_that_exist(dist: Path) -> None:
    texts = {path: text_of(path) for path in ["/", *PAGES]}
    links = [
        href.partition("#")
        for text in texts.values()
        for href in re.findall(r'href="(/[^"]*#[^"]*)"', text)
    ]

    assert links
    for path, _, fragment in links:
        assert f'id="{fragment}"' in texts[path], f"{path}#{fragment}"
    assert '<table class="table">' in texts["/plan/water"]
    assert '<a href="/plan/water">' in texts["/plan/bodem"]


def test_text_from_a_file_cannot_add_html(dist: Path) -> None:
    (dist / "content/home.md").write_text(
        "<script>alert(1)</script>\n\n[x](javascript:alert(1))\n\n[BART: vraag]\n\n- [BART: ook]\n"
    )
    logbook = {"entries": [{**ENTRIES[0], "slug": "x", "title": "<b>", "paragraphs": ["<i>"]}]}
    (dist / "content/logboek.json").write_text(json.dumps(logbook))

    for path in ["/", "/logboek/x", "/logboek"]:
        text = text_of(path)
        assert "<script" not in text
        assert "<b>" not in text
        assert "<i>" not in text
        assert 'href="javascript' not in text
        assert "[BART" not in text


def test_the_files_are_read_once(dist: Path) -> None:
    first = text_of("/plan")
    (dist / "content/plan.md").write_text("# Anders")

    assert text_of("/plan") == first


def test_without_the_files_a_page_still_has_its_links(tmp_path: Path) -> None:
    for path in ["/", "/plan", "/plan/water", "/logboek", "/fotos", "/bewoners", "/nieuw"]:
        assert 'aria-label="Pagina\'s"' in page_text(tmp_path, path)
    assert "<h1>Landje Beesd</h1>" in page_text(tmp_path, "/bewoners")


@pytest.mark.parametrize("path", ["/", "/plan/beheerplan", f"/logboek/{ENTRIES[0]['slug']}"])
def test_the_pages_are_sent_compressed(dist: Path, path: str) -> None:
    response = Client().get(path, headers={"Accept-Encoding": "gzip, br"})

    assert response["Content-Encoding"] == "gzip"
    assert b"page-text" in gzip.decompress(response.content)
