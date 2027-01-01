"""Import the original photos into the web images and data file that the site serves.

The settings in `content/` are committed. The originals in `content-in/` are not: photos
contain exact locations, and a GPS track can start at home and hold a heart rate. A clean
copy of each track goes to `content/tracks/`.

Everything written here is public. Anything that could publish a location by mistake, such
as a typo in a file name or setting, stops the import before a file is written.
"""

import hashlib
import json
import re
import tomllib
from dataclasses import dataclass, field
from datetime import datetime, time
from pathlib import Path
from typing import Any

from photos.logbook import LogbookError, LogEntry, read_logbook
from photos.parcel import Parcel, ParcelError
from photos.processing import (
    Location,
    PhotoError,
    ProcessedPhoto,
    WebImage,
    average_colour,
    preview_image,
    process_photo,
)
from photos.track import TrackError, clean_track, visit_minutes
from photos.work_map import heatmaps, work_map

PHOTO_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
SETTINGS: dict[str, type] = {"caption": str, "alt": str, "show_on_map": bool, "in_album": bool}
WEB_IMAGE_NAME = re.compile(r"[0-9a-f]{16}-\d+\.webp")
LOCATION_DECIMALS = 5  # about a metre
PREVIEW_SETTINGS = {"title", "text", "photo"}
PAGE_PATH = re.compile(r"(/[a-z0-9-]+)+")


class ImportFailed(Exception):
    pass


@dataclass
class Report:
    photos: int = 0
    converted: int = 0
    on_map: int = 0
    removed: int = 0
    warnings: list[str] = field(default_factory=list)


def import_photos(
    photos_folder: Path,
    tracks_folder: Path,
    source: Path,
    output: Path,
    *,
    convert_all: bool = False,
) -> Report:
    """Convert the new photos, or all of them, and write the data of every photo again."""
    report = Report()
    files = _photo_files(photos_folder, report)
    settings = _read_settings(source / "photos.toml", files)
    parcel = _read_parcel(source / "parcel.geojson", report)
    visited = _read_logbook(source / "logboek", {file.name for file in files})
    tracks = {
        entry.track: _read_track(entry, entry.track, tracks_folder, source / "tracks", parcel)
        for entry in visited
        if entry.track
    }
    visit_dates = {name: entry.date for entry in visited for name in entry.photos}

    converted = {} if convert_all else _converted_images(output)
    images: dict[str, bytes] = {}
    largest: dict[str, WebImage] = {}
    entries: list[tuple[datetime, dict[str, Any]]] = []
    names: dict[str, str] = {}
    for file in files:
        content = file.read_bytes()
        # Not the source file name: cameras put the time in it, and it may name a species.
        photo_id = hashlib.sha256(content).hexdigest()[:16]
        if photo_id in names:
            raise ImportFailed(f"{file.name} is the same photo as {names[photo_id]}; remove one")
        names[photo_id] = file.name
        try:
            photo = process_photo(content, converted.get(photo_id))
        except PhotoError as error:
            raise ImportFailed(f"{file.name}: {error}") from error

        chosen = settings.get(file.name, {})
        location = _public_location(file.name, photo, chosen, parcel, report)
        taken_at = photo.taken_at
        if taken_at is None and file.name in visit_dates:
            # Apps such as Strava remove the date from a photo; the logbook still knows it.
            taken_at = datetime.combine(visit_dates[file.name], time())
        if taken_at is None:
            report.warnings.append(f"{file.name}: no date taken")
        largest[photo_id] = photo.images[-1]
        sizes = []
        for image in photo.images:
            name = f"{photo_id}-{image.width}.webp"
            images[name] = image.data
            sizes.append({"file": name, "width": image.width, "height": image.height})
        entry = {
            "id": photo_id,
            "caption": chosen.get("caption", ""),
            "alt": chosen.get("alt", ""),
            "date": taken_at.date().isoformat() if taken_at else None,
            "location": location,
            "in_album": chosen.get("in_album", True),
            "color": average_colour(photo.images[0]),
            "images": sizes,
        }
        entries.append((taken_at or datetime.min, entry))
        report.photos += 1
        report.converted += photo_id not in converted
        report.on_map += location is not None

    entries.sort(key=lambda item: (item[0], item[1]["id"]))
    photos = [entry for _, entry in entries]
    ids = {name: photo_id for photo_id, name in names.items()}
    home = _read_home(source / "home.toml", ids, report)
    pages = _read_previews(source / "previews.toml", ids)
    logbook: list[dict[str, Any]] = [
        {
            "slug": visit.slug,
            "date": visit.date.isoformat(),
            "title": visit.title,
            "paragraphs": visit.paragraphs,
            "photos": [ids[name] for name in visit.photos],
            "map": tracks[visit.track][1] if visit.track else None,
            "minutes": visit_minutes(tracks[visit.track][0]) if visit.track else None,
        }
        for visit in visited
    ]
    shown = {home["overview"], *home["highlights"]}
    for photo_entry in photos:
        if photo_entry["id"] in shown and not (photo_entry["alt"] or photo_entry["caption"]):
            report.warnings.append(f"{names[photo_entry['id']]}: on home without alt or caption")
    preview = preview_image(largest[home["overview"]]) if home["overview"] else None
    entry_previews = {
        f"{entry['slug']}.jpg": preview_image(largest[entry["photos"][0]])
        for entry in logbook
        if entry["photos"]
    }
    report.removed = _write(output, images, {"photos": photos, "home": home}, preview)
    _write_logbook(output, logbook, entry_previews)
    write_page_previews(output, pages, largest)
    _write_tracks(source / "tracks", tracks)
    _write_json(output / "werk.json", _read_heatmaps(source / "tracks", parcel))
    return report


def _converted_images(output: Path) -> dict[str, list[WebImage]]:
    """The web images of the previous import, by photo ID. An ID stands for the exact photo."""
    data_file, folder = output / "photos.json", output / "photos"
    if not data_file.is_file():
        return {}
    return {
        photo["id"]: [
            WebImage(image["width"], image["height"], (folder / image["file"]).read_bytes())
            for image in photo["images"]
        ]
        for photo in json.loads(data_file.read_text(encoding="utf-8"))["photos"]
        if all((folder / image["file"]).is_file() for image in photo["images"])
    }


def _photo_files(folder: Path, report: Report) -> list[Path]:
    found = sorted(folder.iterdir()) if folder.is_dir() else []
    files = []
    for file in found:
        if file.name.startswith("."):
            continue
        if file.is_file() and file.suffix.lower() in PHOTO_SUFFIXES:
            files.append(file)
        else:
            report.warnings.append(f"{file.name}: skipped, not a JPEG, PNG or WebP photo")
    if not files:
        # Also protects the imported photos when content-in/ is missing, as on a new clone.
        raise ImportFailed(f"no photos found in {folder}")
    return files


def _read_settings(path: Path, files: list[Path]) -> dict[str, dict[str, Any]]:
    if not path.is_file():
        # Without it every photo would be back on the map, vulnerable species included.
        raise ImportFailed(f"no {path.name} found in {path.parent}")
    try:
        settings = tomllib.loads(path.read_text(encoding="utf-8"))
    except ValueError as error:
        raise ImportFailed(f"{path.name}: {error}") from error
    names = {file.name for file in files}
    for name, values in settings.items():
        if name not in names:
            raise ImportFailed(f'{path.name}: there is no photo named "{name}"')
        if not isinstance(values, dict):
            raise ImportFailed(f'{path.name}: write ["{name}"] above the settings of a photo')
        for key, value in values.items():
            if key not in SETTINGS:
                raise ImportFailed(f'{path.name}: unknown setting "{key}" for {name}')
            if not isinstance(value, SETTINGS[key]):
                kind = "true or false" if SETTINGS[key] is bool else "text in quotes"
                raise ImportFailed(f"{path.name}: {key} for {name} must be {kind}")
    return settings


def _read_home(path: Path, ids: dict[str, str], report: Report) -> dict[str, Any]:
    """The photos on the home page, as IDs: one overview, and the highlights in order."""
    if not path.is_file():
        report.warnings.append(f"no {path.name}, so the home page shows no photos")
        return {"overview": None, "highlights": []}
    try:
        home = tomllib.loads(path.read_text(encoding="utf-8"))
    except ValueError as error:
        raise ImportFailed(f"{path.name}: {error}") from error
    if unknown := home.keys() - {"overview", "highlights"}:
        raise ImportFailed(f'{path.name}: unknown setting "{min(unknown)}"')
    overview, highlights = home.get("overview"), home.get("highlights", [])
    if not isinstance(highlights, list):
        raise ImportFailed(f"{path.name}: highlights must be a list of photo names")
    for name in [*highlights, *([] if overview is None else [overview])]:
        if not isinstance(name, str) or name not in ids:
            raise ImportFailed(f'{path.name}: there is no photo named "{name}"')
    if len(set(highlights)) != len(highlights):
        raise ImportFailed(f"{path.name}: a photo is in highlights twice")
    return {
        "overview": ids[overview] if overview is not None else None,
        "highlights": [ids[name] for name in highlights],
    }


def _read_previews(path: Path, ids: dict[str, str]) -> dict[str, dict[str, str]]:
    """The link preview of each page by its address, with the photo as an ID."""
    if not path.is_file():
        return {}
    try:
        pages = tomllib.loads(path.read_text(encoding="utf-8"))
    except ValueError as error:
        raise ImportFailed(f"{path.name}: {error}") from error
    for page, values in pages.items():
        if not PAGE_PATH.fullmatch(page) or not isinstance(values, dict):
            raise ImportFailed(f'{path.name}: write the address of a page, such as ["/plan"]')
        if values.keys() != PREVIEW_SETTINGS or not all(
            isinstance(value, str) and value for value in values.values()
        ):
            raise ImportFailed(f"{path.name}: {page} needs a title, text and photo, and no more")
        if values["photo"] not in ids:
            raise ImportFailed(f'{path.name}: there is no photo named "{values["photo"]}"')
    return {page: {**values, "photo": ids[values["photo"]]} for page, values in pages.items()}


def write_page_previews(
    output: Path, pages: dict[str, dict[str, str]], largest: dict[str, WebImage]
) -> None:
    """The preview images of the pages, and the data that api/link_previews.py reads."""
    folder = output / "previews"
    folder.mkdir(parents=True, exist_ok=True)
    data: dict[str, dict[str, str]] = {}
    names = set()
    for page, values in pages.items():
        name = f"{page[1:].replace('/', '-')}.jpg"
        names.add(name)
        (folder / name).write_bytes(preview_image(largest[values["photo"]]))
        data[page] = {
            "title": values["title"],
            "text": values["text"],
            "image": f"/content/previews/{name}",
        }
    for file in folder.glob("*.jpg"):
        if file.name not in names:
            file.unlink()
    _write_json(output / "previews.json", {"pages": data})


def _read_logbook(folder: Path, names: set[str]) -> list[LogEntry]:
    try:
        entries = read_logbook(folder)
    except (LogbookError, UnicodeDecodeError) as error:
        raise ImportFailed(f"{folder.name}: {error}") from error
    for entry in entries:
        for name in entry.photos:
            if name not in names:
                raise ImportFailed(f'{entry.slug}.md: there is no photo named "{name}"')
    return entries


def _read_track(
    entry: LogEntry, name: str, originals: Path, committed: Path, parcel: Parcel | None
) -> tuple[bytes, dict[str, Any]]:
    """The clean copy of a track, and the map made from it. Without the original, the copy
    that an earlier import made is enough."""
    files = [folder / name for folder in (originals, committed) if (folder / name).is_file()]
    if not files or Path(name).name != name:
        raise ImportFailed(f'{entry.slug}.md: there is no track named "{name}"')
    if parcel is None:
        raise ImportFailed(f"{entry.slug}.md: a track needs the outline in parcel.geojson")
    try:
        copy = clean_track(files[0].read_bytes(), parcel)
        return copy, work_map(copy, parcel)
    except TrackError as error:
        raise ImportFailed(f"{name}: {error}") from error


def _read_heatmaps(folder: Path, parcel: Parcel | None) -> dict[str, Any]:
    """The heatmaps of all clean tracks, not only those of the log entries."""
    files = sorted(folder.glob("*.gpx"))
    if parcel is None:
        if files:
            raise ImportFailed("the tracks need the outline in parcel.geojson")
        return {"map": None, "years": []}
    return heatmaps([file.read_bytes() for file in files], parcel)


def _read_parcel(path: Path, report: Report) -> Parcel | None:
    if not path.is_file():
        report.warnings.append(f"no {path.name}, so no photo locations are published")
        return None
    try:
        return Parcel.from_geojson(path.read_text(encoding="utf-8"))
    except ParcelError as error:
        raise ImportFailed(f"{path.name}: {error}") from error


def _public_location(
    name: str,
    photo: ProcessedPhoto,
    settings: dict[str, Any],
    parcel: Parcel | None,
    report: Report,
) -> dict[str, float] | None:
    location: Location | None = photo.location
    if not settings.get("show_on_map", True) or parcel is None:
        return None
    if location is None:
        report.warnings.append(f"{name}: no location")
        return None
    if not parcel.contains(location):
        report.warnings.append(f"{name}: taken outside the parcel, location left out")
        return None
    return {
        "lon": round(location.lon, LOCATION_DECIMALS),
        "lat": round(location.lat, LOCATION_DECIMALS),
    }


def _write(
    output: Path, images: dict[str, bytes], content: dict[str, Any], preview: bytes | None
) -> int:
    folder = output / "photos"
    folder.mkdir(parents=True, exist_ok=True)
    for name, data in images.items():
        (folder / name).write_bytes(data)
    _write_json(output / "photos.json", content)
    # index.html names this file for link previews.
    if preview:
        (output / "preview.jpg").write_bytes(preview)
    else:
        (output / "preview.jpg").unlink(missing_ok=True)
    stale = [
        file
        for file in folder.iterdir()
        if WEB_IMAGE_NAME.fullmatch(file.name) and file.name not in images
    ]
    for file in stale:
        file.unlink()
    return len(stale)


def _write_logbook(output: Path, entries: list[dict[str, Any]], previews: dict[str, bytes]) -> None:
    _write_json(output / "logboek.json", {"entries": entries})
    # Images for link previews, named by api/link_previews.py.
    folder = output / "logboek"
    folder.mkdir(exist_ok=True)
    for name, data in previews.items():
        (folder / name).write_bytes(data)
    for file in folder.glob("*.jpg"):
        if file.name not in previews:
            file.unlink()


def _write_tracks(folder: Path, tracks: dict[str, tuple[bytes, dict[str, Any]]]) -> None:
    for name, (copy, _) in tracks.items():
        folder.mkdir(exist_ok=True)
        (folder / name).write_bytes(copy)


def _write_json(path: Path, content: dict[str, Any]) -> None:
    path.write_text(json.dumps(content, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
