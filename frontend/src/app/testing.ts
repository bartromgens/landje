import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentProviders, Provider } from '@angular/core';
import { ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIcons } from './icons';
import { Photo } from './photos';

/** Providers for unit tests: HTTP through HttpTestingController and an empty router. */
export const testProviders: (Provider | EnvironmentProviders)[] = [
  provideHttpClient(),
  provideHttpClientTesting(),
  provideRouter([]),
  provideIcons(),
];

/** Waits for pending promises (such as API calls just flushed) and the change detection they trigger. */
export async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
}

export function testPhoto(id: string, date: string | null = null, inAlbum = true): Photo {
  return {
    id,
    caption: `Bijschrift ${id}`,
    alt: '',
    date,
    location: null,
    in_album: inAlbum,
    color: '#6a7b3c',
    images: [
      { file: `${id}-480.webp`, width: 480, height: 360 },
      { file: `${id}-960.webp`, width: 960, height: 720 },
    ],
  };
}
