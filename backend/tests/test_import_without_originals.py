"""The import with originals missing: nobody has all of them, and agents have none."""

import io
import json
import shutil
import tomllib
from pathlib import Path
from typing import Any

import pytest
from django.core.management import CommandError, call_command

from tests.photo_files import INSIDE, PARCEL, make_photo


@pytest.fixture
def source(tmp_path: Path) -> Path:
    folder = tmp_path / "source"
    (folder / "photos").mkdir(parents=True)
    (folder / "logboek").mkdir()
    (folder / "parcel.geojson").write_text(json.dumps(PARCEL))
    (folder / "photos.toml").write_text("")
    (folder / "home.toml").write_text("")
    return folder


@pytest.fixture
def output(tmp_path: Path) -> Path:
    return tmp_path / "content"


def add(source: Path, name: str, **options: Any) -> None:
    (source / "photos" / name).write_bytes(make_photo(**options))


def run(source: Path, output: Path, **options: Any) -> tuple[str, str]:
    stdout, stderr = io.StringIO(), io.StringIO()
    call_command(
        "import_photos",
        photos=source / "photos",
        tracks=source / "originals",
        source=source,
        output=output,
        stdout=stdout,
        stderr=stderr,
        **options,
    )
    return stdout.getvalue(), stderr.getvalue()


def data(output: Path, name: str = "photos.json") -> Any:
    return json.loads((output / name).read_text())


def blocks(source: Path) -> dict[str, Any]:
    return tomllib.loads((source / "photos.toml").read_text())


def files(*folders: Path) -> dict[Path, bytes]:
    return {
        file: file.read_bytes()
        for folder in folders
        for file in folder.rglob("*")
        if file.is_file()
    }


def remove_originals(source: Path) -> None:
    shutil.rmtree(source / "photos")
    (source / "photos").mkdir()


def remove_block(source: Path, name: str) -> None:
    head, *rest = (source / "photos.toml").read_text().split(f'["{name}"]\n')
    after = rest[0].partition("\n[")[2]
    (source / "photos.toml").write_text(head + (f"[{after}" if after else ""))


@pytest.fixture
def site(source: Path, output: Path) -> dict[str, str]:
    """A site with two photos and no originals left. Returns the ID of each photo."""
    add(source, "a.jpg", color="red", location=INSIDE, taken="2026:05:01 10:00:00")
    add(source, "b.jpg", color="blue", location=INSIDE, taken="2026:05:01 09:00:00")
    run(source, output)
    remove_originals(source)
    return {name: values["id"] for name, values in blocks(source).items()}


def test_writes_the_id_of_a_new_photo_and_keeps_comments_and_order(
    source: Path, output: Path
) -> None:
    add(source, "b.jpg", color="blue")
    add(source, 'een "poel".png', color="red")
    (source / "photos.toml").write_text(
        '# Settings\n\n["b.jpg"] # the first\n# Soort? riet\ncaption = "Riet"\n'
    )
    run(source, output)
    ids = {name: values["id"] for name, values in blocks(source).items()}
    assert sorted(ids.values()) == sorted(photo["id"] for photo in data(output)["photos"])
    assert (source / "photos.toml").read_text() == (
        f'# Settings\n\n["b.jpg"] # the first\nid = "{ids["b.jpg"]}"\n# Soort? riet\n'
        f'caption = "Riet"\n\n["een \\"poel\\".png"]\nid = "{ids['een "poel".png']}"\n'
    )


def test_without_originals_nothing_changes(
    source: Path, output: Path, site: dict[str, str]
) -> None:
    before = files(source, output)
    _, warnings = run(source, output)
    assert files(source, output) == before
    assert warnings == ""


def test_changes_texts_settings_and_order_without_originals(
    source: Path, output: Path, site: dict[str, str]
) -> None:
    old = {photo["id"]: photo for photo in data(output)["photos"]}
    (source / "photos.toml").write_text(
        f'["a.jpg"]\nid = "{site["a.jpg"]}"\ncaption = "Rood"\nalt = "Rood vlak"\n'
        f'in_album = false\n["b.jpg"]\nid = "{site["b.jpg"]}"\nshow_on_map = false\n'
    )
    (source / "home.toml").write_text('overview = "a.jpg"\nhighlights = ["b.jpg", "a.jpg"]\n')
    (source / "previews.toml").write_text(
        '["/plan"]\ntitle = "Plan"\ntext = "Tekst"\nphoto = "b.jpg"\n'
    )
    (source / "logboek" / "2026-06-01.md").write_text("# Nieuw\n\n![](b.jpg)\n\n![](a.jpg)\n")
    run(source, output)

    photos = data(output)["photos"]
    assert [photo["id"] for photo in photos] == list(old)
    new = {photo["id"]: photo for photo in photos}
    red, blue = new[site["a.jpg"]], new[site["b.jpg"]]
    assert (red["caption"], red["alt"], red["in_album"]) == ("Rood", "Rood vlak", False)
    assert blue["location"] is None
    for photo_id, photo in new.items():
        for key in ("date", "color", "images"):
            assert photo[key] == old[photo_id][key]
    assert red["location"] == old[site["a.jpg"]]["location"]
    assert data(output)["home"]["highlights"] == [site["b.jpg"], site["a.jpg"]]
    [entry] = data(output, "logboek.json")["entries"]
    assert entry["photos"] == [site["b.jpg"], site["a.jpg"]]
    for name in ("preview.jpg", "previews/plan.jpg", "logboek/2026-06-01.jpg"):
        assert (output / name).is_file()

    again = files(source, output)
    run(source, output)
    assert files(source, output) == again

    # The removed location cannot come back without the original.
    (source / "photos.toml").write_text(
        (source / "photos.toml").read_text().replace("show_on_map = false", "show_on_map = true")
    )
    run(source, output)
    assert {photo["id"]: photo["location"] for photo in data(output)["photos"]}[
        site["b.jpg"]
    ] is None


def test_drops_a_stored_location_outside_a_changed_outline(
    source: Path, output: Path, site: dict[str, str]
) -> None:
    square = [[6.0, 53.0], [6.1, 53.0], [6.1, 53.1], [6.0, 53.1], [6.0, 53.0]]
    (source / "parcel.geojson").write_text(json.dumps({"type": "Polygon", "coordinates": [square]}))
    _, warnings = run(source, output)
    assert [photo["location"] for photo in data(output)["photos"]] == [None, None]
    assert "a.jpg: taken outside the parcel" in warnings


def test_adds_only_the_new_originals(source: Path, output: Path, site: dict[str, str]) -> None:
    before = files(output / "photos")
    old = data(output)["photos"]
    add(source, "c.jpg", color="green", taken="2026:05:01 08:00:00")
    add(source, "d.jpg", color="white", taken="2025:01:01 08:00:00")
    stdout, _ = run(source, output)
    assert "Imported 4 photos (2 converted)" in stdout
    photos = data(output)["photos"]
    ids = {name: values["id"] for name, values in blocks(source).items()}
    # By date; on one day, the photos that were there keep their place before new ones.
    assert [photo["id"] for photo in photos] == [
        ids["d.jpg"],
        site["b.jpg"],
        site["a.jpg"],
        ids["c.jpg"],
    ]
    assert [photo for photo in photos if photo["id"] in site.values()] == old
    assert before.items() <= files(output / "photos").items()

    remove_originals(source)
    again = files(source, output)
    run(source, output)
    assert files(source, output) == again


def test_a_new_entry_takes_new_and_existing_photos_and_a_clean_track(
    source: Path, output: Path, site: dict[str, str]
) -> None:
    add(source, "strava.jpg", color="green", taken=None)
    points = "".join(
        f'<trkpt lon="5.005" lat="52.005"><time>2026-06-01T09:00:{second}Z</time></trkpt>'
        for second in (10, 20)
    )
    (source / "tracks").mkdir()
    (source / "tracks" / "t.gpx").write_text(f"<gpx><trk><trkseg>{points}</trkseg></trk></gpx>")
    (source / "logboek" / "2026-06-01.md").write_text(
        "# Nieuw\n\n![](t.gpx)\n\n![](strava.jpg)\n\n![](a.jpg)\n"
    )
    run(source, output)
    [entry] = data(output, "logboek.json")["entries"]
    new = blocks(source)["strava.jpg"]["id"]
    assert entry["photos"] == [new, site["a.jpg"]]
    assert entry["map"]["cells"]

    remove_originals(source)
    again = files(source, output)
    run(source, output)
    assert files(source, output) == again
    assert {photo["id"]: photo["date"] for photo in data(output)["photos"]}[new] == "2026-06-01"


def test_removes_a_photo_only_when_its_block_is_removed(
    source: Path, output: Path, site: dict[str, str]
) -> None:
    stdout, _ = run(source, output)
    assert "Removed photo" not in stdout
    remove_block(source, "a.jpg")
    stdout, _ = run(source, output)
    assert f"Removed photo {site['a.jpg']}." in stdout
    assert [photo["id"] for photo in data(output)["photos"]] == [site["b.jpg"]]
    assert not list((output / "photos").glob(f"{site['a.jpg']}-*"))


@pytest.mark.parametrize(
    ("path", "text", "message"),
    [
        ("home.toml", 'overview = "a.jpg"', 'no photo named "a.jpg"'),
        ("home.toml", 'highlights = ["a.jpg"]', 'no photo named "a.jpg"'),
        ("logboek/2026-06-01.md", "# A\n\n![](a.jpg)", 'no photo named "a.jpg"'),
        (
            "previews.toml",
            '["/plan"]\ntitle = "A"\ntext = "B"\nphoto = "a.jpg"',
            'no photo named "a.jpg"',
        ),
        ("../content/plan.md", "![Rood]({id})", "plan.md: photo {id} is used here"),
        ("../content/bewoners.md", "![Rood]({id})", "bewoners.md: photo {id} is used here"),
    ],
)
def test_keeps_a_removed_photo_that_is_still_used(
    source: Path, output: Path, site: dict[str, str], path: str, text: str, message: str
) -> None:
    (source / path).write_text(text.format(id=site["a.jpg"]))
    remove_block(source, "a.jpg")
    before = files(source, output)
    with pytest.raises(CommandError, match=message.format(id=site["a.jpg"])):
        run(source, output)
    assert files(source, output) == before


def test_finds_the_id_of_a_block_by_its_texts(source: Path, output: Path) -> None:
    add(source, "a.jpg")
    (source / "photos.toml").write_text('["a.jpg"]\ncaption = "Poel"\nalt = "Een poel"\n')
    run(source, output)
    written = (source / "photos.toml").read_text()
    remove_originals(source)
    (source / "photos.toml").write_text('["a.jpg"]\ncaption = "Poel"\nalt = "Een poel"\n')
    run(source, output)
    assert (source / "photos.toml").read_text() == written


def test_all_needs_the_originals_and_names_the_missing_ones(
    source: Path, output: Path, site: dict[str, str]
) -> None:
    add(source, "c.jpg", color="green")
    before = files(source, output)
    with pytest.raises(CommandError, match=r"--all needs every original.*: a\.jpg, b\.jpg"):
        run(source, output, all=True)
    assert files(source, output) == before


@pytest.mark.parametrize(
    ("block", "message"),
    [
        ('["c.jpg"]\ncaption = "Nieuw"', 'no photo named "c.jpg".*has no id'),
        ('["c.jpg"]', 'no photo named "c.jpg".*has no id'),
        ('["c.jpg"]\nid = "0000000000000000"', "id is not on the site"),
        ('["c.jpg"]\nid = "../x"', "not a photo ID"),
        ('["c.jpg"]\nid = "{id}"', "same id"),
    ],
)
def test_a_block_that_cannot_be_matched_changes_nothing(
    source: Path, output: Path, site: dict[str, str], block: str, message: str
) -> None:
    with (source / "photos.toml").open("a") as toml:
        toml.write(block.format(id=site["a.jpg"]) + "\n")
    before = files(source, output)
    with pytest.raises(CommandError, match=message):
        run(source, output)
    assert files(source, output) == before


def test_refuses_an_original_that_does_not_fit_its_block(
    source: Path, output: Path, site: dict[str, str]
) -> None:
    add(source, "a.jpg", color="yellow")
    with pytest.raises(CommandError, match=r"a\.jpg is not the file that is on the site"):
        run(source, output)
    (source / "photos" / "a.jpg").unlink()

    # The same original as b.jpg, under another name.
    add(source, "c.jpg", color="blue", location=INSIDE, taken="2026:05:01 09:00:00")
    with pytest.raises(CommandError, match=r"c\.jpg is the same photo as b\.jpg"):
        run(source, output)

    remove_block(source, "b.jpg")
    with pytest.raises(CommandError, match=r"c\.jpg: its block was removed"):
        run(source, output)


def test_names_a_photo_with_missing_web_images(
    source: Path, output: Path, site: dict[str, str]
) -> None:
    next((output / "photos").glob(f"{site['a.jpg']}-*")).unlink()
    with pytest.raises(CommandError, match=r"a\.jpg: its web images are missing"):
        run(source, output)
