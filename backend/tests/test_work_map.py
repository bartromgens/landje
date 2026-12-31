import json
from xml.etree import ElementTree

import pytest

from photos.parcel import Parcel
from photos.track import TrackError, clean_track
from photos.work_map import METRES_PER_DEGREE, heatmaps, work_map

# 40 by 40 metres on the equator, where a degree is equally long both ways.
SIDE = 40 / METRES_PER_DEGREE
RING = [[0.0, 0.0], [SIDE, 0.0], [SIDE, SIDE], [0.0, SIDE], [0.0, 0.0]]
PARCEL = Parcel.from_geojson(json.dumps({"type": "Polygon", "coordinates": [RING]}))


def gpx(*points: tuple[float, float, str]) -> bytes:
    """Points as metres east and south of the north-west corner, and a time."""
    track = "".join(
        f'<trkpt lon="{x / METRES_PER_DEGREE}" lat="{SIDE - y / METRES_PER_DEGREE}">'
        f"<time>2026-05-01T{time}Z</time></trkpt>"
        for x, y, time in points
    )
    return (
        f'<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>{track}</trkseg></trk></gpx>'
    ).encode()


def levels(track: bytes) -> dict[tuple[int, int], int]:
    return {(column, row): level for column, row, level in work_map(track, PARCEL)["cells"]}


def test_squares_are_darker_where_the_work_took_longer() -> None:
    result = work_map(gpx((10, 10, "10:00:00"), (30, 30, "10:00:20"), (30, 30, "10:00:25")), PARCEL)
    assert (result["width"], result["height"], result["cell"]) == (40, 40, 4)
    assert result["outlines"] == [[[0, 40], [40, 40], [40, 0], [0, 0], [0, 40]]]
    cells = {(column, row): level for column, row, level in result["cells"]}
    assert cells[2, 2] == 5
    assert 1 <= cells[7, 7] < 5
    assert cells[1, 2] < cells[2, 2]
    assert (5, 5) not in cells


def test_leaves_out_everything_outside_the_parcel() -> None:
    track = gpx(
        (1, 1, "10:00:00"),
        (-1, 1, "10:00:05"),
        (80, 20, "10:00:10"),
        (1, 1, "10:00:30"),
    )
    # The stay at the edge also counts for its neighbours, but not across the edge.
    assert set(levels(track)) == {(0, 0), (0, 1), (1, 0), (1, 1)}


def test_a_pause_in_the_recording_does_not_count_as_work() -> None:
    track = gpx(
        (10, 10, "10:00:00"),  # an hour until the next point, counted as 30 seconds
        (30, 30, "11:00:00"),
        (30, 30, "11:00:30"),
    )
    assert levels(track)[2, 2] == levels(track)[7, 7] == 5


@pytest.mark.parametrize(
    ("track", "message"),
    [
        (b"broken", "cannot read the track"),
        (gpx((1, 1, "later"), (2, 2, "later")), "cannot read the track"),
        (gpx((80, 80, "10:00:00"), (80, 80, "10:00:05")), "no part of the track"),
        (gpx(), "no part of the track"),
    ],
)
def test_refuses_a_track_it_cannot_use(track: bytes, message: str) -> None:
    with pytest.raises(TrackError, match=message):
        work_map(track, PARCEL)


def test_the_clean_copy_holds_only_positions_inside_and_times() -> None:
    track = gpx(
        (-50, 5, "09:59:50"),
        (5, 5, "10:00:00"),
        (6, 5, "10:00:05"),
        (90, 5, "10:00:10"),
        (7, 5, "10:00:20"),
    )
    track = track.replace(b"<trk>", b"<metadata><name>Thuis</name></metadata><trk>").replace(
        b"</time>", b"</time><ele>3</ele><extensions><hr>123</hr></extensions>"
    )
    copy = clean_track(track, PARCEL)
    root = ElementTree.fromstring(copy)
    assert {element.tag.split("}")[1] for element in root.iter()} == {
        "gpx",
        "trk",
        "trkseg",
        "trkpt",
        "time",
    }
    times = [
        [time.text for time in part.iterfind("{*}trkpt/{*}time")]
        for part in root.iterfind("{*}trk/{*}trkseg")
    ]
    assert times == [["2026-05-01T10:00:00Z", "2026-05-01T10:00:05Z"], ["2026-05-01T10:00:20Z"]]
    assert b"Thuis" not in copy
    # Cleaning a clean copy changes nothing, so a next import does not either.
    assert clean_track(copy, PARCEL) == copy


def test_makes_no_copy_of_a_track_outside_the_parcel() -> None:
    with pytest.raises(TrackError, match="no part of the track"):
        clean_track(gpx((80, 80, "10:00:00"), (80, 80, "10:00:05")), PARCEL)


def visit(month: str, *spots: tuple[float, float, int], day: str = "01", hour: int = 10) -> bytes:
    """A track in 2026 that stays some seconds on each spot, with a point every second."""
    points = []
    elapsed = 0
    for x, y, seconds in spots:
        for _ in range(seconds):
            elapsed += 1
            clock = f"{hour + elapsed // 3600}:{elapsed // 60 % 60:02}:{elapsed % 60:02}"
            points.append((x, y, clock))
    return gpx(*points).replace(b"2026-05-01", f"2026-{month}-{day}".encode())


def level_map(cells: list[list[int]]) -> dict[tuple[int, int], int]:
    return {(column, row): level for column, row, level in cells}


def test_heatmaps_add_up_all_tracks_of_a_period() -> None:
    result = heatmaps([visit("05", (10, 10, 20)), visit("05", (10, 10, 20), (30, 30, 10))], PARCEL)
    [year] = result["years"]
    assert year["year"] == 2026
    [month] = year["months"]
    assert month["month"] == 5
    cells = level_map(month["cells"])
    assert cells[2, 2] == 5
    assert 1 <= cells[7, 7] < 5
    assert result["map"]["cell"] == 4
    # The same visit twice is twice the time, so the one with a single visit is lighter.
    single = level_map(
        heatmaps([visit("05", (10, 10, 20), (30, 30, 10))], PARCEL)["years"][0]["cells"]
    )
    assert single[7, 7] > cells[7, 7]


def test_months_share_one_scale_and_the_year_has_its_own() -> None:
    [year] = heatmaps([visit("05", (10, 10, 20)), visit("06", (10, 10, 5))], PARCEL)["years"]
    may, june = year["months"]
    assert (may["month"], june["month"]) == (5, 6)
    assert level_map(may["cells"])[2, 2] == 5
    assert level_map(june["cells"])[2, 2] < 5  # a quarter of the time of May, not the darkest
    assert level_map(year["cells"])[2, 2] == 5


def test_one_very_busy_spot_does_not_fade_the_rest() -> None:
    spots = [(4 + 8 * column, 4 + 8 * row, 10) for column in range(4) for row in range(4)]
    mowing = visit("05", *spots)
    digging = visit("05", (36, 36, 3600), day="02")  # an hour on one spot
    [alone] = heatmaps([mowing], PARCEL)["years"]
    [both] = heatmaps([mowing, digging], PARCEL)["years"]
    before, after = level_map(alone["cells"]), level_map(both["cells"])
    assert after[1, 1] == before[1, 1] == 5
    assert after[9, 9] == 5  # the digging gets the darkest shade, no more


def test_a_late_evening_belongs_to_the_local_month() -> None:
    track = visit("05", (10, 10, 10), day="31", hour=22)
    [year] = heatmaps([track], PARCEL)["years"]
    assert [month["month"] for month in year["months"]] == [6]


def test_years_come_newest_first_and_only_with_work() -> None:
    old = visit("05", (10, 10, 10)).replace(b"2026-", b"2024-")
    outside = visit("08", (80, 80, 10))
    result = heatmaps([old, visit("07", (10, 10, 10)), outside], PARCEL)
    assert [(year["year"], [m["month"] for m in year["months"]]) for year in result["years"]] == [
        (2026, [7]),
        (2024, [5]),
    ]
    assert heatmaps([], PARCEL) == {"map": None, "years": []}
