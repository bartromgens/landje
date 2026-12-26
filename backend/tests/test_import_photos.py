import io
import json
from pathlib import Path
from typing import Any

import pytest
from django.core.management import CommandError, call_command

from tests.photo_files import INSIDE, OUTSIDE, PARCEL, make_photo


@pytest.fixture
def source(tmp_path: Path) -> Path:
    folder = tmp_path / "content-in"
    (folder / "photos").mkdir(parents=True)
    (folder / "parcel.geojson").write_text(json.dumps(PARCEL))
    return folder


@pytest.fixture
def output(tmp_path: Path) -> Path:
    return tmp_path / "content"


def add(source: Path, name: str, **options: Any) -> None:
    (source / "photos" / name).write_bytes(make_photo(**options))


def run(source: Path, output: Path) -> tuple[list[dict[str, Any]], str]:
    stderr = io.StringIO()
    call_command("import_photos", source=source, output=output, stdout=io.StringIO(), stderr=stderr)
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
