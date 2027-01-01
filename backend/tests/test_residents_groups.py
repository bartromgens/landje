"""The address and link preview of each group on "Wie woont hier"."""

import io
import json
import re
import shutil
from collections.abc import Iterator
from html import escape
from pathlib import Path

import pytest
from django.core.management import call_command
from django.test import Client, override_settings
from PIL import Image

from photos.residents import species_groups
from tests.photo_files import make_photo

ROOT = Path(__file__).resolve().parents[2]
INDEX = ROOT / "frontend/src/index.html"
CONTENT = ROOT / "frontend/public/content"
SITE = "https://landjebeesd.nl"
GROUPS = species_groups(CONTENT / "bewoners.md")


@pytest.fixture
def dist(tmp_path: Path) -> Iterator[Path]:
    folder = tmp_path / "dist"
    (folder / "content").mkdir(parents=True)
    shutil.copy(INDEX, folder)
    for name in ("previews.json", "logboek.json", "bewoners.md", "photos.json", "menu.json"):
        shutil.copy(CONTENT / name, folder / "content")
    with override_settings(FRONTEND_DIST=folder):
        yield folder


def meta(page: str, name: str) -> str:
    match = re.search(rf'<meta\s+(?:name|property)="{name}"\s+content="([^"]*)"', page)
    assert match
    return match[1]


@pytest.mark.parametrize("suffix", ["", "/"])
@pytest.mark.parametrize("group", GROUPS, ids=lambda group: group.slug)
def test_each_group_has_its_own_preview(dist: Path, group: object, suffix: str) -> None:
    assert group in GROUPS
    found = GROUPS[GROUPS.index(group)]
    response = Client().get(f"/bewoners/{found.slug}{suffix}")

    assert response.status_code == 200
    page = response.getvalue().decode()
    title = escape(f"{found.title} · Wie woont hier · Landje Beesd")
    text = f"{found.count} soorten die ik op het land heb gezien."
    assert f"<title>{title}</title>" in page
    assert meta(page, "og:title") == title
    assert meta(page, "description") == meta(page, "og:description") == text
    assert meta(page, "og:url") == f"{SITE}/bewoners/{found.slug}"
    # It is the same page.
    assert f'<link rel="canonical" href="{SITE}/bewoners"' in page
    assert 'name="robots"' not in page
    # With the text of the page, as /bewoners.
    assert f"<h2>{escape(found.title)}</h2>" in page

    image = meta(page, "og:image")
    assert image == f"{SITE}/content/previews/bewoners-{found.slug}.jpg"
    with Image.open(CONTENT / "previews" / f"bewoners-{found.slug}.jpg") as preview:
        assert (preview.format, preview.size) == ("JPEG", (1200, 630))
        assert not preview.getexif()


def test_the_addresses_are_without_accents_and_spaces() -> None:
    slugs = [group.slug for group in GROUPS]
    assert {"vlinders", "hommels-en-wespen", "amfibieen"} <= set(slugs)


@pytest.mark.parametrize("path", ["/bewoners/vissen", "/bewoners/Vlinders", "/bewoners/a.b/"])
def test_an_unknown_group_is_not_found_and_shows_the_page(dist: Path, path: str) -> None:
    response = Client().get(path)

    assert response.status_code == 404
    page = response.getvalue().decode()
    assert '<meta name="robots" content="noindex" />' in page
    assert 'rel="canonical"' not in page
    assert "<h1>Wie woont hier</h1>" in page


def test_the_sitemap_lists_only_the_whole_page(dist: Path) -> None:
    xml = Client().get("/sitemap.xml").content.decode()
    assert f"<loc>{SITE}/bewoners</loc>" in xml
    assert f"{SITE}/bewoners/" not in xml


def test_without_the_preview_data_a_group_is_the_index(dist: Path) -> None:
    (dist / "content/previews.json").unlink()
    response = Client().get("/bewoners/vlinders")
    assert response.getvalue().decode() == INDEX.read_text()


def test_a_new_group_only_takes_bewoners_md_and_the_import(tmp_path: Path) -> None:
    source, output = tmp_path / "source", tmp_path / "output"
    (source / "photos").mkdir(parents=True)
    (source / "photos.toml").write_text("")
    (source / "photos" / "a.jpg").write_bytes(make_photo())

    def run() -> dict[str, dict[str, str]]:
        call_command(
            "import_photos",
            photos=source / "photos",
            tracks=source / "originals",
            source=source,
            output=output,
            stdout=io.StringIO(),
            stderr=io.StringIO(),
        )
        data = json.loads((output / "previews.json").read_text())
        groups: dict[str, dict[str, str]] = data.get("groups", {})
        return groups

    assert run() == {}
    photo = json.loads((output / "photos.json").read_text())["photos"][0]["id"]

    # Only bewoners.md changes. The first species of the group has no photo.
    (output / "bewoners.md").write_text(
        "# Wie\n\n## Kevers en óók wantsen\n\n### Een\n\nTekst.\n\n"
        f"### Twee\n\n*Latijn*\n\n![Beeld]({photo})\n\n## Vissen\n\n### Drie\n"
    )
    name = "bewoners-kevers-en-ook-wantsen.jpg"
    assert run() == {
        "kevers-en-ook-wantsen": {
            "title": "Kevers en óók wantsen · Wie woont hier",
            "text": "2 soorten die ik op het land heb gezien.",
            "image": f"/content/previews/{name}",
        },
        "vissen": {
            "title": "Vissen · Wie woont hier",
            "text": "1 soort die ik op het land heb gezien.",
        },
    }
    with Image.open(output / "previews" / name) as preview:
        assert (preview.format, preview.size) == ("JPEG", (1200, 630))

    (output / "bewoners.md").unlink()
    assert run() == {}
    assert not (output / "previews" / name).exists()


def test_the_preview_of_a_group_shows_the_whole_photo() -> None:
    from photos.processing import WebImage, whole_preview_image

    # A square photo with a red strip at the top, which a cut from the middle would lose.
    photo = Image.new("RGB", (900, 900), (0, 0, 255))
    photo.paste((255, 0, 0), (0, 0, 900, 90))
    data = io.BytesIO()
    photo.save(data, "PNG")

    with Image.open(
        io.BytesIO(whole_preview_image(WebImage(900, 900, data.getvalue())))
    ) as preview:
        top = preview.convert("RGB").getpixel((600, 20))
    assert isinstance(top, tuple)
    assert top[0] > 200 > 60 > top[2]
