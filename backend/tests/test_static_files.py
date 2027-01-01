import json
import re
from collections.abc import Iterator
from pathlib import Path

import pytest
from django.test import Client, override_settings

from api.preload import OVERVIEW_SIZES

ROOT = Path(__file__).resolve().parents[2]
PHOTO = "0123456789abcdef"
INDEX = "<html><head><title>Landje Beesd</title></head><body></body></html>"


def write(dist: Path, name: str, text: str = "x") -> None:
    (dist / name).parent.mkdir(parents=True, exist_ok=True)
    (dist / name).write_text(text)


def photos(overview: str | None) -> str:
    images = [{"file": f"{PHOTO}-{width}.webp", "width": width} for width in (480, 960)]
    return json.dumps({"photos": [{"id": PHOTO, "images": images}], "home": {"overview": overview}})


@pytest.fixture
def dist(tmp_path: Path) -> Iterator[Path]:
    write(tmp_path, "index.html", INDEX)
    write(tmp_path, "content/photos.json", photos(PHOTO))
    with override_settings(FRONTEND_DIST=tmp_path, WHITENOISE_ROOT=tmp_path):
        yield tmp_path


def get(path: str) -> tuple[str, str]:
    """The page or file, and its Cache-Control header. A new client indexes the files again."""
    response = Client().get(path)
    assert response.status_code == 200
    return response.getvalue().decode(), response.headers.get("Cache-Control", "")


def test_the_home_page_preloads_the_overview_photo_and_the_photo_data(dist: Path) -> None:
    page, _ = get("/")

    assert (
        '<link rel="preload" as="image" fetchpriority="high" imagesrcset="'
        f"/content/photos/{PHOTO}-480.webp 480w, /content/photos/{PHOTO}-960.webp 960w"
        '" imagesizes="100vw">'
    ) in page
    assert 'as="fetch" href="/content/photos.json" crossorigin="anonymous"' in page
    assert page.index("preload") < page.index("</head>")


@pytest.mark.parametrize("path", ["/fotos", "/plan", "/logboek", "/logboek/2026-05-01"])
def test_other_pages_preload_nothing(dist: Path, path: str) -> None:
    entry = {
        "slug": "2026-05-01",
        "date": "2026-05-01",
        "title": "T",
        "paragraphs": [],
        "photos": [],
    }
    write(dist, "content/logboek.json", json.dumps({"entries": [entry]}))
    page, _ = get(path)
    assert "preload" not in page


@pytest.mark.parametrize("overview", [None, "unknown"])
def test_without_an_overview_photo_only_the_data_is_preloaded(
    dist: Path, overview: str | None
) -> None:
    write(dist, "content/photos.json", photos(overview))
    page, _ = get("/")
    assert page.count("preload") == 1
    assert "/content/photos.json" in page


def test_the_home_page_preloads_the_two_fonts_of_its_top(dist: Path) -> None:
    for name in (
        "young-serif-latin-400-normal-3B4FUCLX",
        "nunito-sans-latin-700-normal-NFL7QPZW",
        "nunito-sans-latin-400-normal-SNECG754",
    ):
        write(dist, f"media/{name}.woff2")
    page, _ = get("/")

    assert re.findall(r'<link rel="preload" as="font"[^>]*>', page) == [
        f'<link rel="preload" as="font" type="font/woff2" href="/media/{name}.woff2" crossorigin>'
        for name in (
            "young-serif-latin-400-normal-3B4FUCLX",
            "nunito-sans-latin-700-normal-NFL7QPZW",
        )
    ]


def test_without_photos_the_home_page_is_the_index(dist: Path) -> None:
    (dist / "content/photos.json").unlink()
    page, cache = get("/")
    assert page == INDEX
    assert cache == "max-age=60, public"


@pytest.mark.parametrize(
    "path",
    [
        f"content/photos/{PHOTO}-480.webp",
        "main-OZI7HTE6.js",
        "chunk-HJJbPgww.js",
        "styles-75E2OMAM.css",
        "media/nunito-sans-latin-400-normal-SNECG754.woff2",
    ],
)
def test_files_that_never_change_are_kept_for_a_year(dist: Path, path: str) -> None:
    write(dist, path)
    _, cache = get(f"/{path}")
    assert cache == "max-age=31536000, public, immutable"


@pytest.mark.parametrize(
    "path",
    [
        "content/photos.json",
        "content/logboek.json",
        "content/werk.json",
        "content/preview.jpg",
        "content/logboek/2026-05-01.jpg",
        "content/previews.json",
        "content/previews/plan.jpg",
        "content/boven/luchtfoto.webp",
        "content/boven/boven.json",
        "content/plan.md",
        "favicon.svg",
    ],
)
def test_files_that_change_under_the_same_name_are_kept_shortly(dist: Path, path: str) -> None:
    write(dist, path, photos(PHOTO))
    _, cache = get(f"/{path}")
    assert cache == "max-age=60, public"


def test_the_home_page_is_kept_shortly(dist: Path) -> None:
    assert get("/")[1] == "max-age=60, public"


def test_the_preload_asks_for_the_same_size_as_the_large_photo() -> None:
    home = (ROOT / "frontend/src/app/home/home.html").read_text()
    large = re.search(r"<img\b[^>]*data-testid=\"overview\"", home)
    assert large
    assert f'sizes="{OVERVIEW_SIZES}"' in large[0]
