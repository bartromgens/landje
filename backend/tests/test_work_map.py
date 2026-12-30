import json

import pytest

from photos.parcel import Parcel
from photos.work_map import METRES_PER_DEGREE, TrackError, work_map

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
