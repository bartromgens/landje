import io
import json
import re
from dataclasses import replace
from pathlib import Path

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from PIL import Image

from photos import relief
from photos.management.commands import fetch_relief
from photos.parcel import Parcel
from photos.relief import Crop, ReliefError

# A small outline around the origin of RD New (Amersfoort), about 27 by 22 metres.
OUTLINE = {
    "type": "Polygon",
    "coordinates": [
        [
            [5.38700621, 52.1550744],
            [5.38740621, 52.1550744],
            [5.38740621, 52.1552744],
            [5.38700621, 52.1552744],
            [5.38700621, 52.1550744],
        ]
    ],
}
PARCEL = Parcel.from_geojson(json.dumps(OUTLINE))
RED = (200, 30, 30)


def tiff(values: list[list[float]]) -> bytes:
    image = Image.new("F", (len(values[0]), len(values)))
    image.putdata([value for row in values for value in row])
    out = io.BytesIO()
    image.save(out, format="TIFF")
    return out.getvalue()


class Source:
    """What PDOK would return for the crop: a red photo, level ground and a few high cells."""

    def __init__(self, crop: Crop) -> None:
        self.crop = crop
        self.urls: list[str] = []
        self.ground = [[0.5] * crop.cols for _ in range(crop.rows)]
        self.surface = [row[:] for row in self.ground]

    def __call__(self, url: str) -> bytes:
        self.urls.append(url)
        if "COVERAGEID=dtm_05m" in url:
            return tiff(self.ground)
        if "COVERAGEID=dsm_05m" in url:
            return tiff(self.surface)
        out = io.BytesIO()
        Image.new("RGB", (self.crop.width, self.crop.height), RED).save(out, format="JPEG")
        return out.getvalue()


def crop_of_outline() -> Crop:
    return relief.crop_for(relief.outline_rd(PARCEL))


def cell_at(crop: Crop, x: float, y: float) -> tuple[int, int]:
    return (int((x - crop.min_x) // relief.CELL), int((crop.max_y - y) // relief.CELL))


def test_rd_of_the_reference_point() -> None:
    x, y = relief.wgs84_to_rd(5.38720621, 52.1551744)
    assert (round(x, 2), round(y, 2)) == (155000.0, 463000.0)
    # The land lies somewhere south west of Utrecht, so the series are not far off.
    x, y = relief.wgs84_to_rd(5.1646, 51.9190)
    assert 138000 < x < 142000
    assert 436000 < y < 439000


def test_the_crop_holds_the_outline_with_a_margin_on_the_ahn_grid() -> None:
    rings = relief.outline_rd(PARCEL)
    crop = relief.crop_for(rings)
    xs = [x for ring in rings for x, _ in ring]
    ys = [y for ring in rings for _, y in ring]
    assert min(xs) - crop.min_x == pytest.approx(10, abs=relief.CELL)
    assert crop.max_x - max(xs) == pytest.approx(10, abs=relief.CELL)
    assert min(ys) - crop.min_y == pytest.approx(10, abs=relief.CELL)
    assert crop.max_y - max(ys) == pytest.approx(10, abs=relief.CELL)
    assert crop.min_x % relief.CELL == 0
    assert crop.max_y % relief.CELL == 0
    assert (crop.width, crop.height) == (crop.cols * 2, crop.rows * 2)


def test_all_three_pictures_have_the_same_crop() -> None:
    crop = crop_of_outline()
    source = Source(crop)
    result = relief.make_relief(PARCEL, source)
    size = (crop.width, crop.height)
    assert result.aerial.size == result.height.size == result.trees.size == size
    assert result.crop == crop
    # One download each, all for the same box, in RD New.
    assert len(source.urls) == 3
    bbox = ",".join(str(value) for value in crop.bbox)
    assert f"BBOX={bbox}" in source.urls[0]
    assert "CRS=EPSG:28992" in source.urls[0]
    assert "LAYERS=2026_orthoHR" in source.urls[0]
    assert f"x({crop.min_x + 0.01},{crop.max_x - 0.01})" in source.urls[1]
    assert source.urls[1].split("?")[0] == source.urls[2].split("?")[0] == relief.WCS_URL


def test_everything_outside_the_outline_is_faded_and_the_outline_is_white() -> None:
    crop = crop_of_outline()
    result = relief.make_relief(PARCEL, Source(crop))
    rings = relief.outline_rd(PARCEL)
    centre_x = sum(x for x, _ in rings[0][:4]) / 4
    centre_y = sum(y for _, y in rings[0][:4]) / 4
    inside = (round(crop.pixel(centre_x, centre_y)[0]), round(crop.pixel(centre_x, centre_y)[1]))
    corner = (2, 2)
    for picture in (result.aerial, result.height):
        pixel_in = picture.getpixel(inside)
        pixel_out = picture.getpixel(corner)
        assert isinstance(pixel_in, tuple) and isinstance(pixel_out, tuple)
        # The margin moves the colour most of the way to white.
        assert min(pixel_out) > 200
        assert max(pixel_in) - min(pixel_in) > 60 or picture is result.height
    aerial_in = result.aerial.getpixel(inside)
    assert isinstance(aerial_in, tuple)
    assert abs(aerial_in[0] - RED[0]) < 12  # JPEG noise only
    # A thin white line on the outline.
    (x1, y1), (x2, y2) = rings[0][0], rings[0][1]
    line_x, line_y = crop.pixel((x1 + x2) / 2, (y1 + y2) / 2)
    on_line = (int(line_x), int(line_y))
    for picture in (result.aerial, result.height, result.trees):
        pixel = picture.getpixel(on_line)
        assert isinstance(pixel, tuple)
        assert min(pixel[:3]) > 235  # white, a little soft at the edge of the line
        assert all(value > 235 for value in pixel[3:])


def test_the_height_colours_run_from_blue_through_green_to_red() -> None:
    low, middle, high, very_high = (relief.height_colour(h) for h in (-1, 0.4, 0.7, 5))
    assert low == relief.LEGEND[0][1]
    assert low[2] > low[0]  # blue
    assert middle[1] > middle[0] and middle[1] > middle[2]  # green
    assert high[0] > high[2] and high[1] > 100  # orange
    assert very_high[0] > 150 and very_high[1] < 80  # red
    assert relief.height_colour(0.3)[1] > relief.height_colour(0.3)[0]


def test_the_trees_are_cells_over_two_metres_above_the_ground_inside_the_outline() -> None:
    crop = crop_of_outline()
    rings = relief.outline_rd(PARCEL)
    source = Source(crop)
    centre = ((rings[0][0][0] + rings[0][1][0]) / 2, (rings[0][0][1] + rings[0][2][1]) / 2)
    tall = cell_at(crop, *centre)
    low = cell_at(crop, centre[0] + 2, centre[1])  # 1.9 m: still a bush
    edge = cell_at(crop, centre[0] + 4, centre[1])  # exactly 2.0 m is not above 2.0 m
    gone = cell_at(crop, centre[0] - 2, centre[1])  # AHN has no surface here
    outside = cell_at(crop, rings[0][0][0] - 5, centre[1])
    source.surface[tall[1]][tall[0]] = 10.5
    source.surface[low[1]][low[0]] = 0.5 + 1.9
    source.surface[edge[1]][edge[0]] = 0.5 + 2.0
    source.surface[gone[1]][gone[0]] = float("nan")
    source.surface[outside[1]][outside[0]] = 10.5
    ground = relief.read_grid(source(relief.coverage_url("dtm_05m", crop)), crop)
    surface = relief.read_grid(source(relief.coverage_url("dsm_05m", crop)), crop)

    trees = relief.tree_cells(ground, surface, crop, rings)

    assert [(c, r) for r, row in enumerate(trees) for c, is_tree in enumerate(row) if is_tree] == [
        tall
    ]
    layer = relief.make_relief(PARCEL, source).trees
    px, py = (round(v) for v in crop.pixel(*crop.centre(*tall)))
    pixel = layer.getpixel((px, py))
    assert isinstance(pixel, tuple)
    # Forest green, not the red of high ground, and see-through elsewhere.
    assert pixel[1] > pixel[0] and pixel[1] > pixel[2] and pixel[3] > 150
    assert layer.getpixel((2, 2)) == (0, 0, 0, 0)
    outside_x, outside_y = crop.pixel(*crop.centre(*outside))
    outside_px = (round(outside_x), round(outside_y))
    assert layer.getpixel(outside_px) == (0, 0, 0, 0)


def test_gaps_in_the_ground_are_filled_before_the_trees_are_found() -> None:
    crop = crop_of_outline()
    rings = relief.outline_rd(PARCEL)
    source = Source(crop)
    tall = cell_at(
        crop, (rings[0][0][0] + rings[0][1][0]) / 2, (rings[0][0][1] + rings[0][2][1]) / 2
    )
    for dc in range(-1, 2):
        for dr in range(-1, 2):
            source.ground[tall[1] + dr][tall[0] + dc] = float("nan")
            source.surface[tall[1] + dr][tall[0] + dc] = 14.0
    ground = relief.read_grid(source(relief.coverage_url("dtm_05m", crop)), crop)
    assert ground[tall[1]][tall[0]] is None

    filled = relief.fill_gaps(ground)

    assert filled[tall[1]][tall[0]] == pytest.approx(0.5)
    assert not any(value is None for row in filled for value in row)
    surface = relief.read_grid(source(relief.coverage_url("dsm_05m", crop)), crop)
    trees = relief.tree_cells(filled, surface, crop, rings)
    assert sum(is_tree for row in trees for is_tree in row) == 9


def test_the_nodata_of_ahn_is_a_gap() -> None:
    crop = Crop(0, 0, 1, 1)
    grid = relief.read_grid(tiff([[3.4028234663852886e38, 1.5], [-9999.0 * 1e30, 0.25]]), crop)
    assert grid == [[None, 1.5], [None, 0.25]]


def test_a_wrong_size_or_a_bad_answer_stops_the_run() -> None:
    crop = Crop(0, 0, 2, 2)
    with pytest.raises(ReliefError, match="not"):
        relief.read_grid(tiff([[1.0, 2.0]]), crop)
    with pytest.raises(ReliefError, match="GeoTIFF"):
        relief.read_grid(b"<ServiceException/>", crop)
    with pytest.raises(ReliefError, match="not an image"):
        relief.read_aerial(b"<ServiceException/>", crop)
    with pytest.raises(ReliefError, match="aerial photo is"):
        relief.read_aerial(Source(Crop(0, 0, 1, 1))("x"), crop)


def test_the_command_writes_the_images_and_the_sizes(tmp_path: Path) -> None:
    source = tmp_path / "content"
    source.mkdir()
    (source / "parcel.geojson").write_text(json.dumps(OUTLINE))
    crop = crop_of_outline()
    result = relief.make_relief(PARCEL, Source(crop))
    output = tmp_path / "boven"

    relief.write_relief(result, output)

    assert sorted(path.name for path in output.iterdir()) == [
        "bomen.webp",
        "boven.json",
        "hoogte.webp",
        "luchtfoto.webp",
    ]
    manifest = json.loads((output / "boven.json").read_text())
    assert (manifest["width"], manifest["height"]) == (crop.width, crop.height)
    assert manifest["bounds"] == list(crop.bbox)
    assert [item["height"] for item in manifest["legend"]] == [h for h, _ in relief.LEGEND]
    assert all(re.fullmatch(r"#[0-9a-f]{6}", item["colour"]) for item in manifest["legend"])
    for name in ("luchtfoto", "hoogte", "bomen"):
        with Image.open(output / f"{name}.webp") as image:
            assert image.size == (crop.width, crop.height)
            assert image.format == "WEBP"
    with Image.open(output / "bomen.webp") as image:
        assert image.mode == "RGBA"


def test_the_profile_is_the_median_across_the_line_and_keeps_empty_cells() -> None:
    crop = Crop(0, 0, 10, 6)
    ground: relief.Grid = [[1.0] * crop.cols for _ in range(crop.rows)]
    # The line runs east at y = 3.25, so the strip is the rows from y = 1.75 to 4.75.
    strip = [r for r in range(crop.rows) if 1.5 < crop.centre(0, r)[1] < 5]
    assert len(strip) == 7
    for r in strip:
        ground[r][4] = 0.2  # a greppel runs along the strip: its bottom stays
        ground[r][8] = None  # water
    ground[strip[0]][6] = 9.0  # a tussock
    ground[strip[0]][10] = None  # one empty cell does not empty the sample

    heights = relief.read_profile(ground, crop, (0.25, 3.25), (9.25, 3.25))

    assert heights is not None
    assert len(heights) == 19
    assert heights[4] == 0.2
    assert heights[6] == 1.0
    assert heights[8] is None
    assert heights[10] == 1.0


def test_there_is_no_profile_for_a_line_outside_the_crop() -> None:
    crop = crop_of_outline()
    assert relief.make_relief(PARCEL, Source(crop)).profile is None


def test_the_profile_is_written_next_to_the_pictures(tmp_path: Path) -> None:
    result = relief.make_relief(PARCEL, Source(crop_of_outline()))
    relief.write_relief(replace(result, profile=[0.12345, None]), tmp_path)
    assert json.loads((tmp_path / "profiel.json").read_text()) == {
        "from": list(relief.PROFILE_FROM),
        "to": list(relief.PROFILE_TO),
        "step": 0.5,
        "heights": [0.123, None],
    }


def test_the_command_says_so_when_the_download_fails(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (tmp_path / "parcel.geojson").write_text(json.dumps(OUTLINE))

    def fail(parcel: Parcel) -> relief.Relief:
        raise ReliefError("could not download the aerial photo")

    monkeypatch.setattr(fetch_relief, "make_relief", fail)
    with pytest.raises(CommandError, match=r"could not download.*Nothing was changed"):
        call_command("fetch_relief", source=tmp_path, output=tmp_path / "boven")
    assert not (tmp_path / "boven").exists()


def test_the_command_downloads_and_writes(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    (tmp_path / "parcel.geojson").write_text(json.dumps(OUTLINE))
    monkeypatch.setattr(
        fetch_relief,
        "make_relief",
        lambda parcel: relief.make_relief(parcel, Source(crop_of_outline())),
    )
    call_command("fetch_relief", source=tmp_path, output=tmp_path / "boven", stdout=io.StringIO())
    assert (tmp_path / "boven" / "boven.json").exists()
