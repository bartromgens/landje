"""The outline of the land, which decides which photo locations may be published."""

import json
from itertools import pairwise
from typing import Any

from photos.processing import Location

type Ring = list[tuple[float, float]]


class ParcelError(Exception):
    pass


class Parcel:
    def __init__(self, polygons: list[list[Ring]]) -> None:
        self._polygons = polygons

    @classmethod
    def from_geojson(cls, text: str) -> Parcel:
        try:
            polygons = [
                [_ring(ring) for ring in polygon] for polygon in _polygons(json.loads(text))
            ]
        except (AttributeError, IndexError, KeyError, TypeError, ValueError) as error:
            raise ParcelError(f"not a valid GeoJSON outline: {error}") from error
        if not polygons or not all(polygons):
            raise ParcelError("the outline contains no polygon")
        return cls(polygons)

    @property
    def outlines(self) -> list[Ring]:
        return [outer for outer, *_ in self._polygons]

    def contains(self, location: Location) -> bool:
        return any(
            _in_ring(location, outer) and not any(_in_ring(location, hole) for hole in holes)
            for outer, *holes in self._polygons
        )


def _polygons(geojson: dict[str, Any]) -> list[Any]:
    match geojson["type"]:
        case "FeatureCollection":
            return [p for feature in geojson["features"] for p in _polygons(feature)]
        case "Feature":
            return _polygons(geojson["geometry"])
        case "Polygon":
            return [geojson["coordinates"]]
        case "MultiPolygon":
            return list(geojson["coordinates"])
        case other:
            raise ParcelError(f"the outline must be a polygon, not {other}")


def _ring(coordinates: list[list[float]]) -> Ring:
    ring = [(float(point[0]), float(point[1])) for point in coordinates]
    if len(ring) < 4 or ring[0] != ring[-1]:
        raise ParcelError("the outline is not closed")
    if not all(abs(lon) <= 180 and abs(lat) <= 90 for lon, lat in ring):
        # Dutch maps often export RD coordinates (metres), which would match no photo.
        raise ParcelError("the outline must be in longitude and latitude (WGS 84)")
    return ring


def _in_ring(location: Location, ring: Ring) -> bool:
    """Ray casting: a point is inside when a line to the east crosses the ring an odd number
    of times. Treating degrees as flat is fine for a few hectares."""
    inside = False
    for (lon1, lat1), (lon2, lat2) in pairwise(ring):
        if (lat1 > location.lat) != (lat2 > location.lat):
            crossing = lon1 + (location.lat - lat1) * (lon2 - lon1) / (lat2 - lat1)
            if location.lon < crossing:
                inside = not inside
    return inside
