"""Turn a GPS track of a visit into a small map of where the work was done.

The map holds squares of a few metres inside the parcel, each with a level from 1 to 5.
"""

import math
from collections import defaultdict
from itertools import pairwise
from typing import Any

from photos.parcel import Parcel
from photos.processing import Location
from photos.track import TrackError, read_track

CELL = 4  # metres; GPS in a phone or watch is not more precise than this
LEVELS = 5
LONGEST_STEP = 30  # seconds; a longer gap is a pause in the recording, not work
FAINTEST = 0.02  # part of the busiest square; less is only walking past
METRES_PER_DEGREE = 111_320


def work_map(gpx: bytes, parcel: Parcel) -> dict[str, Any]:
    """The parcel outline and the squares, in metres from the north-west corner."""
    corners = [point for ring in parcel.outlines for point in ring]
    west, north = min(lon for lon, _ in corners), max(lat for _, lat in corners)
    metres_per_lon = METRES_PER_DEGREE * math.cos(math.radians(north))

    def metres(lon: float, lat: float) -> tuple[float, float]:
        return (lon - west) * metres_per_lon, (north - lat) * METRES_PER_DEGREE

    seconds: defaultdict[tuple[int, int], float] = defaultdict(float)
    for location, duration in _stays(gpx):
        if parcel.contains(location):
            x, y = metres(location.lon, location.lat)
            _spread(seconds, int(x // CELL), int(y // CELL), duration)

    inside = {
        (column, row): value
        for (column, row), value in seconds.items()
        if parcel.contains(
            Location(
                lon=west + (column + 0.5) * CELL / metres_per_lon,
                lat=north - (row + 0.5) * CELL / METRES_PER_DEGREE,
            )
        )
    }
    if not inside:
        raise TrackError("no part of the track is inside the parcel")
    busiest = max(inside.values())
    outlines = [[metres(*point) for point in ring] for ring in parcel.outlines]
    return {
        "width": math.ceil(max(x for ring in outlines for x, _ in ring)),
        "height": math.ceil(max(y for ring in outlines for _, y in ring)),
        "outlines": [[[round(x), round(y)] for x, y in ring] for ring in outlines],
        "cell": CELL,
        # Column, row and level. The square root keeps the less busy squares visible.
        "cells": [
            [column, row, math.ceil(LEVELS * math.sqrt(value / busiest))]
            for (column, row), value in sorted(inside.items())
            if value >= FAINTEST * busiest
        ],
    }


def _stays(gpx: bytes) -> list[tuple[Location, float]]:
    """Each point of the track, with the seconds until the next one."""
    return [
        (location, min(max((until - since).total_seconds(), 0), LONGEST_STEP))
        for segment in read_track(gpx)
        for (location, since), (_, until) in pairwise(segment)
    ]


def _spread(
    seconds: defaultdict[tuple[int, int], float], column: int, row: int, duration: float
) -> None:
    """Counts a stay for the squares around it too, because GPS is a few metres off."""
    for x, share_x in ((-1, 0.25), (0, 0.5), (1, 0.25)):
        for y, share_y in ((-1, 0.25), (0, 0.5), (1, 0.25)):
            seconds[column + x, row + y] += duration * share_x * share_y
