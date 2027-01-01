"""Turn a source photo into web images without metadata, plus its date and location."""

import io
import math
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime

from PIL import ExifTags, Image, ImageCms, ImageEnhance, ImageFilter, ImageOps, ImageStat

# After changing one of these, run `import_photos --all`.
WIDTHS = (480, 640, 960, 1920)  # 640 is for thumbnails on phones with a very sharp screen
MAX_SIDE = 1920  # so an upright photo becomes 1440 x 1920, not 1920 x 2560
WEBP_QUALITY = 75
PREVIEW_SIZE = (1200, 630)  # the shape that link previews use


class PhotoError(Exception):
    pass


@dataclass(frozen=True)
class Location:
    lon: float
    lat: float


@dataclass(frozen=True)
class WebImage:
    width: int
    height: int
    data: bytes


@dataclass(frozen=True)
class ProcessedPhoto:
    images: list[WebImage]  # WebP, narrowest first
    taken_at: datetime | None  # local time as the camera recorded it
    # Where the camera was. Callers decide whether this may be published.
    location: Location | None


def process_photo(source: bytes, images: list[WebImage] | None = None) -> ProcessedPhoto:
    """Pass the `images` of an earlier import to read only the date and location, which is fast."""
    try:
        with Image.open(io.BytesIO(source)) as image:
            exif = image.getexif()
            taken_at = _taken_at(exif.get_ifd(ExifTags.IFD.Exif))
            location = _location(exif.get_ifd(ExifTags.IFD.GPSInfo))
            clean = None if images else _clean_copy(image)
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError) as error:
        raise PhotoError(f"cannot read the photo: {error}") from error
    if clean:
        images = _web_images(clean)
    return ProcessedPhoto(images=images or [], taken_at=taken_at, location=location)


def preview_image(image: WebImage) -> bytes:
    """A JPEG for link previews, because not every app shows WebP there."""
    with Image.open(io.BytesIO(image.data)) as source:
        preview = ImageOps.fit(source.convert("RGB"), PREVIEW_SIZE, Image.Resampling.LANCZOS)
    output = io.BytesIO()
    preview.save(output, "JPEG", quality=80, optimize=True)
    return output.getvalue()


def whole_preview_image(image: WebImage) -> bytes:
    """A preview that shows the whole photo, for a photo of an animal: cutting a square photo to
    the shape of a preview can cut off its head. A blurred copy of the photo fills the sides."""
    with Image.open(io.BytesIO(image.data)) as source:
        photo = source.convert("RGB")
    preview = ImageOps.fit(photo, PREVIEW_SIZE, Image.Resampling.LANCZOS)
    preview = preview.filter(ImageFilter.GaussianBlur(30))
    preview = ImageEnhance.Brightness(preview).enhance(0.7)
    whole = ImageOps.contain(photo, PREVIEW_SIZE, Image.Resampling.LANCZOS)
    preview.paste(whole, ((preview.width - whole.width) // 2, (preview.height - whole.height) // 2))
    output = io.BytesIO()
    preview.save(output, "JPEG", quality=80, optimize=True)
    return output.getvalue()


def average_colour(image: WebImage) -> str:
    """The colour to show while the photo loads, such as "#6a7b3c"."""
    with Image.open(io.BytesIO(image.data)) as source:
        mean = ImageStat.Stat(source.convert("RGB")).mean
    return "#" + "".join(f"{round(channel):02x}" for channel in mean)


def _taken_at(exif: Mapping[int, object]) -> datetime | None:
    # Not the plain DateTime tag: photo editors set that one to the time of the edit.
    for tag in (ExifTags.Base.DateTimeOriginal, ExifTags.Base.DateTimeDigitized):
        value = str(exif.get(tag, "")).strip("\0 ")
        try:
            return datetime.strptime(value, "%Y:%m:%d %H:%M:%S")
        except ValueError:
            continue
    return None


def _location(gps: Mapping[int, object]) -> Location | None:
    lat = _degrees(gps, ExifTags.GPS.GPSLatitude, ExifTags.GPS.GPSLatitudeRef, "N", "S")
    lon = _degrees(gps, ExifTags.GPS.GPSLongitude, ExifTags.GPS.GPSLongitudeRef, "E", "W")
    if lat is None or lon is None or abs(lat) > 90 or abs(lon) > 180:
        return None
    return Location(lon=lon, lat=lat)


def _degrees(
    gps: Mapping[int, object], tag: int, ref_tag: int, positive: str, negative: str
) -> float | None:
    parts = gps.get(tag)
    ref = str(gps.get(ref_tag, "")).strip("\0 ").upper()
    if not isinstance(parts, tuple) or len(parts) != 3 or ref not in (positive, negative):
        return None
    try:
        degrees, minutes, seconds = (float(part) for part in parts)
    except TypeError, ValueError, ZeroDivisionError:
        return None
    value = degrees + minutes / 60 + seconds / 3600
    if not math.isfinite(value):
        return None
    return value if ref == positive else -value


def _clean_copy(image: Image.Image) -> Image.Image:
    """The upright picture in sRGB, copied to a new image that holds nothing but pixels."""
    profile = image.info.get("icc_profile")
    upright = ImageOps.exif_transpose(image)
    if profile and upright.mode in ("RGB", "CMYK"):
        # Phones save in wider colour spaces; without the profile those colours look dull.
        try:
            converted = ImageCms.profileToProfile(
                upright,
                ImageCms.ImageCmsProfile(io.BytesIO(profile)),
                ImageCms.createProfile("sRGB"),
                outputMode="RGB",
            )
        except ImageCms.PyCMSError, OSError:
            converted = None  # a broken profile: keep the colours as they are
        upright = converted or upright
    if upright.has_transparency_data:
        # WebP output has no transparency here; without a background it would turn black.
        white = Image.new("RGBA", upright.size, "white")
        upright = Image.alpha_composite(white, upright.convert("RGBA"))
    rgb = upright.convert("RGB")
    clean = Image.new("RGB", rgb.size)
    clean.paste(rgb)
    return clean


def _web_images(image: Image.Image) -> list[WebImage]:
    # Never enlarge: a small photo gets its own width as the largest size.
    longest = max(image.size)
    largest = max(1, round(image.width * min(longest, MAX_SIDE) / longest))
    widths = sorted({min(width, largest) for width in WIDTHS})
    images = []
    for width in widths:
        height = max(1, round(image.height * width / image.width))
        resized = image.resize((width, height), Image.Resampling.LANCZOS)
        output = io.BytesIO()
        resized.save(output, "WEBP", quality=WEBP_QUALITY, method=6)
        images.append(WebImage(width=width, height=height, data=output.getvalue()))
    return images
