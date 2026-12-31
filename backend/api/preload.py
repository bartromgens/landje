"""Let the browser fetch the large photo of the home page before any script has run."""

import json
from html import escape
from pathlib import Path

# The `sizes` of the large photo in frontend/src/app/home/home.html. With another value the
# browser may choose another file, and download the photo twice.
OVERVIEW_SIZES = "100vw"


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
    page = index.read_text(encoding="utf-8")
    return page.replace("</head>", "".join(tags) + "</head>", 1)
