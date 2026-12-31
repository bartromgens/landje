from argparse import ArgumentParser
from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from photos.parcel import Parcel, ParcelError
from photos.relief import ReliefError, make_relief, write_relief

REPOSITORY = Path(settings.BASE_DIR).parent


class Command(BaseCommand):
    help = "Download the aerial photo and the heights of the land and make the images for /plan."

    def add_arguments(self, parser: ArgumentParser) -> None:
        parser.add_argument("--source", type=Path, default=REPOSITORY / "content")
        parser.add_argument(
            "--output", type=Path, default=REPOSITORY / "frontend" / "public" / "content" / "boven"
        )

    def handle(self, *args: Any, **options: Any) -> None:
        try:
            parcel = Parcel.from_geojson((options["source"] / "parcel.geojson").read_text())
            write_relief(make_relief(parcel), options["output"])
        except (OSError, ParcelError, ReliefError) as error:
            raise CommandError(f"{error}. Nothing was changed.") from error
        self.stdout.write(f"Wrote the images to {options['output']}")
