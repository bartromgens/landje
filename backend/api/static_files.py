"""WhiteNoise, adjusted to this site: what never changes is kept for a year, and `/` is a view."""

import re

from django.http import HttpRequest, HttpResponseBase
from whitenoise.middleware import WhiteNoiseMiddleware

# Files whose name changes with their content.
NEVER_CHANGES = re.compile(
    # Web images are named after their original photo and their width (photos/importer.py).
    r"/content/photos/[0-9a-f]{16}-\d+\.webp"
    # Angular's scripts and styles have a hash in their name.
    r"|/(?:main|polyfills|scripts|styles|chunk)-[A-Za-z0-9_-]{8}\.(?:js|css)"
    # So have the fonts from the build.
    r"|/media/[a-z0-9-]+-[A-Z0-9]{8}\.woff2"
)


class StaticFilesMiddleware(WhiteNoiseMiddleware):
    FOREVER = 365 * 24 * 60 * 60  # the max-age of the files that never change

    def __call__(self, request: HttpRequest) -> HttpResponseBase:
        # Not the static index.html: api.views.home adds the preload tags to it.
        if request.path_info == "/":
            return self.get_response(request)
        return super().__call__(request)

    def immutable_file_test(self, path: str, url: str) -> bool:
        # The default covers Django's own static files.
        return bool(NEVER_CHANGES.fullmatch(url) or super().immutable_file_test(path, url))
