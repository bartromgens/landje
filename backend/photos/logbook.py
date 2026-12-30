"""Read the logbook: one Markdown file per visit in `content/logboek/`."""

import re
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

# The file name is the address of the entry. The suffix is for a second entry on one day.
FILE_NAME = re.compile(r"(\d{4}-\d{2}-\d{2})(-[a-z0-9]+)*\.md")
# A photo, or a GPS track with the suffix .gpx.
FILE = re.compile(r"!\[[^\]]*\]\((.+)\)")


class LogbookError(Exception):
    pass


@dataclass
class LogEntry:
    slug: str
    date: date
    title: str = ""
    paragraphs: list[str] = field(default_factory=list)
    photos: list[str] = field(default_factory=list)  # file names of the original photos
    track: str | None = None  # file name of the GPX


def read_logbook(folder: Path) -> list[LogEntry]:
    """All entries, newest first."""
    files = sorted(folder.iterdir(), reverse=True) if folder.is_dir() else []
    return [_read_entry(file) for file in files if not file.name.startswith(".")]


def _read_entry(file: Path) -> LogEntry:
    match = FILE_NAME.fullmatch(file.name)
    try:
        day = date.fromisoformat(match[1]) if match else None
    except ValueError:
        day = None
    if day is None:
        raise LogbookError(f"{file.name}: name the file after the date, such as 2026-10-30.md")

    entry = LogEntry(slug=file.stem, date=day)
    for block in re.split(r"\n\s*\n", file.read_text(encoding="utf-8")):
        lines = [line.strip() for line in block.strip().splitlines()]
        if lines and lines[0].startswith("# ") and not entry.title:
            entry.title = lines.pop(0)[2:].strip()
        text = []
        for line in lines:
            if (match := FILE.fullmatch(line)) and match[1].lower().endswith(".gpx"):
                if entry.track:
                    raise LogbookError(f"{file.name}: an entry can have one track")
                entry.track = match[1]
            elif match:
                entry.photos.append(match[1])
            elif line.startswith("#") or "![" in line:
                raise LogbookError(
                    f'{file.name}: cannot read "{line}"; use one "# " title, paragraphs, '
                    "and photos or a track on lines of their own"
                )
            else:
                text.append(line)
        if text:
            entry.paragraphs.append(" ".join(text))
    if not entry.title:
        raise LogbookError(f'{file.name}: no title; start with a line such as "# Gemaaid"')
    if len(set(entry.photos)) != len(entry.photos):
        raise LogbookError(f"{file.name}: a photo is in the entry twice")
    return entry
