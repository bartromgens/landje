import json
from typing import Any

import pytest

from photos.parcel import Parcel, ParcelError
from photos.processing import Location
from tests.photo_files import INSIDE, OUTSIDE, PARCEL, SQUARE

HOLE = [[5.004, 52.004], [5.006, 52.004], [5.006, 52.006], [5.004, 52.006], [5.004, 52.004]]
FEATURE = {"type": "Feature", "properties": {}, "geometry": PARCEL}


@pytest.mark.parametrize(
    "geojson",
    [
        PARCEL,
        FEATURE,
        {"type": "FeatureCollection", "features": [FEATURE]},
        {"type": "MultiPolygon", "coordinates": [[SQUARE]]},
    ],
)
def test_contains(geojson: dict[str, Any]) -> None:
    parcel = Parcel.from_geojson(json.dumps(geojson))
    assert parcel.contains(Location(*INSIDE))
    assert not parcel.contains(Location(*OUTSIDE))
    assert not parcel.contains(Location(4.9, 52.005))


def test_a_hole_is_outside() -> None:
    geojson = {"type": "Polygon", "coordinates": [SQUARE, HOLE]}
    parcel = Parcel.from_geojson(json.dumps(geojson))
    assert not parcel.contains(Location(*INSIDE))
    assert parcel.contains(Location(5.002, 52.002))


@pytest.mark.parametrize(
    ("text", "message"),
    [
        ("{", "not a valid GeoJSON"),
        ("[]", "not a valid GeoJSON"),
        ('{"type": "Polygon"}', "not a valid GeoJSON"),
        ('{"type": "Polygon", "coordinates": []}', "no polygon"),
        ('{"type": "FeatureCollection", "features": []}', "no polygon"),
        ('{"type": "Point", "coordinates": [5, 52]}', "must be a polygon"),
        ('{"type": "Polygon", "coordinates": [[[5, 52], [6, 52], [6, 53]]]}', "not closed"),
        (
            '{"type": "Polygon", "coordinates": '
            "[[[140000, 430000], [140100, 430000], [140100, 430100], [140000, 430000]]]}",
            "longitude and latitude",
        ),
    ],
)
def test_rejects_an_unusable_outline(text: str, message: str) -> None:
    with pytest.raises(ParcelError, match=message):
        Parcel.from_geojson(text)
