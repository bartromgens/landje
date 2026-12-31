"""Read a GPS track (GPX), and make the clean copy that is committed.

The copy holds only positions inside the parcel and their times. Everything else in the file
is left out: the way there, and what a watch adds, such as heart rate.
"""

from datetime import UTC, datetime
from itertools import groupby
from xml.etree import ElementTree

from photos.parcel import Parcel
from photos.processing import Location

NAMESPACE = "http://www.topografix.com/GPX/1/1"

type Segment = list[tuple[Location, datetime]]


class TrackError(Exception):
    pass


def read_track(gpx: bytes) -> list[Segment]:
    try:
        return [
            [
                (
                    Location(lon=float(point.attrib["lon"]), lat=float(point.attrib["lat"])),
                    datetime.fromisoformat(point.findtext("{*}time", "")).astimezone(UTC),
                )
                for point in segment.iterfind("{*}trkpt")
            ]
            for segment in ElementTree.fromstring(gpx).iterfind("{*}trk/{*}trkseg")
        ]
    except (ElementTree.ParseError, KeyError, ValueError) as error:
        raise TrackError(f"cannot read the track: {error}") from error


def visit_minutes(gpx: bytes) -> int:
    """The time between the first and the last point of a track, in whole minutes."""
    moments = [moment for segment in read_track(gpx) for _, moment in segment]
    if not moments:
        raise TrackError("the track has no points")
    return round((max(moments) - min(moments)).total_seconds() / 60)


def clean_track(gpx: bytes, parcel: Parcel) -> bytes:
    """A new file, so nothing unexpected in the original can come along."""
    root = ElementTree.Element("gpx", xmlns=NAMESPACE, version="1.1", creator="landje")
    track = ElementTree.SubElement(root, "trk")
    for segment in read_track(gpx):
        # Leaving the parcel ends a segment, so no line connects the two sides of a gap.
        for inside, points in groupby(segment, key=lambda point: parcel.contains(point[0])):
            if not inside:
                continue
            part = ElementTree.SubElement(track, "trkseg")
            for location, moment in points:
                point = ElementTree.SubElement(
                    part, "trkpt", lat=f"{location.lat:.6f}", lon=f"{location.lon:.6f}"
                )
                time = ElementTree.SubElement(point, "time")
                time.text = moment.strftime("%Y-%m-%dT%H:%M:%SZ")
    if not len(track):
        raise TrackError("no part of the track is inside the parcel")
    ElementTree.indent(root, " ")
    copy: bytes = ElementTree.tostring(root, encoding="UTF-8", xml_declaration=True)
    return copy + b"\n"
