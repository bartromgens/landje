import io
from datetime import datetime

import pytest
from PIL import ExifTags, Image, ImageCms

from photos.processing import PhotoError, _location, process_photo
from tests.photo_files import INSIDE, make_photo, make_png_with_text


def test_reads_location_and_date() -> None:
    photo = process_photo(make_photo(location=INSIDE))
    assert photo.location is not None
    assert (photo.location.lon, photo.location.lat) == pytest.approx(INSIDE, abs=1e-6)
    assert photo.taken_at == datetime(2026, 5, 12, 14, 30, 15)


def test_reads_southern_and_western_locations() -> None:
    photo = process_photo(make_photo(location=(-70.25, -33.5)))
    assert photo.location is not None
    assert (photo.location.lon, photo.location.lat) == pytest.approx((-70.25, -33.5), abs=1e-6)


@pytest.mark.parametrize("taken", [None, "0000:00:00 00:00:00", "gisteren"])
def test_photo_without_location_or_usable_date(taken: str | None) -> None:
    photo = process_photo(make_photo(taken=taken))
    assert photo.location is None
    assert photo.taken_at is None


@pytest.mark.parametrize(
    "gps",
    [
        {ExifTags.GPS.GPSLatitude: (52.0, 0.0, 0.0), ExifTags.GPS.GPSLatitudeRef: "N"},
        {
            ExifTags.GPS.GPSLatitude: (float("nan"), 0.0, 0.0),
            ExifTags.GPS.GPSLatitudeRef: "N",
            ExifTags.GPS.GPSLongitude: (5.0, 0.0, 0.0),
            ExifTags.GPS.GPSLongitudeRef: "E",
        },
        {
            ExifTags.GPS.GPSLatitude: (95.0, 0.0, 0.0),
            ExifTags.GPS.GPSLatitudeRef: "N",
            ExifTags.GPS.GPSLongitude: (5.0, 0.0, 0.0),
            ExifTags.GPS.GPSLongitudeRef: "E",
        },
        {
            ExifTags.GPS.GPSLatitude: (52.0, 0.0, 0.0),
            ExifTags.GPS.GPSLongitude: (5.0, 0.0, 0.0),
        },
    ],
    ids=["no longitude", "not a number", "out of range", "no direction"],
)
def test_ignores_an_unusable_location(gps: dict[int, object]) -> None:
    assert _location(gps) is None


@pytest.mark.parametrize("source", [make_photo(location=INSIDE, icc=True), make_png_with_text()])
def test_web_images_contain_no_metadata(source: bytes) -> None:
    assert b"TestCamera" in source
    for web_image in process_photo(source).images:
        assert b"TestCamera" not in web_image.data
        for chunk in (b"EXIF", b"XMP ", b"ICCP"):
            assert chunk not in web_image.data[:200]
        with Image.open(io.BytesIO(web_image.data)) as image:
            assert image.format == "WEBP"
            assert not image.getexif()
            assert not {"exif", "xmp", "icc_profile", "comment"} & image.info.keys()


def test_resizes_without_enlarging() -> None:
    sizes = [(i.width, i.height) for i in process_photo(make_photo(size=(1000, 500))).images]
    assert sizes == [(480, 240), (640, 320), (960, 480), (1000, 500)]
    sizes = [(i.width, i.height) for i in process_photo(make_photo(size=(4000, 3000))).images]
    assert sizes == [(480, 360), (640, 480), (960, 720), (1920, 1440)]
    sizes = [(i.width, i.height) for i in process_photo(make_photo(size=(3000, 4000))).images]
    assert sizes == [(480, 640), (640, 853), (960, 1280), (1440, 1920)]
    sizes = [(i.width, i.height) for i in process_photo(make_photo(size=(300, 200))).images]
    assert sizes == [(300, 200)]


def test_turns_a_rotated_photo_upright() -> None:
    # Orientation 6: turn 90 degrees clockwise, so the stored top left ends up top right.
    source = make_photo(size=(800, 400), orientation=6, color="blue", corner="red")
    largest = process_photo(source).images[-1]
    assert (largest.width, largest.height) == (400, 800)
    with Image.open(io.BytesIO(largest.data)) as image:
        rgb = image.convert("RGB")
        top_right, top_left = rgb.getpixel((390, 10)), rgb.getpixel((10, 10))
    assert isinstance(top_right, tuple) and isinstance(top_left, tuple)
    assert top_right[0] > 200
    assert top_left[2] > 200


@pytest.mark.parametrize("source", [b"not a photo", make_photo()[:3000]])
def test_rejects_an_unreadable_photo(source: bytes) -> None:
    with pytest.raises(PhotoError):
        process_photo(source)


def test_transparent_parts_become_white() -> None:
    source = io.BytesIO()
    Image.new("RGBA", (600, 300), (0, 0, 0, 0)).save(source, "PNG")
    [*_, largest] = process_photo(source.getvalue()).images
    with Image.open(io.BytesIO(largest.data)) as image:
        assert image.convert("RGB").getpixel((300, 150)) == (255, 255, 255)


def test_uses_the_colour_profile_of_a_cmyk_photo(monkeypatch: pytest.MonkeyPatch) -> None:
    # No CMYK profile ships with Pillow, so check that the conversion is asked for.
    modes = []

    def convert(image: Image.Image, *profiles: object, outputMode: str) -> Image.Image:
        modes.append((image.mode, outputMode))
        return Image.new(outputMode, image.size, "red")

    monkeypatch.setattr(ImageCms, "profileToProfile", convert)
    profile = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
    source = io.BytesIO()
    Image.new("CMYK", (600, 300)).save(source, "JPEG", icc_profile=profile)
    [*_, largest] = process_photo(source.getvalue()).images
    assert modes == [("CMYK", "RGB")]
    with Image.open(io.BytesIO(largest.data)) as image:
        pixel = image.convert("RGB").getpixel((300, 150))
    assert isinstance(pixel, tuple) and pixel[0] > 200
