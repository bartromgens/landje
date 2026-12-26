import json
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
