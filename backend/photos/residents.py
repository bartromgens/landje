"""The groups on "Wie woont hier", for their link previews."""

from dataclasses import dataclass
from pathlib import Path

from markdown_it import MarkdownIt

from api.page_text import heading_id


@dataclass
class SpeciesGroup:
    slug: str  # the end of its address, /bewoners/<slug>
    title: str
    count: int = 0
    photo: str | None = None  # the ID of the photo of its first species that has one


def species_groups(path: Path) -> list[SpeciesGroup]:
    """The groups in bewoners.md, read as frontend/src/app/residents/species.ts reads them: a `##`
    heading per group and a `###` heading per species, with its photo on its own."""
    if not path.is_file():
        return []
    tokens = MarkdownIt("commonmark").parse(path.read_text(encoding="utf-8"))
    groups: list[SpeciesGroup] = []
    used: set[str] = set()
    in_species = False
    for index, token in enumerate(tokens):
        if token.type == "heading_open" and token.tag == "h2":
            title = tokens[index + 1].content
            groups.append(SpeciesGroup(heading_id(title, used), title))
            in_species = False
        elif token.type == "heading_open" and token.tag == "h3" and groups:
            groups[-1].count += 1
            in_species = True
        elif token.type == "inline" and in_species and groups[-1].photo is None:
            children = token.children or []
            if len(children) == 1 and children[0].type == "image":
                groups[-1].photo = str(children[0].attrGet("src"))
    return groups
