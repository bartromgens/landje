"""Make the web images and data files that the site serves.

The settings in `content/` are committed. The originals in `content-in/` are not: photos
contain exact locations, and a GPS track can start at home and hold a heart rate. A clean
copy of each track goes to `content/tracks/`.

No original is needed for a photo that is already on the site: `photos.toml` holds its ID,
and what only the original knows (date, location, colour, sizes) is read from the previous
`photos.json`. Only new photos need their original. A photo leaves the site only when its
block is removed from `photos.toml`.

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

from photos.logbook import LogbookError, LogEntry, read_logbook
from photos.parcel import Parcel, ParcelError
from photos.processing import (
    Location,
    PhotoError,
    WebImage,
    average_colour,
    preview_image,
    process_photo,
    whole_preview_image,
)
from photos.residents import SpeciesGroup, species_groups
from photos.track import TrackError, clean_track, visit_minutes
from photos.work_map import heatmaps, work_map

PHOTO_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
SETTINGS: dict[str, type] = {
    "id": str,
    "caption": str,
    "alt": str,
    "show_on_map": bool,
    "in_album": bool,
}
PHOTO_ID = re.compile(r"[0-9a-f]{16}")
# Text files next to the data that show photos by their ID.
PAGES_WITH_PHOTOS = ("plan.md", "bewoners.md")
PAGE_PHOTO = re.compile(r"!\[[^\]]*\]\(([^)]+)\)")
WEB_IMAGE_NAME = re.compile(r"[0-9a-f]{16}-\d+\.webp")
LOCATION_DECIMALS = 5  # about a metre
PREVIEW_SETTINGS = {"title", "text", "photo"}
PAGE_PATH = re.compile(r"(/[a-z0-9-]+)+")
REMOVED = " (a photo that is used here needs its block in photos.toml)"


class ImportFailed(Exception):
    pass


@dataclass
class Report:
    photos: int = 0
    converted: int = 0
    on_map: int = 0
    removed: int = 0
    removed_photos: list[str] = field(default_factory=list)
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
    originals = {file.name: file for file in _photo_files(photos_folder, report)}
    toml = source / "photos.toml"
    settings = _read_settings(toml)
    if not originals and not settings:
        raise ImportFailed(f"no photos found in {photos_folder} or {toml.name}")
    on_site = _photos_on_site(output)
    ids = _identify(originals, settings, on_site)
    if convert_all and (missing := sorted(ids.keys() - originals.keys())):
        raise ImportFailed(
            f"--all needs every original; missing in {photos_folder}: {', '.join(missing)}"
        )
    parcel = _read_parcel(source / "parcel.geojson", report)
    visited = _read_logbook(source / "logboek", set(ids))
    tracks = {
        entry.track: _read_track(entry, entry.track, tracks_folder, source / "tracks", parcel)
        for entry in visited
        if entry.track
    }
    visit_dates = {name: entry.date for entry in visited for name in entry.photos}

    converted = {} if convert_all else _converted_images(output, on_site)
    positions = {photo_id: position for position, photo_id in enumerate(on_site)}
    images: dict[str, bytes] = {}
    largest: dict[str, WebImage] = {}
    entries: list[tuple[tuple[str, int, int, str, str], dict[str, Any]]] = []
    names: dict[str, str] = {}
    for name, photo_id in sorted(ids.items()):
        names[photo_id] = name
        chosen = settings.get(name, {})
        old = on_site.get(photo_id)
        file = originals.get(name)
        taken_at: datetime | None = None
        if file:
            try:
                photo = process_photo(file.read_bytes(), converted.get(photo_id))
            except PhotoError as error:
                raise ImportFailed(f"{name}: {error}") from error
            web_images, taken_at, location = photo.images, photo.taken_at, photo.location
            colour = average_colour(web_images[0])
            report.converted += photo_id not in converted
        else:
            if old is None or photo_id not in converted:
                raise ImportFailed(
                    f"{name}: its web images are missing; put the original in {photos_folder}"
                )
            web_images, colour = converted[photo_id], old["color"]
            location = Location(**old["location"]) if old["location"] else None

        day = taken_at.date().isoformat() if taken_at else None
        if day is None and old:
            day = old["date"]
        if day is None and name in visit_dates:
            # Apps such as Strava remove the date from a photo; the logbook still knows it.
            day = visit_dates[name].isoformat()
        if day is None:
            report.warnings.append(f"{name}: no date taken")
        public = _public_location(
            name, location, chosen, parcel, report, has_original=file is not None
        )
        largest[photo_id] = web_images[-1]
        sizes = []
        for image in web_images:
            image_name = f"{photo_id}-{image.width}.webp"
            images[image_name] = image.data
            sizes.append({"file": image_name, "width": image.width, "height": image.height})
        entry = {
            "id": photo_id,
            "caption": chosen.get("caption", ""),
            "alt": chosen.get("alt", ""),
            "date": day,
            "location": public,
            "in_album": chosen.get("in_album", True),
            "color": colour,
            "images": sizes,
        }
        # By date. Photos that are on the site keep their order, because their time of day
        # is only in the original. New photos come after them, in the order they were taken.
        if old:
            order = (day or "", 0, positions[photo_id], "", "")
        else:
            order = (day or "", 1, 0, taken_at.isoformat() if taken_at else "", photo_id)
        entries.append((order, entry))
        report.photos += 1
        report.on_map += public is not None

    entries.sort(key=lambda item: item[0])
    photos = [entry for _, entry in entries]
    report.removed_photos = [
        f'{photo_id} ("{old["caption"]}")' if old["caption"] else photo_id
        for photo_id, old in on_site.items()
        if photo_id not in names
    ]
    _check_pages(output, set(names))
    home = _read_home(source / "home.toml", ids, report)
    groups = species_groups(output / "bewoners.md")
    # For the block "Wie woont hier"; none without the file, which leaves the block out.
    has_residents = (output / "bewoners.md").is_file()
    home["species"] = sum(group.count for group in groups) if has_residents else None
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
    shown = {home["overview"], *home["highlights"], *home["residents"]}
    for photo_entry in photos:
        if photo_entry["id"] in shown and not (photo_entry["alt"] or photo_entry["caption"]):
            report.warnings.append(f"{names[photo_entry['id']]}: on home without alt or caption")
    preview = preview_image(largest[home["overview"]]) if home["overview"] else None
    entry_previews = {
        f"{entry['slug']}.jpg": preview_image(largest[entry["photos"][0]])
        for entry in logbook
        if entry["photos"]
    }
    # First the IDs: when writing stops partway, a new run still knows every photo.
    _write_ids(toml, ids, settings)
    report.removed = _write(output, images, {"photos": photos, "home": home}, preview)
    _write_logbook(output, logbook, entry_previews)
    write_page_previews(output, pages, largest, groups)
    _write_tracks(source / "tracks", tracks)
    _write_json(output / "werk.json", _read_heatmaps(source / "tracks", parcel))
    return report


def _photos_on_site(output: Path) -> dict[str, dict[str, Any]]:
    """The photos of the previous import by ID, in their order."""
    data_file = output / "photos.json"
    if not data_file.is_file():
        return {}
    data = json.loads(data_file.read_text(encoding="utf-8"))
    return {photo["id"]: photo for photo in data["photos"]}


def _converted_images(
    output: Path, on_site: dict[str, dict[str, Any]]
) -> dict[str, list[WebImage]]:
    """The web images of the previous import, by photo ID. An ID stands for the exact photo."""
    folder = output / "photos"
    return {
        photo_id: [
            WebImage(image["width"], image["height"], (folder / image["file"]).read_bytes())
            for image in photo["images"]
        ]
        for photo_id, photo in on_site.items()
        if all((folder / image["file"]).is_file() for image in photo["images"])
    }


def _identify(
    originals: dict[str, Path],
    settings: dict[str, dict[str, Any]],
    on_site: dict[str, dict[str, Any]],
) -> dict[str, str]:
    """The ID of every photo by file name: of each original, and of each block."""
    blocks: dict[str, str] = {}  # the IDs in photos.toml, and the name that has each
    for name, values in settings.items():
        if "id" not in values:
            continue
        if other := blocks.get(values["id"]):
            raise ImportFailed(f"photos.toml: {name} and {other} have the same id")
        blocks[values["id"]] = name

    ids: dict[str, str] = {}
    names: dict[str, str] = {}
    for name, file in originals.items():
        # Not the source file name: cameras put the time in it, and it may name a species.
        photo_id = hashlib.sha256(file.read_bytes()).hexdigest()[:16]
        known = settings.get(name, {}).get("id")
        if known and known != photo_id:
            raise ImportFailed(
                f"{name} is not the file that is on the site under this name (chat apps often "
                "save a photo again); leave it out, or give it another name if it is another photo"
            )
        other = names.get(photo_id) or blocks.get(photo_id)
        if other and other != name:
            raise ImportFailed(f"{name} is the same photo as {other}; remove one")
        if name not in settings and photo_id in on_site:
            raise ImportFailed(
                f"{name}: its block was removed from photos.toml; remove the original too, "
                "or put the block back"
            )
        ids[name] = photo_id
        names[photo_id] = name

    for name, values in settings.items():
        if name in ids:
            continue
        missing = f'photos.toml: there is no photo named "{name}" in content-in/photos/'
        if found := values.get("id"):
            if found not in on_site:
                raise ImportFailed(f"{missing}, and its id is not on the site")
        else:
            # A block from before photos had an ID: its texts tell which photo it is.
            texts = (values.get("caption", ""), values.get("alt", ""))
            matches = [
                photo_id
                for photo_id, photo in on_site.items()
                if any(texts)
                and (photo["caption"], photo["alt"]) == texts
                and photo_id not in blocks
                and photo_id not in names
            ]
            if len(matches) != 1:
                raise ImportFailed(f"{missing}, and its block has no id")
            found = matches[0]
        ids[name] = found
        names[found] = name
    return ids


def _write_ids(path: Path, ids: dict[str, str], settings: dict[str, dict[str, Any]]) -> None:
    """Add the missing IDs to photos.toml. Edits the text, to keep comments and order."""
    missing = {name for name in ids if "id" not in settings.get(name, {})}
    if not missing:
        return
    result: list[str] = []
    for line in path.read_bytes().decode("utf-8").splitlines(keepends=True):
        result.append(line)
        name = _header(line)
        if name in missing and name in settings:
            if not line.endswith("\n"):
                result.append("\n")
            result.append(f'id = "{ids[name]}"\n')
    text = "".join(result)
    for name in sorted(missing - settings.keys()):
        if text:
            text = text.rstrip("\n") + "\n\n"
        # A JSON string is also a TOML string.
        text += f'[{json.dumps(name, ensure_ascii=False)}]\nid = "{ids[name]}"\n'
    written = tomllib.loads(text)
    if {name: values.get("id") for name, values in written.items()} != ids:
        raise ImportFailed(f'{path.name}: cannot add an id; write ["file name"] above each block')
    path.write_bytes(text.encode("utf-8"))


def _header(line: str) -> str | None:
    """The photo whose block starts at a line such as ["IMG_1.jpg"]."""
    if not line.startswith("["):
        return None
    try:
        table = tomllib.loads(line)
    except tomllib.TOMLDecodeError:
        return None
    return next(iter(table), None)


def _check_pages(output: Path, ids: set[str]) -> None:
    """The pages show photos by ID, so a removed photo would leave a hole there."""
    for page in PAGES_WITH_PHOTOS:
        path = output / page
        if not path.is_file():
            continue
        for photo_id in PAGE_PHOTO.findall(path.read_text(encoding="utf-8")):
            if photo_id not in ids:
                raise ImportFailed(
                    f"{page}: photo {photo_id} is used here but has no block in photos.toml; "
                    "put the block back, or take the photo out of the page"
                )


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
    return files


def _read_settings(path: Path) -> dict[str, dict[str, Any]]:
    if not path.is_file():
        # Without it every photo would be back on the map, vulnerable species included.
        raise ImportFailed(f"no {path.name} found in {path.parent}")
    try:
        settings = tomllib.loads(path.read_text(encoding="utf-8"))
    except ValueError as error:
        raise ImportFailed(f"{path.name}: {error}") from error
    for name, values in settings.items():
        if not isinstance(values, dict):
            raise ImportFailed(f'{path.name}: write ["{name}"] above the settings of a photo')
        for key, value in values.items():
            if key not in SETTINGS:
                raise ImportFailed(f'{path.name}: unknown setting "{key}" for {name}')
            if not isinstance(value, SETTINGS[key]):
                kind = "true or false" if SETTINGS[key] is bool else "text in quotes"
                raise ImportFailed(f"{path.name}: {key} for {name} must be {kind}")
        if "id" in values and not PHOTO_ID.fullmatch(values["id"]):
            raise ImportFailed(f"{path.name}: the id of {name} is not a photo ID")
    return settings


def _read_home(path: Path, ids: dict[str, str], report: Report) -> dict[str, Any]:
    """The photos on the home page, as IDs: one overview, and the highlights and those of the
    block "Wie woont hier" in order."""
    if not path.is_file():
        report.warnings.append(f"no {path.name}, so the home page shows no photos")
        return {"overview": None, "highlights": [], "residents": []}
    try:
        home = tomllib.loads(path.read_text(encoding="utf-8"))
    except ValueError as error:
        raise ImportFailed(f"{path.name}: {error}") from error
    if unknown := home.keys() - {"overview", "highlights", "residents"}:
        raise ImportFailed(f'{path.name}: unknown setting "{min(unknown)}"')
    overview = home.get("overview")
    lists = {key: home.get(key, []) for key in ("highlights", "residents")}
    for key, names in lists.items():
        if not isinstance(names, list):
            raise ImportFailed(f"{path.name}: {key} must be a list of photo names")
    highlights, residents = lists.values()
    for name in [*highlights, *residents, *([] if overview is None else [overview])]:
        if not isinstance(name, str) or name not in ids:
            raise ImportFailed(f'{path.name}: there is no photo named "{name}"{REMOVED}')
    for key, names in lists.items():
        if len(set(names)) != len(names):
            raise ImportFailed(f"{path.name}: a photo is in {key} twice")
    return {
        "overview": ids[overview] if overview is not None else None,
        "highlights": [ids[name] for name in highlights],
        "residents": [ids[name] for name in residents],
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
            photo = values["photo"]
            raise ImportFailed(f'{path.name}: there is no photo named "{photo}"{REMOVED}')
    return {page: {**values, "photo": ids[values["photo"]]} for page, values in pages.items()}


def write_page_previews(
    output: Path,
    pages: dict[str, dict[str, str]],
    largest: dict[str, WebImage],
    groups: list[SpeciesGroup],
) -> None:
    """The preview images of the pages and of the groups on "Wie woont hier", and the data that
    api/link_previews.py reads."""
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
    residents = pages.get("/bewoners", {}).get("title", "Wie woont hier")
    group_data: dict[str, dict[str, str]] = {}
    for group in groups:
        species = "soort" if group.count == 1 else "soorten"
        group_data[group.slug] = {
            "title": f"{group.title} · {residents}",
            "text": f"{group.count} {species} die ik op het land heb gezien.",
        }
        if group.photo:
            name = f"bewoners-{group.slug}.jpg"
            names.add(name)
            (folder / name).write_bytes(whole_preview_image(largest[group.photo]))
            group_data[group.slug]["image"] = f"/content/previews/{name}"
    for file in folder.glob("*.jpg"):
        if file.name not in names:
            file.unlink()
    content = {"pages": data} | ({"groups": group_data} if group_data else {})
    _write_json(output / "previews.json", content)


def _read_logbook(folder: Path, names: set[str]) -> list[LogEntry]:
    try:
        entries = read_logbook(folder)
    except (LogbookError, UnicodeDecodeError) as error:
        raise ImportFailed(f"{folder.name}: {error}") from error
    for entry in entries:
        for name in entry.photos:
            if name not in names:
                raise ImportFailed(f'{entry.slug}.md: there is no photo named "{name}"{REMOVED}')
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
    location: Location | None,
    settings: dict[str, Any],
    parcel: Parcel | None,
    report: Report,
    *,
    has_original: bool,
) -> dict[str, float] | None:
    if not settings.get("show_on_map", True) or parcel is None:
        return None
    if location is None:
        # Without the original there is no telling why a photo has no location.
        if has_original:
            report.warnings.append(f"{name}: no location")
        return None
    rounded = Location(
        lon=round(location.lon, LOCATION_DECIMALS), lat=round(location.lat, LOCATION_DECIMALS)
    )
    # The published position too, so a later run without the original decides the same.
    if not (parcel.contains(location) and parcel.contains(rounded)):
        report.warnings.append(f"{name}: taken outside the parcel, location left out")
        return None
    return {"lon": rounded.lon, "lat": rounded.lat}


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
