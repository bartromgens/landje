import io
import json
import math
import re
import shutil
import tomllib
from pathlib import Path

from django.core.management import call_command
from PIL import Image

from photos.logbook import read_logbook
from photos.parcel import Parcel
from photos.processing import WIDTHS, WebImage, average_colour
from photos.relief import PROFILE_FROM, PROFILE_TO
from photos.track import clean_track, visit_minutes
from photos.work_map import heatmaps, work_map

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


def test_every_photo_has_the_size_that_its_file_has() -> None:
    for photo in json.loads(PHOTOS_JSON.read_text())["photos"]:
        for image in photo["images"]:
            with Image.open(PHOTOS_JSON.with_name("photos") / image["file"]) as file:
                assert file.size == (image["width"], image["height"])


def test_every_photo_has_a_block_and_every_block_a_photo() -> None:
    blocks = tomllib.loads((PHOTOS_JSON.parents[3] / "content/photos.toml").read_text())
    photos = json.loads(PHOTOS_JSON.read_text())["photos"]
    assert sorted(block.get("id", "") for block in blocks.values()) == sorted(
        photo["id"] for photo in photos
    )


def test_running_the_import_would_change_nothing(tmp_path: Path) -> None:
    committed = [PHOTOS_JSON.parents[3] / "content", PHOTOS_JSON.parent]
    copies = [tmp_path / "content", tmp_path / "public"]
    for folder, copy in zip(committed, copies, strict=True):
        shutil.copytree(folder, copy)

    call_command(
        "import_photos",
        # As on a clean clone: no originals.
        photos=tmp_path / "no-photos",
        tracks=tmp_path / "no-tracks",
        source=copies[0],
        output=copies[1],
        stdout=io.StringIO(),
        stderr=io.StringIO(),
    )

    # Run import_photos when this fails: a data file does not match its source.
    for folder, copy in zip(committed, copies, strict=True):
        names = {file.relative_to(folder) for file in folder.rglob("*") if file.is_file()}
        assert names == {file.relative_to(copy) for file in copy.rglob("*") if file.is_file()}
        changed = [
            str(name)
            for name in sorted(names)
            if (folder / name).read_bytes() != (copy / name).read_bytes()
        ]
        assert changed == []


def test_every_photo_has_its_average_colour() -> None:
    for photo in json.loads(PHOTOS_JSON.read_text())["photos"]:
        small = photo["images"][0]
        data = PHOTOS_JSON.with_name("photos").joinpath(small["file"]).read_bytes()
        image = WebImage(small["width"], small["height"], data)
        assert photo["color"] == average_colour(image)


def test_the_link_preview_image_exists() -> None:
    index = PHOTOS_JSON.parents[2] / "src/index.html"
    assert "/content/preview.jpg" in index.read_text()
    assert PHOTOS_JSON.with_name("preview.jpg").is_file()


def test_every_photo_in_the_plan_exists() -> None:
    plan = PHOTOS_JSON.with_name("plan.md").read_text()
    used = re.findall(r"!\[.*\]\((.+)\)", plan)
    assert used
    assert {photo["id"] for photo in json.loads(PHOTOS_JSON.read_text())["photos"]} >= set(used)


def test_every_photo_of_the_residents_exists() -> None:
    residents = PHOTOS_JSON.with_name("bewoners.md")
    if not residents.is_file():  # The page works without it.
        return
    used = re.findall(r"!\[.*\]\((.+)\)", residents.read_text())
    assert {photo["id"] for photo in json.loads(PHOTOS_JSON.read_text())["photos"]} >= set(used)


def test_the_committed_species_count_matches_the_residents() -> None:
    residents = PHOTOS_JSON.with_name("bewoners.md")
    count = (
        len(re.findall(r"^### ", residents.read_text(), re.MULTILINE))
        if residents.is_file()
        else None
    )
    # Run import_photos when this fails.
    assert json.loads(PHOTOS_JSON.read_text())["home"]["species"] == count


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
    for squares in [entry["map"] for entry in entries if entry["map"]]:
        assert squares.keys() == {"width", "height", "outlines", "cell", "cells"}
        # Sorted by place, so the order says nothing about the route.
        assert squares["cells"] == sorted(squares["cells"])
        assert all(1 <= level <= 5 for _, _, level in squares["cells"])


def test_the_committed_tracks_are_clean_and_match_their_maps() -> None:
    content = PHOTOS_JSON.parents[3] / "content"
    parcel = Parcel.from_geojson((content / "parcel.geojson").read_text())
    for file in (content / "tracks").iterdir():
        # Nothing outside the parcel, and nothing but positions and times.
        assert clean_track(file.read_bytes(), parcel) == file.read_bytes()
    entries = json.loads(PHOTOS_JSON.with_name("logboek.json").read_text())["entries"]
    maps = {entry["slug"]: entry["map"] for entry in entries}
    lengths = {entry["slug"]: entry["minutes"] for entry in entries}
    for entry in read_logbook(content / "logboek"):
        track = entry.track and (content / "tracks" / entry.track).read_bytes()
        assert maps[entry.slug] == (work_map(track, parcel) if track else None)
        assert lengths[entry.slug] == (visit_minutes(track) if track else None)


def test_the_committed_heatmaps_match_all_tracks() -> None:
    content = PHOTOS_JSON.parents[3] / "content"
    parcel = Parcel.from_geojson((content / "parcel.geojson").read_text())
    tracks = [file.read_bytes() for file in sorted((content / "tracks").glob("*.gpx"))]
    committed = json.loads(PHOTOS_JSON.with_name("werk.json").read_text())
    assert committed == json.loads(json.dumps(heatmaps(tracks, parcel)))


def test_the_committed_profile_runs_from_a_to_b() -> None:
    profile = json.loads(PHOTOS_JSON.with_name("boven").joinpath("profiel.json").read_text())
    assert profile["from"] == list(PROFILE_FROM)
    assert profile["to"] == list(PROFILE_TO)
    length = math.dist(PROFILE_FROM, PROFILE_TO)
    assert len(profile["heights"]) == int(length / profile["step"]) + 1
