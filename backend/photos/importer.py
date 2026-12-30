"""Import the original photos into the web images and data file that the site serves.

The settings in `content/` are committed. The photos in `content-in/photos/` are not: they
contain exact locations.

Everything written here is public. Anything that could publish a location by mistake, such
as a typo in a file name or setting, stops the import before a file is written.
"""

import hashlib
import json
import re
import tomllib
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

from photos.parcel import Parcel, ParcelError
from photos.processing import (
    Location,
    PhotoError,
    ProcessedPhoto,
    WebImage,
    preview_image,
    process_photo,
)

PHOTO_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
SETTINGS: dict[str, type] = {"caption": str, "alt": str, "show_on_map": bool}
WEB_IMAGE_NAME = re.compile(r"[0-9a-f]{16}-\d+\.webp")
LOCATION_DECIMALS = 5  # about a metre


class ImportFailed(Exception):
    pass


@dataclass
class Report:
    photos: int = 0
    on_map: int = 0
    removed: int = 0
    warnings: list[str] = field(default_factory=list)


def import_photos(photos_folder: Path, source: Path, output: Path) -> Report:
    report = Report()
    files = _photo_files(photos_folder, report)
    settings = _read_settings(source / "photos.toml", files)
    parcel = _read_parcel(source / "parcel.geojson", report)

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
            photo = process_photo(content)
        except PhotoError as error:
            raise ImportFailed(f"{file.name}: {error}") from error

        chosen = settings.get(file.name, {})
        location = _public_location(file.name, photo, chosen, parcel, report)
        if photo.taken_at is None:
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
            "date": photo.taken_at.date().isoformat() if photo.taken_at else None,
            "location": location,
            "images": sizes,
        }
        entries.append((photo.taken_at or datetime.min, entry))
        report.photos += 1
        report.on_map += location is not None

    entries.sort(key=lambda item: (item[0], item[1]["id"]))
    photos = [entry for _, entry in entries]
    ids = {name: photo_id for photo_id, name in names.items()}
    home = _read_home(source / "home.toml", ids, report)
    shown = {home["overview"], *home["highlights"]}
    for photo_entry in photos:
        if photo_entry["id"] in shown and not (photo_entry["alt"] or photo_entry["caption"]):
            report.warnings.append(f"{names[photo_entry['id']]}: on home without alt or caption")
    preview = preview_image(largest[home["overview"]]) if home["overview"] else None
    report.removed = _write(output, images, {"photos": photos, "home": home}, preview)
    return report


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
    data_file = json.dumps(content, ensure_ascii=False, indent=2) + "\n"
    (output / "photos.json").write_text(data_file, encoding="utf-8")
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
