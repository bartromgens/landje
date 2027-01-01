import io
import json
from pathlib import Path
from typing import Any

import pytest
from django.core.management import CommandError, call_command
from PIL import Image

from photos.processing import WebImage, _web_images
from tests.photo_files import INSIDE, OUTSIDE, PARCEL, make_photo


@pytest.fixture
def source(tmp_path: Path) -> Path:
    folder = tmp_path / "source"
    (folder / "photos").mkdir(parents=True)
    (folder / "parcel.geojson").write_text(json.dumps(PARCEL))
    (folder / "photos.toml").write_text("")
    (folder / "home.toml").write_text("")
    return folder


@pytest.fixture
def output(tmp_path: Path) -> Path:
    return tmp_path / "content"


def add(source: Path, name: str, **options: Any) -> None:
    (source / "photos" / name).write_bytes(make_photo(**options))


def run(source: Path, output: Path, **options: Any) -> tuple[list[dict[str, Any]], str]:
    stderr = io.StringIO()
    call_command(
        "import_photos",
        photos=source / "photos",
        tracks=source / "tracks",
        source=source,
        output=output,
        stdout=io.StringIO(),
        stderr=stderr,
        **options,
    )
    return json.loads((output / "photos.json").read_text())["photos"], stderr.getvalue()


def test_publishes_a_location_inside_the_parcel(source: Path, output: Path) -> None:
    add(source, "IMG_20260512_143015.JPG", location=INSIDE)
    (source / "photos.toml").write_text(
        '["IMG_20260512_143015.JPG"]\ncaption = "Één bloem"\nalt = "Een bloem"\n'
    )
    [photo], warnings = run(source, output)
    assert photo["location"] == {"lon": 5.005, "lat": 52.005}
    assert photo["date"] == "2026-05-12"
    assert (photo["caption"], photo["alt"]) == ("Één bloem", "Een bloem")
    assert warnings == ""
    for image in photo["images"]:
        assert (output / "photos" / image["file"]).is_file()
    public = (output / "photos.json").read_text() + str(list(output.rglob("*")))
    assert "143015" not in public
    assert "14:30" not in public


def test_keeps_a_photo_without_location(source: Path, output: Path) -> None:
    add(source, "a.jpg")
    [photo], warnings = run(source, output)
    assert photo["location"] is None
    assert "a.jpg: no location" in warnings


def test_leaves_out_a_location_outside_the_parcel(source: Path, output: Path) -> None:
    add(source, "a.jpg", location=OUTSIDE)
    [photo], warnings = run(source, output)
    assert photo["location"] is None
    assert "a.jpg: taken outside the parcel" in warnings
    assert "52.5" not in (output / "photos.json").read_text()


def test_show_on_map_off_leaves_out_the_location(source: Path, output: Path) -> None:
    add(source, "a.jpg", location=INSIDE)
    (source / "photos.toml").write_text('["a.jpg"]\nshow_on_map = false\n')
    [photo], _ = run(source, output)
    assert photo["location"] is None
    assert "52.005" not in (output / "photos.json").read_text()


def test_in_album_is_on_unless_set_off(source: Path, output: Path) -> None:
    add(source, "a.jpg", color="red")
    add(source, "b.jpg", color="blue")
    add(source, "c.jpg", color="green")
    (source / "photos.toml").write_text('["a.jpg"]\nin_album = false\n["b.jpg"]\nin_album = true\n')
    photos, _ = run(source, output)
    assert sorted(photo["in_album"] for photo in photos) == [False, True, True]
    [hidden] = [photo for photo in photos if not photo["in_album"]]
    assert hidden["images"]  # still converted, for the log entries


def test_stops_without_the_settings_file(source: Path, output: Path) -> None:
    (source / "photos.toml").unlink()
    add(source, "a.jpg", location=INSIDE)
    with pytest.raises(CommandError, match=r"no photos\.toml found"):
        run(source, output)
    assert not output.exists()


def test_publishes_no_locations_without_an_outline(source: Path, output: Path) -> None:
    (source / "parcel.geojson").unlink()
    add(source, "a.jpg", location=INSIDE)
    [photo], warnings = run(source, output)
    assert photo["location"] is None
    assert "no parcel.geojson" in warnings


def test_orders_by_date_and_warns_when_it_is_missing(source: Path, output: Path) -> None:
    add(source, "a.jpg", location=INSIDE, taken="2026:06:01 08:00:00")
    add(source, "b.jpg", location=INSIDE, taken="2025:06:01 08:00:00")
    add(source, "c.jpg", location=INSIDE, taken=None)
    photos, warnings = run(source, output)
    assert [photo["date"] for photo in photos] == [None, "2025-06-01", "2026-06-01"]
    assert "c.jpg: no date taken" in warnings


def test_skips_other_files_with_a_warning(source: Path, output: Path) -> None:
    add(source, "a.jpg", location=INSIDE)
    (source / "photos" / "b.heic").write_bytes(b"")
    (source / "photos" / ".DS_Store").write_bytes(b"")
    photos, warnings = run(source, output)
    assert len(photos) == 1
    assert "b.heic: skipped" in warnings
    assert ".DS_Store" not in warnings


def test_a_second_import_removes_old_images_only(source: Path, output: Path) -> None:
    add(source, "a.jpg", color="red")
    [old], _ = run(source, output)
    (output / "photos" / "notes.txt").write_text("keep")
    (source / "photos" / "a.jpg").unlink()
    (source / "photos.toml").write_text("")  # removing the block is what removes a photo
    add(source, "b.jpg", color="blue")
    [new], _ = run(source, output)
    kept = {file.name for file in (output / "photos").iterdir()}
    assert kept == {image["file"] for image in new["images"]} | {"notes.txt"}
    assert old["id"] != new["id"]


@pytest.mark.parametrize(
    ("settings", "message"),
    [
        ('["b.jpg"]\nshow_on_map = false\n', 'no photo named "b.jpg"'),
        ('["a.jpg"]\nshow_on_mpa = false\n', 'unknown setting "show_on_mpa"'),
        ('["a.jpg"]\nshow_on_map = "false"\n', "must be true or false"),
        ('["a.jpg"]\nin_album = "false"\n', "in_album for a.jpg must be true or false"),
        ('["a.jpg"]\ncaption = 3\n', "must be text in quotes"),
        ('"a.jpg" = "Een bloem"\n', "above the settings"),
        ("[a.jpg", "photos.toml"),
    ],
)
def test_a_mistake_in_the_settings_changes_nothing(
    source: Path, output: Path, settings: str, message: str
) -> None:
    add(source, "a.jpg", location=INSIDE)
    (source / "photos.toml").write_text(settings)
    with pytest.raises(CommandError, match=message):
        run(source, output)
    assert not output.exists()


def test_refuses_a_broken_photo_outline_or_duplicate(source: Path, output: Path) -> None:
    with pytest.raises(CommandError, match="no photos found"):
        run(source, output)
    add(source, "a.jpg")
    add(source, "b.jpg")
    with pytest.raises(CommandError, match=r"b\.jpg is the same photo as a\.jpg"):
        run(source, output)
    (source / "photos" / "b.jpg").write_bytes(b"broken")
    with pytest.raises(CommandError, match=r"b\.jpg: cannot read"):
        run(source, output)
    (source / "parcel.geojson").write_text("{}")
    with pytest.raises(CommandError, match=r"parcel\.geojson: not a valid"):
        run(source, output)
    assert not output.exists()


def test_reports_when_writing_fails(source: Path, output: Path) -> None:
    add(source, "a.jpg")
    output.write_text("a file where the folder should be")
    with pytest.raises(CommandError, match="stopped partway"):
        run(source, output)


def test_selects_the_home_photos_in_order(source: Path, output: Path) -> None:
    for day, name in enumerate(["a.jpg", "b.jpg", "c.jpg"], start=1):
        add(source, name, location=INSIDE, taken=f"2026:05:0{day} 08:00:00")
    (source / "photos.toml").write_text('["c.jpg"]\ncaption = "Een poel"\n')
    (source / "home.toml").write_text('overview = "b.jpg"\nhighlights = ["c.jpg", "a.jpg"]\n')
    photos, warnings = run(source, output)
    a, b, c = (photo["id"] for photo in photos)
    home = json.loads((output / "photos.json").read_text())["home"]
    assert home == {"overview": b, "highlights": [c, a], "residents": [], "species": None}
    assert "a.jpg: on home without alt" in warnings
    assert "b.jpg: on home without alt" in warnings
    assert "c.jpg" not in warnings


def test_warns_without_a_home_selection(source: Path, output: Path) -> None:
    (source / "home.toml").unlink()
    add(source, "a.jpg")
    _, warnings = run(source, output)
    assert "no home.toml" in warnings
    home = json.loads((output / "photos.json").read_text())["home"]
    assert home == {"overview": None, "highlights": [], "residents": [], "species": None}


@pytest.mark.parametrize(
    ("home", "message"),
    [
        ('overview = "b.jpg"', 'no photo named "b.jpg"'),
        ('highlights = ["a.jpg", "b.jpg"]', 'no photo named "b.jpg"'),
        ('highlights = ["a.jpg", "a.jpg"]', "twice"),
        ('highlights = "a.jpg"', "must be a list"),
        ('overveiw = "a.jpg"', 'unknown setting "overveiw"'),
        ('residents = ["a.jpg", "b.jpg"]', 'no photo named "b.jpg"'),
        ('residents = ["a.jpg", "a.jpg"]', "a photo is in residents twice"),
        ('residents = "a.jpg"', "residents must be a list"),
        ("overview =", "home.toml"),
    ],
)
def test_a_mistake_in_the_home_selection_changes_nothing(
    source: Path, output: Path, home: str, message: str
) -> None:
    add(source, "a.jpg")
    (source / "home.toml").write_text(home)
    with pytest.raises(CommandError, match=message):
        run(source, output)
    assert not output.exists()


def test_selects_the_photos_of_the_residents_in_order(source: Path, output: Path) -> None:
    for day, name in enumerate(["a.jpg", "b.jpg"], start=1):
        add(source, name, location=INSIDE, taken=f"2026:05:0{day} 08:00:00")
    (source / "photos.toml").write_text('["b.jpg"]\nin_album = false\n')
    (source / "home.toml").write_text('residents = ["b.jpg", "a.jpg"]\n')
    photos, warnings = run(source, output)
    ids = {photo["in_album"]: photo["id"] for photo in photos}
    home = json.loads((output / "photos.json").read_text())["home"]
    assert home["residents"] == [ids[False], ids[True]]
    assert "b.jpg: on home without alt" in warnings


def test_counts_the_species_of_the_residents(source: Path, output: Path) -> None:
    add(source, "a.jpg")
    output.mkdir()
    residents = output / "bewoners.md"
    residents.write_text(
        "# Wie woont hier\n\n## Vlinders\n\n### Een\n\n### Twee\n\n## Vogels\n\n### Drie\n"
    )
    run(source, output)
    assert json.loads((output / "photos.json").read_text())["home"]["species"] == 3

    residents.unlink()
    run(source, output)
    assert json.loads((output / "photos.json").read_text())["home"]["species"] is None


def test_makes_a_preview_image_of_the_overview(source: Path, output: Path) -> None:
    add(source, "a.jpg", location=INSIDE)
    (source / "home.toml").write_text('overview = "a.jpg"\n')
    run(source, output)
    with Image.open(output / "preview.jpg") as preview:
        assert (preview.format, preview.size) == ("JPEG", (1200, 630))
        assert not preview.getexif()
    (source / "home.toml").write_text("")
    run(source, output)
    assert not (output / "preview.jpg").exists()


def test_converts_only_new_photos_unless_asked(
    source: Path, output: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    converted: list[int] = []

    def count(image: Image.Image) -> list[WebImage]:
        converted.append(image.width)
        return _web_images(image)

    monkeypatch.setattr("photos.processing._web_images", count)
    add(source, "a.jpg", size=(600, 300), location=INSIDE)
    first, _ = run(source, output)
    add(source, "b.jpg", size=(700, 300), location=INSIDE)
    both, _ = run(source, output)
    assert converted == [600, 700]
    assert first[0] in both

    # A missing image is made again.
    (output / "photos" / f"{first[0]['id']}-480.webp").unlink()
    run(source, output)
    assert converted == [600, 700, 600]

    assert run(source, output, all=True)[0] == both
    assert converted == [600, 700, 600, 600, 700]


def test_settings_still_apply_to_a_converted_photo(source: Path, output: Path) -> None:
    add(source, "a.jpg", location=INSIDE)
    [before], _ = run(source, output)
    assert before["location"] is not None
    (source / "photos.toml").write_text('["a.jpg"]\nshow_on_map = false\ncaption = "Nieuw"\n')
    [after], _ = run(source, output)
    assert (after["location"], after["caption"]) == (None, "Nieuw")
    assert after["images"] == before["images"]
    assert "52.005" not in (output / "photos.json").read_text()


def test_writes_the_average_colour_of_each_photo(source: Path, output: Path) -> None:
    # A sixteenth is white, the rest black.
    add(source, "a.jpg", color="black", corner="white")
    [photo], _ = run(source, output)
    red, green, blue = bytes.fromhex(photo["color"].removeprefix("#"))
    assert red == green == blue
    assert 14 <= red <= 18

    # A second import reads the web images instead of the original, with the same colour.
    [again], _ = run(source, output)
    assert again["color"] == photo["color"]
