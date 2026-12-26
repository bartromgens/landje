import json
import re
from pathlib import Path

# Photos of amphibians: vulnerable species, so "show on map" is off (docs/brief.md).
WITHHELD_IDS = {"8e358078a12856c2", "0e873bf42bf45bda", "bb35a9eecdbf09e2"}

PHOTOS_JSON = Path(__file__).resolve().parents[2] / "frontend/public/content/photos.json"


def test_committed_photos_withhold_the_location_of_vulnerable_species() -> None:
    photos = json.loads(PHOTOS_JSON.read_text())["photos"]
    by_id = {photo["id"]: photo for photo in photos}

    assert by_id.keys() >= WITHHELD_IDS
    for photo_id in WITHHELD_IDS:
        assert by_id[photo_id]["location"] is None


def test_the_link_preview_image_exists() -> None:
    index = PHOTOS_JSON.parents[2] / "src/index.html"
    assert "/content/preview.jpg" in index.read_text()
    assert PHOTOS_JSON.with_name("preview.jpg").is_file()


def test_every_photo_in_the_plan_exists() -> None:
    plan = PHOTOS_JSON.with_name("plan.md").read_text()
    used = re.findall(r"!\[.*\]\((.+)\)", plan)
    assert used
    assert {photo["id"] for photo in json.loads(PHOTOS_JSON.read_text())["photos"]} >= set(used)
