"""What search engines get: `noindex` or not, the status, the official address, robots.txt and
the sitemap."""

import json
import re
import shutil
from collections.abc import Iterator
from pathlib import Path
from xml.etree import ElementTree

import pytest
from django.test import Client, override_settings

ROOT = Path(__file__).resolve().parents[2]
INDEX = ROOT / "frontend/src/index.html"
PUBLIC = ROOT / "frontend/public"
SITE = "https://landjebeesd.nl"
SITEMAP = "{http://www.sitemaps.org/schemas/sitemap/0.9}"

PAGES = list(json.loads((PUBLIC / "content/previews.json").read_text())["pages"])
ENTRIES = json.loads((PUBLIC / "content/logboek.json").read_text())["entries"]
PUBLIC_ADDRESSES = ["/", *PAGES, *(f"/logboek/{entry['slug']}" for entry in ENTRIES)]
UNKNOWN = [
    "/onbekend",
    "/plan/onbekend",
    "/Plan",
    "/logboek/2020-01-01",
    "/logboek/ONBEKEND",
    "/logboek/2020-01-01/meer",
    "/content/weg.json",
]


@pytest.fixture
def dist(tmp_path: Path) -> Iterator[Path]:
    folder = tmp_path / "dist"
    (folder / "content").mkdir(parents=True)
    shutil.copy(INDEX, folder)
    shutil.copy(PUBLIC / "robots.txt", folder)
    for name in ("previews.json", "logboek.json", "photos.json"):
        shutil.copy(PUBLIC / "content" / name, folder / "content")
    with override_settings(FRONTEND_DIST=folder, WHITENOISE_ROOT=folder):
        yield folder


def canonical(page: str) -> list[str]:
    return re.findall(r'<link rel="canonical" href="([^"]*)"', page)


@pytest.mark.parametrize("path", PUBLIC_ADDRESSES)
def test_a_public_page_may_be_indexed_under_its_official_address(dist: Path, path: str) -> None:
    for address in (path, path.rstrip("/") + "/", f"{path}?van=app"):
        response = Client().get(address)

        assert response.status_code == 200, address
        page = response.getvalue().decode()
        assert "noindex" not in page, address
        assert canonical(page) == [SITE + path], address
        assert f'property="og:url" content="{SITE + path}"' in page, address


@pytest.mark.parametrize("path", ["/login", "/login/", "/status", "/status/"])
def test_a_private_page_is_not_indexed(dist: Path, path: str) -> None:
    response = Client().get(path)

    assert response.status_code == 200
    page = response.getvalue().decode()
    assert '<meta name="robots" content="noindex" />' in page
    assert canonical(page) == []


@pytest.mark.parametrize("path", UNKNOWN)
def test_an_unknown_address_is_not_found_and_shows_the_site(dist: Path, path: str) -> None:
    response = Client().get(path)

    assert response.status_code == 404
    page = response.getvalue().decode()
    assert "<app-root>" in page
    assert '<meta name="robots" content="noindex" />' in page
    assert canonical(page) == []


def test_every_route_of_the_app_is_a_known_page() -> None:
    routes = (ROOT / "frontend/src/app/app.routes.ts").read_text()
    paths = {f"/{path}" for path in re.findall(r"(?:path: |docPage\()'([^':*]*)'", routes)}

    assert paths == {"/", "/login", "/status", *PAGES}


def test_the_sitemap_lists_every_page_and_entry_and_nothing_else(dist: Path) -> None:
    response = Client().get("/sitemap.xml")

    assert response.status_code == 200
    assert response["Content-Type"] == "application/xml"
    root = ElementTree.fromstring(response.content)
    listed = {
        url.findtext(f"{SITEMAP}loc"): url.findtext(f"{SITEMAP}lastmod")
        for url in root.findall(f"{SITEMAP}url")
    }
    assert len(root) == len(PUBLIC_ADDRESSES)
    dates = {f"/logboek/{entry['slug']}": entry["date"] for entry in ENTRIES}
    assert listed == {SITE + path: dates.get(path) for path in PUBLIC_ADDRESSES}


@pytest.mark.parametrize("name", ["previews.json", "logboek.json"])
def test_without_the_data_there_is_no_sitemap(dist: Path, name: str) -> None:
    (dist / "content" / name).unlink()
    assert Client().get("/sitemap.xml").status_code == 404


def test_robots_txt_welcomes_everyone(dist: Path) -> None:
    response = Client().get("/robots.txt")

    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/plain")
    assert response.getvalue().decode() == (
        f"User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: {SITE}/sitemap.xml\n"
    )


def test_the_app_uses_the_same_address_and_private_pages() -> None:
    app = (ROOT / "frontend/src/app/page-address.ts").read_text()
    assert f"const SITE = '{SITE}';" in app
    assert "const PRIVATE_PAGES = ['/login', '/status'];" in app
