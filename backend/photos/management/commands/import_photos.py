from argparse import ArgumentParser
from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from photos.importer import ImportFailed, import_photos

REPOSITORY = Path(settings.BASE_DIR).parent


class Command(BaseCommand):
    help = "Update the web images and data files. Only new photos need their original."

    def add_arguments(self, parser: ArgumentParser) -> None:
        parser.add_argument("--photos", type=Path, default=REPOSITORY / "content-in" / "photos")
        parser.add_argument("--tracks", type=Path, default=REPOSITORY / "content-in" / "tracks")
        parser.add_argument("--source", type=Path, default=REPOSITORY / "content")
        parser.add_argument(
            "--output", type=Path, default=REPOSITORY / "frontend" / "public" / "content"
        )
        parser.add_argument(
            "--all",
            action="store_true",
            help="convert every photo again, after a change to the size or quality",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        try:
            report = import_photos(
                options["photos"],
                options["tracks"],
                options["source"],
                options["output"],
                convert_all=options["all"],
            )
        except ImportFailed as error:
            raise CommandError(f"{error}. Nothing was changed.") from error
        except OSError as error:
            raise CommandError(
                f"The import stopped partway: {error}. Solve this and run it again."
            ) from error
        for warning in report.warnings:
            self.stderr.write(self.style.WARNING(f"Warning: {warning}"))
        for photo in report.removed_photos:
            self.stdout.write(f"Removed photo {photo}.")
        self.stdout.write(
            f"Imported {report.photos} photos ({report.converted} converted), "
            f"{report.on_map} with a public location. "
            f"Removed {report.removed} old images."
        )
