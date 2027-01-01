import io
import json
import re
import shutil
import tomllib
from collections.abc import Iterator
from html import escape
from pathlib import Path
from urllib.parse import urlsplit

import pytest
from django.core.management import CommandError, call_command
from django.test import Client, override_settings
from PIL import Image

from tests.photo_files import make_photo

ROOT = Path(__file__).resolve().parents[2]
INDEX = ROOT / "frontend/src/index.html"
PUBLIC = ROOT / "frontend/public"
SITE = "https://landjebeesd.nl"

# Address, title, text and the ID of the photo, as asked for.
PAGES = [
    ("/plan", "Het plan", "Wat ik met het landje wil, en hoe ik dat doe.", "41a8649140ffeff8"),
    (
        "/plan/beheerplan",
        "Beheerplan",
        "Wat ik doe, waar en waarom: zeisen, poelen graven en het bos met rust laten.",
        "7230304790e94a9e",
    ),
    (
        "/plan/bodem",
        "Bodem",
        "Het grasland ligt op zware, kalkloze rivierklei. Wat betekent dat voor wat er groeit?",
        "3e1aa78d9b7e3c16",
    ),
    (
        "/plan/water",
        "Water en poelen",
        "In de winter is het land nat, in een droge zomer zakt het water ver weg.",
        "972a888419460070",
    ),
    (
        "/plan/hoogte",
        "Hoogte en planten",
        "Waarom een paar decimeter hoogteverschil bepaalt wat er groeit.",
        "41a8649140ffeff8",
    ),
    (
        "/achtergrond",
        "Achtergrond",
        "Voor wie meer wil weten over het land, en waar je verder kunt lezen.",
        "05ceb715b985ee71",
    ),
    (
        "/logboek",
        "Logboek",
        "Wat ik op het landje doe, met foto's van elke keer.",
        "13a796aa5d206a92",
    ),
    ("/fotos", "Foto's", "Het landje door de seizoenen heen.", "10e37974b75b0e35"),
    (
        "/bewoners",
        "Wie woont hier",
        "De planten en dieren die op het landje zijn gezien.",
        "1a4266a10a9b5baf",
    ),
]


@pytest.fixture
def dist(tmp_path: Path) -> Iterator[Path]:
    """The committed data without the photos, as the pages need none of them."""
    folder = tmp_path / "dist"
    (folder / "content").mkdir(parents=True)
    shutil.copy(INDEX, folder)
    for name in ("previews.json", "logboek.json"):
        shutil.copy(PUBLIC / "content" / name, folder / "content")
    with override_settings(FRONTEND_DIST=folder):
        yield folder


def get(path: str) -> str:
    response = Client().get(path)
    assert response.status_code == 200
    return response.getvalue().decode()


def meta(page: str, name: str) -> str:
    match = re.search(rf'<meta\s+(?:name|property)="{name}"\s+content="([^"]*)"', page)
    assert match
    return match[1]


@pytest.mark.parametrize("suffix", ["", "/"])
@pytest.mark.parametrize(("path", "title", "text", "photo"), PAGES)
def test_each_page_has_its_own_preview(
    dist: Path, path: str, title: str, text: str, photo: str, suffix: str
) -> None:
    page = get(path + suffix)

    full = escape(f"{title} · Landje Beesd")
    assert f"<title>{full}</title>" in page
    assert meta(page, "og:title") == full
    assert meta(page, "description") == escape(text)
    assert meta(page, "og:description") == escape(text)
    assert meta(page, "og:url") == SITE + path
    assert meta(page, "og:type") == "website"
    images = [f"{SITE}/content/previews/{path[1:].replace('/', '-')}.jpg"]
    if path == "/plan/hoogte":
        # It has the photo of /plan, and shares that file until import_photos writes its own.
        images.append(f"{SITE}/content/previews/plan.jpg")
    assert meta(page, "og:image") in images


def test_the_general_preview_has_the_address_of_the_site() -> None:
    page = INDEX.read_text()
    assert meta(page, "og:url") == f"{SITE}/"
    assert meta(page, "og:image") == f"{SITE}/content/preview.jpg"


def test_the_committed_previews_match_their_source() -> None:
    settings = tomllib.loads((ROOT / "content/previews.toml").read_text())
    data = json.loads((PUBLIC / "content/previews.json").read_text())["pages"]
    photos = json.loads((PUBLIC / "content/photos.json").read_text())["photos"]
    ids = {photo["id"] for photo in photos}

    assert settings.keys() == data.keys() == {path for path, *_ in PAGES}
    for path, title, text, photo in PAGES:
        # Run import_photos when this fails.
        assert (data[path]["title"], data[path]["text"]) == (title, text)
        assert (settings[path]["title"], settings[path]["text"]) == (title, text)
        assert photo in ids


def test_every_preview_image_named_in_the_html_exists(dist: Path) -> None:
    entries = json.loads((PUBLIC / "content/logboek.json").read_text())["entries"]
    paths = [path for path, *_ in PAGES] + [f"/logboek/{entry['slug']}" for entry in entries]
    # Private pages have the general image.
    for path in [*paths, "/status"]:
        image = PUBLIC / urlsplit(meta(get(path), "og:image")).path.lstrip("/")
        assert image.is_file(), path
        with Image.open(image) as preview:
            assert (preview.format, preview.size) == ("JPEG", (1200, 630)), path
            assert not preview.getexif(), path


@pytest.mark.parametrize(
    "path", ["/status", "/login", "/onbekend", "/plan/onbekend", "/logboek/2020-01-01"]
)
def test_other_addresses_keep_the_general_preview(dist: Path, path: str) -> None:
    # Some of these do not exist, so the status is not checked here (test_search_engines.py).
    page = Client().get(path).getvalue().decode()
    general = INDEX.read_text()
    for name in ("description", "og:url", "og:title", "og:description", "og:image"):
        assert meta(page, name) == meta(general, name)
    assert "<title>Landje Beesd</title>" in page


@pytest.mark.parametrize("path", ["/plan", "/status"])
def test_the_pages_set_no_caching(dist: Path, path: str) -> None:
    assert "Cache-Control" not in Client().get(path).headers


def test_without_the_preview_data_a_page_is_the_index(dist: Path) -> None:
    (dist / "content/previews.json").unlink()
    assert get("/plan") == INDEX.read_text()


@pytest.fixture
def source(tmp_path: Path) -> Path:
    folder = tmp_path / "source"
    (folder / "photos").mkdir(parents=True)
    (folder / "photos.toml").write_text("")
    (folder / "photos" / "a.jpg").write_bytes(make_photo())
    return folder


def run(source: Path, output: Path) -> None:
    call_command(
        "import_photos",
        photos=source / "photos",
        tracks=source / "originals",
        source=source,
        output=output,
        stdout=io.StringIO(),
        stderr=io.StringIO(),
    )


def test_the_import_makes_and_removes_preview_images(source: Path, tmp_path: Path) -> None:
    output = tmp_path / "output"
    (source / "previews.toml").write_text(
        '["/plan/water"]\ntitle = "T"\ntext = "U"\nphoto = "a.jpg"\n'
    )
    run(source, output)
    with Image.open(output / "previews" / "plan-water.jpg") as image:
        assert (image.format, image.size) == ("JPEG", (1200, 630))
    assert json.loads((output / "previews.json").read_text()) == {
        "pages": {
            "/plan/water": {"title": "T", "text": "U", "image": "/content/previews/plan-water.jpg"}
        }
    }

    (source / "previews.toml").unlink()
    run(source, output)
    assert list((output / "previews").iterdir()) == []
    assert json.loads((output / "previews.json").read_text()) == {"pages": {}}


@pytest.mark.parametrize(
    ("text", "message"),
    [
        ('["/a"]\ntitle = "T"\ntext = "U"\nphoto = "weg.jpg"', 'no photo named "weg.jpg"'),
        ('["/a"]\ntitle = "T"\nphoto = "a.jpg"', "needs a title, text and photo"),
        ('["/a"]\ntitle = "T"\ntext = 1\nphoto = "a.jpg"', "needs a title, text and photo"),
        ('["a"]\ntitle = "T"\ntext = "U"\nphoto = "a.jpg"', "address of a page"),
        ('title = "T"', "address of a page"),
        ("[", "previews.toml"),
    ],
)
def test_the_import_stops_on_a_mistake_in_the_previews(
    source: Path, tmp_path: Path, text: str, message: str
) -> None:
    (source / "previews.toml").write_text(text)
    with pytest.raises(CommandError, match="Nothing was changed") as error:
        run(source, tmp_path / "output")
    assert message in str(error.value)
    assert not (tmp_path / "output").exists()
