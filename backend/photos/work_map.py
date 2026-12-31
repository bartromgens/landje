"""Turn GPS tracks into small maps of where the work was done.

The maps hold squares of a few metres inside the parcel, each with a level from 1 to 5.
`work_map` is the map of one visit. `heatmaps` adds up all tracks, per year and per month.
"""

import math
from collections import defaultdict
from collections.abc import Iterable
from datetime import datetime
from itertools import pairwise
from typing import Any
from zoneinfo import ZoneInfo

from photos.parcel import Parcel
from photos.processing import Location
from photos.track import TrackError, read_track

CELL = 4  # metres; GPS in a phone or watch is not more precise than this
LEVELS = 5
LONGEST_STEP = 30  # seconds; a longer gap is a pause in the recording, not work
FAINTEST = 0.02  # part of the busiest square; less is only walking past
DARKEST_PERCENTILE = 0.9  # of the squares in a heatmap; the busier ones are as dark as this
LOCAL_TIME = ZoneInfo("Europe/Amsterdam")  # decides which month a late evening belongs to
METRES_PER_DEGREE = 111_320

type Stay = tuple[Location, datetime, float]
type Seconds = dict[tuple[int, int], float]


def work_map(gpx: bytes, parcel: Parcel) -> dict[str, Any]:
    """The parcel outline and the squares, in metres from the north-west corner."""
    seconds = _seconds(_stays(gpx), parcel)
    if not seconds:
        raise TrackError("no part of the track is inside the parcel")
    busiest = max(seconds.values())
    return {
        **_frame(parcel),
        # Column, row and level. The square root keeps the less busy squares visible.
        "cells": _levels(seconds, busiest),
    }


def heatmaps(tracks: list[bytes], parcel: Parcel) -> dict[str, Any]:
    """The time of all tracks added up, per year and per month, newest year first.

    The months of a year share one scale, so they can be compared. The whole year has its own.
    The outline is in `map`, which is null when there is no work at all.
    """
    stays: defaultdict[tuple[int, int], list[Stay]] = defaultdict(list)
    for track in tracks:
        for stay in _stays(track):
            moment = stay[1].astimezone(LOCAL_TIME)
            stays[moment.year, moment.month].append(stay)

    per_month: defaultdict[int, dict[int, Seconds]] = defaultdict(dict)
    for (year, month), month_stays in stays.items():
        if seconds := _seconds(month_stays, parcel):
            per_month[year][month] = seconds

    years = []
    for year, months in sorted(per_month.items(), reverse=True):
        whole_year: defaultdict[tuple[int, int], float] = defaultdict(float)
        for seconds in months.values():
            for square, value in seconds.items():
                whole_year[square] += value
        month_scale = _scale([value for seconds in months.values() for value in seconds.values()])
        years.append(
            {
                "year": year,
                "cells": _levels(whole_year, _scale(list(whole_year.values()))),
                "months": [
                    {"month": month, "cells": _levels(seconds, month_scale)}
                    for month, seconds in sorted(months.items())
                ],
            }
        )
    return {"map": _frame(parcel) if years else None, "years": years}


def _frame(parcel: Parcel) -> dict[str, Any]:
    outlines = [[_metres(parcel, *point) for point in ring] for ring in parcel.outlines]
    return {
        "width": math.ceil(max(x for ring in outlines for x, _ in ring)),
        "height": math.ceil(max(y for ring in outlines for _, y in ring)),
        "outlines": [[[round(x), round(y)] for x, y in ring] for ring in outlines],
        "cell": CELL,
    }


def _north_west(parcel: Parcel) -> tuple[float, float]:
    corners = [point for ring in parcel.outlines for point in ring]
    return min(lon for lon, _ in corners), max(lat for _, lat in corners)


def _metres(parcel: Parcel, lon: float, lat: float) -> tuple[float, float]:
    west, north = _north_west(parcel)
    metres_per_lon = METRES_PER_DEGREE * math.cos(math.radians(north))
    return (lon - west) * metres_per_lon, (north - lat) * METRES_PER_DEGREE


def _seconds(stays: Iterable[Stay], parcel: Parcel) -> Seconds:
    """The seconds spent in each square that has its middle inside the parcel."""
    west, north = _north_west(parcel)
    metres_per_lon = METRES_PER_DEGREE * math.cos(math.radians(north))
    seconds: defaultdict[tuple[int, int], float] = defaultdict(float)
    for location, _, duration in stays:
        if parcel.contains(location):
            x, y = _metres(parcel, location.lon, location.lat)
            _spread(seconds, int(x // CELL), int(y // CELL), duration)
    return {
        (column, row): value
        for (column, row), value in seconds.items()
        if parcel.contains(
            Location(
                lon=west + (column + 0.5) * CELL / metres_per_lon,
                lat=north - (row + 0.5) * CELL / METRES_PER_DEGREE,
            )
        )
    }


def _scale(values: list[float]) -> float:
    """The time of the darkest shade. Digging means hours on one spot: if the scale followed
    the busiest square, the mowed areas would fade. So the busiest squares are simply as dark
    as the top of the rest."""
    ordered = sorted(values)
    return ordered[math.ceil(DARKEST_PERCENTILE * len(ordered)) - 1]


def _levels(seconds: Seconds, scale: float) -> list[list[int]]:
    return [
        [column, row, math.ceil(LEVELS * math.sqrt(min(value / scale, 1)))]
        for (column, row), value in sorted(seconds.items())
        if value >= FAINTEST * scale
    ]


def _stays(gpx: bytes) -> list[Stay]:
    """Each point of the track, with its time and the seconds until the next one."""
    return [
        (location, since, min(max((until - since).total_seconds(), 0), LONGEST_STEP))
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
