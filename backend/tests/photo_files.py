"""Generated photos with the metadata a phone or camera would add."""

import io

from PIL import ExifTags, Image, ImageCms, PngImagePlugin

INSIDE = (5.005, 52.005)
OUTSIDE = (5.5, 52.5)
# A made-up square, not the real parcel.
SQUARE = [[5.0, 52.0], [5.01, 52.0], [5.01, 52.01], [5.0, 52.01], [5.0, 52.0]]
PARCEL = {"type": "Polygon", "coordinates": [SQUARE]}


def _dms(value: float) -> tuple[float, float, float]:
    value = abs(value)
    minutes = (value % 1) * 60
    return float(int(value)), float(int(minutes)), round((minutes % 1) * 60, 4)


def make_photo(
    *,
    size: tuple[int, int] = (1000, 500),
    location: tuple[float, float] | None = None,
    taken: str | None = "2026:05:12 14:30:15",
    orientation: int | None = None,
    color: str = "green",
    corner: str | None = None,
    icc: bool = False,
) -> bytes:
    image = Image.new("RGB", size, color)
    if corner:
        image.paste(corner, (0, 0, size[0] // 4, size[1] // 4))
    exif = Image.Exif()
    exif[ExifTags.Base.Make] = "TestCamera"
    if orientation:
        exif[ExifTags.Base.Orientation] = orientation
    if taken is not None:
        exif.get_ifd(ExifTags.IFD.Exif)[ExifTags.Base.DateTimeOriginal] = taken
    if location:
        lon, lat = location
        gps = exif.get_ifd(ExifTags.IFD.GPSInfo)
        gps[ExifTags.GPS.GPSLongitudeRef] = "E" if lon >= 0 else "W"
        gps[ExifTags.GPS.GPSLongitude] = _dms(lon)
        gps[ExifTags.GPS.GPSLatitudeRef] = "N" if lat >= 0 else "S"
        gps[ExifTags.GPS.GPSLatitude] = _dms(lat)
    output = io.BytesIO()
    extra = {}
    if icc:
        extra["icc_profile"] = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
    image.save(
        output,
        "JPEG",
        exif=exif,
        xmp=b"<x:xmpmeta>TestCamera</x:xmpmeta>",
        comment=b"TestCamera",
        **extra,
    )
    return output.getvalue()


def make_png_with_text() -> bytes:
    info = PngImagePlugin.PngInfo()
    info.add_text("Comment", "TestCamera")
    output = io.BytesIO()
    Image.new("RGBA", (600, 300), (0, 128, 0, 255)).save(output, "PNG", pnginfo=info)
    return output.getvalue()
