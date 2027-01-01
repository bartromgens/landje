"""The land from above: an aerial photo, a height map and a tree layer in one and the same crop.

All three are made from PDOK data in RD New (EPSG:28992), cropped to the outline of the land with
a margin. Pure Python plus Pillow: the grids are a few hundred cells wide.
"""

import io
import json
import math
from array import array
from collections.abc import Callable
from dataclasses import dataclass
from itertools import pairwise
from pathlib import Path
from statistics import median
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from PIL import Image, ImageDraw

from photos.parcel import Parcel, Ring
from photos.processing import Location

WMS_URL = "https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0"
WMS_LAYER = "2026_orthoHR"
WCS_URL = "https://service.pdok.nl/rws/ahn/wcs/v1_0"
GROUND_COVERAGE = "dtm_05m"  # ground level, without trees and buildings
SURFACE_COVERAGE = "dsm_05m"  # surface, with trees and buildings

MARGIN = 10.0  # metres around the outline
CELL = 0.5  # metres, the resolution of AHN
SCALE = 2  # output pixels per AHN cell, so a pixel is 0.25 m
PIXEL = CELL / SCALE
TREE_HEIGHT = 2.0  # metres above the ground
FADE = 0.8  # how far everything outside the outline moves towards white
LINE_WIDTH = 2  # pixels
WEBP_QUALITY = 75
NODATA_ABOVE = 1e30  # AHN marks a missing cell with the largest float

# Metres NAP and colour: blue is low, green is the middle, orange and red are the ridges.
LEGEND: list[tuple[float, tuple[int, int, int]]] = [
    (0.0, (49, 104, 172)),
    (0.2, (90, 170, 190)),
    (0.4, (98, 168, 84)),
    (0.55, (230, 215, 90)),
    (0.7, (235, 145, 50)),
    (0.9, (200, 50, 40)),
]
NO_GROUND = (200, 200, 200)
TREE_COLOUR = (34, 89, 48)  # forest green
TREE_ALPHA = 217
HILLSHADE_EXAGGERATION = 6.0  # the furrows are only 30 to 40 cm deep

# The height profile on /plan: from A to B in RD New, square to the greppels, from ditch to ditch.
PROFILE_FROM = (139623.2, 436784.8)
PROFILE_TO = (139709.7, 436817.5)
PROFILE_STEP = 0.5  # metres along the line
PROFILE_STRIP = 1.5  # metres on both sides of the line, along the greppels, to leave out tussocks

type Grid = list[list[float | None]]
type Fetch = Callable[[str], bytes]


class ReliefError(Exception):
    pass


@dataclass(frozen=True)
class Crop:
    min_x: float
    min_y: float
    max_x: float
    max_y: float

    @property
    def cols(self) -> int:
        return round((self.max_x - self.min_x) / CELL)

    @property
    def rows(self) -> int:
        return round((self.max_y - self.min_y) / CELL)

    @property
    def width(self) -> int:
        return self.cols * SCALE

    @property
    def height(self) -> int:
        return self.rows * SCALE

    @property
    def bbox(self) -> tuple[float, float, float, float]:
        return (self.min_x, self.min_y, self.max_x, self.max_y)

    def pixel(self, x: float, y: float) -> tuple[float, float]:
        return ((x - self.min_x) / PIXEL, (self.max_y - y) / PIXEL)

    def centre(self, col: int, row: int) -> tuple[float, float]:
        """The RD position of the middle of an AHN cell."""
        return (self.min_x + (col + 0.5) * CELL, self.max_y - (row + 0.5) * CELL)


def wgs84_to_rd(lon: float, lat: float) -> tuple[float, float]:
    """RD New from longitude and latitude, with the usual series. It is good to about a metre,
    which the margin around the outline absorbs."""
    dphi = 0.36 * (lat - 52.15517440)
    dlam = 0.36 * (lon - 5.38720621)
    x = (
        155000
        + 190094.945 * dlam
        - 11832.228 * dphi * dlam
        - 114.221 * dphi**2 * dlam
        - 32.391 * dlam**3
        - 0.705 * dphi
        - 2.340 * dphi**3 * dlam
        - 0.608 * dphi * dlam**3
        - 0.008 * dlam**2
        + 0.148 * dphi**2 * dlam**3
    )
    y = (
        463000
        + 309056.544 * dphi
        + 3638.893 * dlam**2
        + 73.077 * dphi**2
        - 157.984 * dphi * dlam**2
        + 59.788 * dphi**3
        + 0.433 * dlam
        - 6.439 * dphi**2 * dlam**2
        - 0.032 * dphi * dlam
        + 0.092 * dlam**4
        - 0.054 * dphi * dlam**4
    )
    return (x, y)


def outline_rd(parcel: Parcel) -> list[Ring]:
    return [[wgs84_to_rd(lon, lat) for lon, lat in ring] for ring in parcel.outlines]


def crop_for(rings: list[Ring], margin: float = MARGIN) -> Crop:
    """The box around the outline plus the margin, on the AHN grid so the cells line up."""
    xs = [x for ring in rings for x, _ in ring]
    ys = [y for ring in rings for _, y in ring]
    return Crop(
        math.floor((min(xs) - margin) / CELL) * CELL,
        math.floor((min(ys) - margin) / CELL) * CELL,
        math.ceil((max(xs) + margin) / CELL) * CELL,
        math.ceil((max(ys) + margin) / CELL) * CELL,
    )


def download(url: str) -> bytes:
    request = Request(url, headers={"User-Agent": "landje-fetch-relief"})
    try:
        with urlopen(request, timeout=120) as response:
            data: bytes = response.read()
            return data
    except OSError as error:
        raise ReliefError(f"could not download {url.split('?')[0]}: {error}") from error


def aerial_url(crop: Crop) -> str:
    query = {
        "SERVICE": "WMS",
        "VERSION": "1.3.0",
        "REQUEST": "GetMap",
        "LAYERS": WMS_LAYER,
        "STYLES": "",
        "CRS": "EPSG:28992",
        "BBOX": ",".join(str(value) for value in crop.bbox),
        "WIDTH": crop.width,
        "HEIGHT": crop.height,
        "FORMAT": "image/jpeg",
    }
    return f"{WMS_URL}?{urlencode(query, safe=':,')}"


def coverage_url(coverage: str, crop: Crop) -> str:
    # A hair inside the box, so every server picks exactly the cells of the crop.
    inset = 0.01
    query = [
        ("SERVICE", "WCS"),
        ("VERSION", "2.0.1"),
        ("REQUEST", "GetCoverage"),
        ("COVERAGEID", coverage),
        ("FORMAT", "image/tiff"),
        ("SUBSET", f"x({crop.min_x + inset},{crop.max_x - inset})"),
        ("SUBSET", f"y({crop.min_y + inset},{crop.max_y - inset})"),
    ]
    return f"{WCS_URL}?{urlencode(query, safe=':,()')}"


def read_aerial(data: bytes, crop: Crop) -> Image.Image:
    try:
        with Image.open(io.BytesIO(data)) as image:
            image.load()
            picture = image.convert("RGB")
    except OSError as error:
        raise ReliefError(f"the aerial photo is not an image: {error}") from error
    if picture.size != (crop.width, crop.height):
        raise ReliefError(f"the aerial photo is {picture.size}, not {(crop.width, crop.height)}")
    return picture


def read_grid(data: bytes, crop: Crop) -> Grid:
    """The cells of a height GeoTIFF, row by row from the north; None where AHN has no value."""
    try:
        with Image.open(io.BytesIO(data)) as image:
            image.load()
            if image.mode != "F":
                raise ReliefError(f"the height data has mode {image.mode}, not 32-bit float")
            size = image.size
            values = list(array("f", image.tobytes()))  # mode F is float32 in native byte order
    except OSError as error:
        raise ReliefError(f"the height data is not a GeoTIFF: {error}") from error
    if size != (crop.cols, crop.rows):
        raise ReliefError(f"the height data is {size}, not {(crop.cols, crop.rows)}")
    return [
        [
            None if math.isnan(value) or abs(value) > NODATA_ABOVE else value
            for value in values[row * crop.cols : (row + 1) * crop.cols]
        ]
        for row in range(crop.rows)
    ]


def fill_gaps(grid: Grid, passes: int = 20) -> Grid:
    """Fill missing cells (under the trees, for example) from their neighbours, bit by bit."""
    grid = [row[:] for row in grid]
    for _ in range(passes):
        filled: list[tuple[int, int, float]] = []
        for r, row in enumerate(grid):
            for c, value in enumerate(row):
                if value is None:
                    near = [v for v in _neighbours(grid, c, r) if v is not None]
                    if near:
                        filled.append((r, c, sum(near) / len(near)))
        if not filled:
            break
        for r, c, value in filled:
            grid[r][c] = value
    return grid


def _neighbours(grid: Grid, col: int, row: int) -> list[float | None]:
    return [
        grid[r][c]
        for r in range(max(row - 1, 0), min(row + 2, len(grid)))
        for c in range(max(col - 1, 0), min(col + 2, len(grid[0])))
        if (c, r) != (col, row)
    ]


def read_profile(
    ground: Grid,
    crop: Crop,
    start: tuple[float, float] = PROFILE_FROM,
    end: tuple[float, float] = PROFILE_TO,
) -> list[float | None] | None:
    """A height every half metre from start to end: the median of the cells on a short line square
    to it, so along the greppels. None where all those cells are empty, and no profile at all when
    the line does not lie within the crop."""
    length = math.dist(start, end)
    dx, dy = (end[0] - start[0]) / length, (end[1] - start[1]) / length
    across = round(PROFILE_STRIP / CELL)
    heights: list[float | None] = []
    for step in range(int(length / PROFILE_STEP) + 1):
        along = step * PROFILE_STEP
        values: list[float] = []
        for side in range(-across, across + 1):
            x = start[0] + dx * along - dy * side * CELL
            y = start[1] + dy * along + dx * side * CELL
            col = math.floor((x - crop.min_x) / CELL)
            row = math.floor((crop.max_y - y) / CELL)
            if not (0 <= col < crop.cols and 0 <= row < crop.rows):
                return None
            value = ground[row][col]
            if value is not None:
                values.append(value)
        heights.append(median(values) if values else None)
    return heights


def hillshade(grid: Grid, strength: float) -> list[list[float]]:
    """A factor to multiply a colour with: 1 on flat ground, a little more on slopes that face the
    light (from the north west) and a little less on the others."""
    azimuth, altitude = math.radians(315), math.radians(45)
    light = (
        math.sin(azimuth) * math.cos(altitude),
        math.cos(azimuth) * math.cos(altitude),
        math.sin(altitude),
    )
    rows, cols = len(grid), len(grid[0])
    factors: list[list[float]] = []
    for r in range(rows):
        line: list[float] = []
        for c in range(cols):
            west, east = grid[r][max(c - 1, 0)], grid[r][min(c + 1, cols - 1)]
            north, south = grid[max(r - 1, 0)][c], grid[min(r + 1, rows - 1)][c]
            if None in (west, east, north, south):
                line.append(1.0)
                continue
            assert west is not None and east is not None
            assert north is not None and south is not None
            gx = (east - west) / (2 * CELL) * HILLSHADE_EXAGGERATION
            gy = (north - south) / (2 * CELL) * HILLSHADE_EXAGGERATION
            length = math.sqrt(gx * gx + gy * gy + 1)
            shade = (-gx * light[0] - gy * light[1] + light[2]) / length
            line.append(min(max(1 + strength * (shade - light[2]), 0.7), 1.3))
        factors.append(line)
    return factors


def height_colour(height: float) -> tuple[int, int, int]:
    if height <= LEGEND[0][0]:
        return LEGEND[0][1]
    for (low, from_colour), (high, to_colour) in pairwise(LEGEND):
        if height <= high:
            t = (height - low) / (high - low)
            return (
                round(from_colour[0] + (to_colour[0] - from_colour[0]) * t),
                round(from_colour[1] + (to_colour[1] - from_colour[1]) * t),
                round(from_colour[2] + (to_colour[2] - from_colour[2]) * t),
            )
    return LEGEND[-1][1]


def height_image(ground: Grid) -> Image.Image:
    """One pixel per cell, in the colours of the legend with light hill shading."""
    shade = hillshade(ground, strength=0.8)
    rows, cols = len(ground), len(ground[0])
    image = Image.new("RGB", (cols, rows))
    image.putdata(
        [
            NO_GROUND if value is None else _shaded(height_colour(value), shade[r][c])
            for r, row in enumerate(ground)
            for c, value in enumerate(row)
        ]
    )
    return image


def _shaded(colour: tuple[int, int, int], factor: float) -> tuple[int, int, int]:
    return (
        min(round(colour[0] * factor), 255),
        min(round(colour[1] * factor), 255),
        min(round(colour[2] * factor), 255),
    )


def tree_cells(ground: Grid, surface: Grid, crop: Crop, rings: list[Ring]) -> list[list[bool]]:
    """A cell is a tree when the surface is more than 2 m above the ground and it is inside the
    outline."""
    outline = Parcel([rings])  # in metres; Location is only a pair of numbers
    return [
        [
            top is not None
            and bottom is not None
            and top - bottom > TREE_HEIGHT
            and outline.contains(Location(*crop.centre(c, r)))
            for c, (bottom, top) in enumerate(zip(ground_row, surface_row, strict=True))
        ]
        for r, (ground_row, surface_row) in enumerate(zip(ground, surface, strict=True))
    ]


def tree_image(trees: list[list[bool]], surface: Grid) -> Image.Image:
    """Forest green with light shading from the canopy, transparent elsewhere."""
    shade = hillshade(fill_gaps(surface), strength=0.5)
    rows, cols = len(trees), len(trees[0])
    image = Image.new("RGBA", (cols, rows))
    image.putdata(
        [
            (*_shaded(TREE_COLOUR, shade[r][c]), TREE_ALPHA) if is_tree else (0, 0, 0, 0)
            for r, row in enumerate(trees)
            for c, is_tree in enumerate(row)
        ]
    )
    return image


def _masks(crop: Crop, rings: list[Ring]) -> tuple[Image.Image, Image.Image]:
    """Inside the outline, and the thin line along it, drawn smooth at four times the size."""
    big = 4
    inside = Image.new("L", (crop.width * big, crop.height * big), 0)
    line = Image.new("L", inside.size, 0)
    for ring in rings:
        points = [(px * big, py * big) for px, py in (crop.pixel(x, y) for x, y in ring)]
        ImageDraw.Draw(inside).polygon(points, fill=255)
        ImageDraw.Draw(line).line(points, fill=255, width=LINE_WIDTH * big, joint="curve")
    size = (crop.width, crop.height)
    return inside.resize(size, Image.Resampling.BOX), line.resize(size, Image.Resampling.BOX)


def frame(picture: Image.Image, crop: Crop, rings: list[Ring]) -> Image.Image:
    """Fade everything outside the outline and draw the outline as a thin white line."""
    inside, line = _masks(crop, rings)
    white = Image.new("RGB", picture.size, "white")
    faded = Image.composite(picture, Image.blend(picture, white, FADE), inside)
    return Image.composite(white, faded, line)


def frame_trees(layer: Image.Image, crop: Crop, rings: list[Ring]) -> Image.Image:
    """The tree layer with the outline on top, so its line matches the height map's."""
    _, line = _masks(crop, rings)
    white = Image.new("RGBA", layer.size, (255, 255, 255, 255))
    return Image.composite(white, layer, line)


@dataclass(frozen=True)
class Relief:
    aerial: Image.Image
    height: Image.Image
    trees: Image.Image
    crop: Crop
    profile: list[float | None] | None


def make_relief(parcel: Parcel, fetch: Fetch = download) -> Relief:
    rings = outline_rd(parcel)
    crop = crop_for(rings)
    aerial = read_aerial(fetch(aerial_url(crop)), crop)
    ground = read_grid(fetch(coverage_url(GROUND_COVERAGE, crop)), crop)
    surface = read_grid(fetch(coverage_url(SURFACE_COVERAGE, crop)), crop)
    profile = read_profile(ground, crop)  # before the gaps are filled: water stays empty
    ground = fill_gaps(ground)
    size = (crop.width, crop.height)
    height = height_image(ground).resize(size, Image.Resampling.BICUBIC)
    trees = tree_image(tree_cells(ground, surface, crop, rings), surface)
    return Relief(
        aerial=frame(aerial, crop, rings),
        height=frame(height, crop, rings),
        trees=frame_trees(trees.resize(size, Image.Resampling.NEAREST), crop, rings),
        crop=crop,
        profile=profile,
    )


def _hex(colour: tuple[int, int, int]) -> str:
    return f"#{colour[0]:02x}{colour[1]:02x}{colour[2]:02x}"


def write_relief(relief: Relief, folder: Path) -> None:
    """The web images, `boven.json`, which tells the page the size and the colours, and
    `profiel.json`, the heights along the line in metres NAP."""
    folder.mkdir(parents=True, exist_ok=True)
    relief.aerial.save(folder / "luchtfoto.webp", quality=WEBP_QUALITY)
    relief.height.save(folder / "hoogte.webp", quality=WEBP_QUALITY)
    relief.trees.save(folder / "bomen.webp", quality=WEBP_QUALITY)
    manifest = {
        "width": relief.crop.width,
        "height": relief.crop.height,
        "bounds": list(relief.crop.bbox),
        "legend": [{"height": height, "colour": _hex(colour)} for height, colour in LEGEND],
        "treeColour": _hex(TREE_COLOUR),
    }
    (folder / "boven.json").write_text(json.dumps(manifest, indent=2) + "\n")
    if relief.profile is not None:
        profile = {
            "from": list(PROFILE_FROM),
            "to": list(PROFILE_TO),
            "step": PROFILE_STEP,
            "heights": [None if value is None else round(value, 3) for value in relief.profile],
        }
        (folder / "profiel.json").write_text(json.dumps(profile) + "\n")
