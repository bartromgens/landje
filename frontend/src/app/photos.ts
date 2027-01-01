import { HttpClient } from '@angular/common/http';
import { computed, inject, Service } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';

export interface PhotoImage {
  file: string;
  width: number;
  height: number;
}

export interface Photo {
  id: string;
  caption: string;
  alt: string;
  date: string | null;
  location: { lon: number; lat: number } | null;
  /** False keeps the photo out of the album; it shows where it is placed by name. */
  in_album: boolean;
  /** The average colour, shown while the photo loads. */
  color: string;
  /** Narrowest first. */
  images: PhotoImage[];
}

interface Content {
  photos: Photo[];
  home: {
    overview: string | null;
    highlights: string[];
    /** The photos of the block "Wie woont hier". */
    residents?: string[];
    /** The number of species in bewoners.md; null without that file. */
    species?: number | null;
  };
}

/** The photos that `manage.py import_photos` wrote to public/content/. */
@Service()
export class Photos {
  // A static file, not part of the API, so it does not go through the generated client.
  private readonly content = toSignal(
    inject(HttpClient)
      .get<Content>('/content/photos.json')
      .pipe(catchError(() => of(null))),
    { initialValue: undefined },
  );
  private readonly byId = computed(
    () => new Map((this.content()?.photos ?? []).map((photo) => [photo.id, photo])),
  );

  /** Newest first; photos without a date come last. */
  readonly all = computed(() =>
    [...(this.content()?.photos ?? [])].reverse().sort((a, b) => compareDates(b.date, a.date)),
  );
  /** The photos of the album: all, except those set to stay out of it. */
  readonly album = computed(() => this.all().filter((photo) => photo.in_album));
  readonly loaded = computed(() => this.content() !== undefined);
  readonly failed = computed(() => this.content() === null);
  readonly overview = computed(() => this.byId().get(this.content()?.home.overview ?? ''));
  readonly highlights = computed(() => this.listed(this.content()?.home.highlights));
  readonly residents = computed(() => this.listed(this.content()?.home.residents));
  /** Undefined until it is known, and null when there is no "Wie woont hier" to link to. */
  readonly species = computed(() => {
    const content = this.content();
    return content ? (content.home.species ?? null) : undefined;
  });

  find(id: string | null): Photo | undefined {
    return this.byId().get(id ?? '');
  }

  private listed(ids: string[] | undefined): Photo[] {
    return (ids ?? []).flatMap((id) => this.byId().get(id) ?? []);
  }
}

function compareDates(a: string | null, b: string | null): number {
  return (a ?? '').localeCompare(b ?? '');
}

export function photoUrl(image: PhotoImage): string {
  return `/content/photos/${image.file}`;
}

export function photoSrcset(photo: Photo): string {
  return photo.images.map((image) => `${photoUrl(image)} ${image.width}w`).join(', ');
}

export function largestImage(photo: Photo): PhotoImage {
  return photo.images[photo.images.length - 1];
}

export function photoAlt(photo: Photo): string {
  return photo.alt || photo.caption;
}
