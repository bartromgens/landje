"""Let the browser fetch the large photo of the home page before any script has run."""

import json
from html import escape
from pathlib import Path

# The `sizes` of the large photo in frontend/src/app/home/home.html. With another value the
# browser may choose another file, and download the photo twice.
OVERVIEW_SIZES = "100vw"

# The fonts of the top of the home page (frontend/src/_fonts.scss): the headings, and the bold links
# below the large photo on a phone. The build adds a hash to their names.
PRELOAD_FONTS = ("young-serif-latin-400-normal", "nunito-sans-latin-700-normal")


def home_page(dist: Path) -> str | None:
    """index.html with the preload tags of the home page, or None without photos."""
    index = dist / "index.html"
    data = dist / "content" / "photos.json"
    if not index.is_file() or not data.is_file():
        return None
    content = json.loads(data.read_text(encoding="utf-8"))
    # `crossorigin` makes it match the request of the app, so it is used instead of repeated.
    tags = ['<link rel="preload" as="fetch" href="/content/photos.json" crossorigin="anonymous">']
    overview = content["home"]["overview"]
    photo = next((photo for photo in content["photos"] if photo["id"] == overview), None)
    if photo:
        # The same as photoSrcset in frontend/src/app/photos.ts.
        srcset = ", ".join(
            f"/content/photos/{image['file']} {image['width']}w" for image in photo["images"]
        )
        tags.append(
            '<link rel="preload" as="image" fetchpriority="high"'
            f' imagesrcset="{escape(srcset)}" imagesizes="{OVERVIEW_SIZES}">'
        )
    for font in PRELOAD_FONTS:
        # A font is fetched in CORS mode, so its preload needs `crossorigin` too.
        tags += [
            f'<link rel="preload" as="font" type="font/woff2" href="/media/{file.name}" crossorigin>'
            for file in sorted((dist / "media").glob(f"{font}-*.woff2"))
        ]
    page = index.read_text(encoding="utf-8")
    return page.replace("</head>", "".join(tags) + "</head>", 1)
