import json
import re
from pathlib import Path

from photos.logbook import read_logbook
from photos.processing import WIDTHS

# Photos of amphibians: vulnerable species, so "show on map" is off (docs/brief.md).
WITHHELD_IDS = {"8e358078a12856c2", "0e873bf42bf45bda", "bb35a9eecdbf09e2"}

PHOTOS_JSON = Path(__file__).resolve().parents[2] / "frontend/public/content/photos.json"


def test_committed_photos_withhold_the_location_of_vulnerable_species() -> None:
    photos = json.loads(PHOTOS_JSON.read_text())["photos"]
    by_id = {photo["id"]: photo for photo in photos}

    assert by_id.keys() >= WITHHELD_IDS
    for photo_id in WITHHELD_IDS:
        assert by_id[photo_id]["location"] is None


def test_every_photo_has_all_sizes() -> None:
    for photo in json.loads(PHOTOS_JSON.read_text())["photos"]:
        widths = [image["width"] for image in photo["images"]]
        # Run import_photos --all when this fails.
        assert widths == [*(width for width in WIDTHS if width < widths[-1]), widths[-1]]
        for image in photo["images"]:
            assert PHOTOS_JSON.with_name("photos").joinpath(image["file"]).is_file()


def test_the_link_preview_image_exists() -> None:
    index = PHOTOS_JSON.parents[2] / "src/index.html"
    assert "/content/preview.jpg" in index.read_text()
    assert PHOTOS_JSON.with_name("preview.jpg").is_file()


def test_every_photo_in_the_plan_exists() -> None:
    plan = PHOTOS_JSON.with_name("plan.md").read_text()
    used = re.findall(r"!\[.*\]\((.+)\)", plan)
    assert used
    assert {photo["id"] for photo in json.loads(PHOTOS_JSON.read_text())["photos"]} >= set(used)


def test_the_committed_logbook_matches_its_source() -> None:
    entries = json.loads(PHOTOS_JSON.with_name("logboek.json").read_text())["entries"]
    source = read_logbook(PHOTOS_JSON.parents[3] / "content/logboek")
    # Run import_photos when this fails.
    assert [
        (entry["slug"], entry["date"], entry["title"], entry["paragraphs"], len(entry["photos"]))
        for entry in entries
    ] == [
        (entry.slug, entry.date.isoformat(), entry.title, entry.paragraphs, len(entry.photos))
        for entry in source
    ]


def test_every_photo_in_the_logbook_exists() -> None:
    entries = json.loads(PHOTOS_JSON.with_name("logboek.json").read_text())["entries"]
    ids = {photo["id"] for photo in json.loads(PHOTOS_JSON.read_text())["photos"]}
    for entry in entries:
        assert ids >= set(entry["photos"])
        if entry["photos"]:
            assert PHOTOS_JSON.with_name("logboek").joinpath(f"{entry['slug']}.jpg").is_file()


def test_the_committed_work_maps_hold_nothing_but_squares() -> None:
    entries = json.loads(PHOTOS_JSON.with_name("logboek.json").read_text())["entries"]
    for work_map in [entry["map"] for entry in entries if entry["map"]]:
        assert work_map.keys() == {"width", "height", "outlines", "cell", "cells"}
        # Sorted by place, so the order says nothing about the route.
        assert work_map["cells"] == sorted(work_map["cells"])
        assert all(1 <= level <= 5 for _, _, level in work_map["cells"])
