import io
import json
import shutil
from pathlib import Path
from typing import Any

import pytest
from django.core.management import CommandError, call_command
from django.test import override_settings
from rest_framework.test import APIClient

from tests.photo_files import PARCEL, make_photo

INDEX = Path(__file__).resolve().parents[2] / "frontend/src/index.html"


@pytest.fixture
def source(tmp_path: Path) -> Path:
    folder = tmp_path / "source"
    (folder / "photos").mkdir(parents=True)
    (folder / "logboek").mkdir()
    (folder / "photos.toml").write_text("")
    (folder / "photos" / "a.jpg").write_bytes(make_photo())
    return folder


@pytest.fixture
def output(tmp_path: Path) -> Path:
    return tmp_path / "dist" / "content"


def run(source: Path, output: Path) -> list[dict[str, Any]]:
    call_command(
        "import_photos",
        photos=source / "photos",
        tracks=source / "originals",
        source=source,
        output=output,
        stdout=io.StringIO(),
        stderr=io.StringIO(),
    )
    entries: list[dict[str, Any]] = json.loads((output / "logboek.json").read_text())["entries"]
    return entries


def write(source: Path, name: str, text: str) -> None:
    (source / "logboek" / name).write_text(text)


def test_imports_entries_newest_first(source: Path, output: Path) -> None:
    write(source, "2026-05-01.md", "# Eerst\n")
    write(source, "2026-10-30-avond.md", "# Één dag\nRegel een\nregel twee.\n\n![](a.jpg)\n\nNa.")
    newest, oldest = run(source, output)
    [photo] = json.loads((output / "photos.json").read_text())["photos"]
    assert newest == {
        "slug": "2026-10-30-avond",
        "date": "2026-10-30",
        "title": "Één dag",
        "paragraphs": ["Regel een regel twee.", "Na."],
        "photos": [photo["id"]],
        "map": None,
        "minutes": None,
    }
    assert (oldest["title"], oldest["photos"]) == ("Eerst", [])
    assert [file.name for file in (output / "logboek").iterdir()] == ["2026-10-30-avond.jpg"]


def test_a_photo_without_a_date_gets_the_date_of_its_entry(source: Path, output: Path) -> None:
    (source / "photos" / "a.jpg").write_bytes(make_photo(taken=None))
    write(source, "2026-05-01.md", "# A\n\n![](a.jpg)")
    run(source, output)
    [photo] = json.loads((output / "photos.json").read_text())["photos"]
    assert photo["date"] == "2026-05-01"


def test_shows_a_track_as_squares_and_keeps_a_clean_copy(source: Path, output: Path) -> None:
    (source / "originals").mkdir()
    points = "".join(
        f'<trkpt lon="5.005" lat="52.005"><time>2026-05-01T14:30:{second}Z</time>'
        "<extensions><hr>123</hr></extensions></trkpt>"
        for second in (15, 20)
    )
    track = f"<gpx><trk><trkseg>{points}</trkseg></trk></gpx>"
    (source / "originals" / "a.gpx").write_text(track)
    write(source, "2026-05-01.md", "# A\n\n![](a.gpx)")
    with pytest.raises(CommandError, match=r"needs the outline"):
        run(source, output)

    (source / "parcel.geojson").write_text(json.dumps(PARCEL))
    (source / "originals" / "a.gpx").write_text("broken")
    with pytest.raises(CommandError, match=r"a\.gpx: cannot read"):
        run(source, output)
    (source / "originals" / "a.gpx").write_text(track)
    [entry] = run(source, output)
    assert (len(entry["map"]["cells"]), entry["photos"]) == (9, [])
    assert entry["minutes"] == 0
    public = (output / "logboek.json").read_text()
    for detail in ("14:30", "5.005", "52.005", "123", "a.gpx"):
        assert detail not in public
    copy = (source / "tracks" / "a.gpx").read_text()
    assert "14:30:15" in copy
    assert "123" not in copy

    # The next import needs only the copy.
    (source / "originals" / "a.gpx").unlink()
    assert run(source, output) == [entry]


def test_the_length_of_a_visit_runs_from_the_first_to_the_last_point(
    source: Path, output: Path
) -> None:
    (source / "parcel.geojson").write_text(json.dumps(PARCEL))
    (source / "originals").mkdir()
    # Two segments with a gap between them: the length is not the time spent moving.
    segments = "".join(
        "<trkseg>"
        + "".join(
            f'<trkpt lon="5.005" lat="52.005"><time>2026-05-01T{time}Z</time></trkpt>'
            for time in times
        )
        + "</trkseg>"
        for times in (("09:00:00", "09:10:00"), ("11:00:00", "11:30:20"))
    )
    (source / "originals" / "a.gpx").write_text(f"<gpx><trk>{segments}</trk></gpx>")
    write(source, "2026-05-01.md", "# A\n\n![](a.gpx)")
    write(source, "2026-05-02.md", "# B")
    without_track, with_track = run(source, output)
    assert with_track["minutes"] == 150
    assert without_track["minutes"] is None


def test_makes_heatmaps_of_all_tracks_even_without_an_entry(source: Path, output: Path) -> None:
    (source / "parcel.geojson").write_text(json.dumps(PARCEL))
    run(source, output)
    assert json.loads((output / "werk.json").read_text()) == {"map": None, "years": []}

    points = "".join(
        f'<trkpt lon="5.005" lat="52.005"><time>2026-05-01T14:30:{second:02}Z</time></trkpt>'
        for second in range(10, 20)
    )
    (source / "tracks").mkdir()
    (source / "tracks" / "b.gpx").write_text(f"<gpx><trk><trkseg>{points}</trkseg></trk></gpx>")
    run(source, output)
    heatmap = json.loads((output / "werk.json").read_text())
    [year] = heatmap["years"]
    assert (year["year"], [month["month"] for month in year["months"]]) == (2026, [5])
    assert "14:30" not in (output / "werk.json").read_text()

    (source / "parcel.geojson").unlink()
    with pytest.raises(CommandError, match=r"tracks need the outline"):
        run(source, output)


def test_removes_the_preview_of_a_removed_entry(source: Path, output: Path) -> None:
    write(source, "2026-05-01.md", "# Eerst\n\n![](a.jpg)")
    run(source, output)
    (source / "logboek" / "2026-05-01.md").unlink()
    assert run(source, output) == []
    assert list((output / "logboek").iterdir()) == []


@pytest.mark.parametrize(
    ("name", "text", "message"),
    [
        ("2026-05-01.md", "# A\n\n![](weg.jpg)", 'there is no photo named "weg.jpg"'),
        ("2026-05-01.md", "# A\n\n![](a.jpg)\n![](a.jpg)", "twice"),
        ("2026-05-01.md", "# A\n\n![](weg.gpx)", 'there is no track named "weg.gpx"'),
        ("2026-05-01.md", "# A\n\n![](a.gpx)\n![](b.gpx)", "one track"),
        ("2026-05-01.md", "Tekst", "no title"),
        ("2026-05-01.md", "# A\n\n## B", 'cannot read "## B"'),
        ("2026-05-01.md", "# A\n\nZie ![](a.jpg)", "cannot read"),
        ("2026-02-30.md", "# A", "name the file after the date"),
        ("mei.md", "# A", "name the file after the date"),
    ],
)
def test_stops_on_a_mistake(source: Path, output: Path, name: str, text: str, message: str) -> None:
    write(source, name, text)
    with pytest.raises(CommandError, match="Nothing was changed") as error:
        run(source, output)
    assert message in str(error.value)
    assert not output.exists()


@pytest.mark.django_db
def test_an_entry_has_its_own_link_preview(
    client_api: APIClient, source: Path, output: Path
) -> None:
    write(source, "2026-05-01.md", '# A "<b>" & \\1\n\nTekst <script>.\n\n![](a.jpg)')
    write(source, "2026-05-02.md", "# Kaal")
    run(source, output)
    shutil.copy(INDEX, output.parent)
    with override_settings(FRONTEND_DIST=output.parent):
        page = client_api.get("/logboek/2026-05-01").content.decode()
        bare = client_api.get("/logboek/2026-05-02/").content.decode()
        unknown = client_api.get("/logboek/2020-01-01")

    title = "A &quot;&lt;b&gt;&quot; &amp; \\1"
    assert f"<title>{title} · Landje Beesd</title>" in page
    assert f'property="og:title" content="1 mei 2026: {title}"' in page
    assert page.count('content="Tekst &lt;script&gt;."') == 2
    assert 'content="https://landjebeesd.nl/logboek/2026-05-01"' in page
    assert 'content="https://landjebeesd.nl/content/logboek/2026-05-01.jpg"' in page
    # Without text or photo, those of the site stay.
    assert 'property="og:title" content="2 mei 2026: Kaal"' in bare
    assert "/content/preview.jpg" in bare
    assert unknown.status_code == 404
    assert "<title>Landje Beesd</title>" in unknown.content.decode()
