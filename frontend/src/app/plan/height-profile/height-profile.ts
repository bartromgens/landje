import { HttpClient } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { Overview, OVERVIEW_FOLDER, OverviewFile } from '../overview';
import { groundParts, heightAt, Point, ProfileData, readProfile, Water } from './profile';

/** The grassland in RD New: west, south, east, north. */
const GRASSLAND = [139596.5, 436740.5, 139739, 436873];

const POND_WIDTH = 1.5; // metres; a sketch, not a measurement
const ZOOM_WIDTH = 16; // metres
const WIDTH = 340; // of the two profile drawings, in their own units

// Drawing 2: the whole profile.
const LEFT = 32;
const RIGHT = 336;
const BOTTOM = 160;
const yWhole = (height: number) => 30 + (0.8 - height) * (130 / 1.2);

interface Plant {
  name: string;
  /** Metres from the bottom of the greppel, negative towards A. */
  offset: number;
  colour: string;
}

/** Mown, from high to low, and then rough growth, from low to high. */
const MOWN: Plant[] = [
  { name: 'knoopkruid', offset: -6.8, colour: '#8e3f9e' },
  { name: 'margriet', offset: -5, colour: '#ffffff' },
  { name: 'kale jonker', offset: -3.2, colour: '#6d2466' },
  { name: 'pinksterbloem', offset: -1.5, colour: '#d3b5e3' },
];
const ROUGH: Plant[] = [
  { name: 'grote kattenstaart', offset: 1, colour: '#c0257f' },
  { name: 'moerasspirea', offset: 2.4, colour: '#f3ead0' },
  { name: 'grote wederik', offset: 4, colour: '#f2c500' },
  { name: 'echte valeriaan', offset: 6, colour: '#eebbc8' },
];

const round = (value: number) => Math.round(value * 10) / 10;

/** The filled ground under each stretch of land, down to the bottom of the picture. */
function areas(
  parts: Point[][],
  x: (distance: number) => number,
  y: (height: number) => number,
  bottom: number,
): string[] {
  return parts.map((part) => {
    const top = part.map((p) => `L${round(x(p.distance))} ${round(y(p.height))}`).join('');
    const first = round(x(part[0].distance));
    const last = round(x(part[part.length - 1].distance));
    return `M${first} ${bottom}${top}L${last} ${bottom}Z`;
  });
}

/** Water is flat and runs off the bottom of the picture, so that it shows no depth. */
function pools(
  waters: Water[],
  x: (distance: number) => number,
  y: (height: number) => number,
  bottom: number,
) {
  return waters.map((water) => ({
    x: round(x(water.from)),
    y: round(y(water.level)),
    width: round(x(water.to) - x(water.from)),
    height: round(bottom - y(water.level)),
  }));
}

/** The grassland on the height map, with the line from A to B, in pixels of that picture. */
function mapOf(overview: Overview, data: ProfileData) {
  const [west, , east, north] = overview.bounds;
  const scale = overview.width / (east - west);
  const px = (x: number) => round((x - west) * scale);
  const py = (y: number) => round((north - y) * scale);
  const [minX, minY, maxX, maxY] = GRASSLAND;
  return {
    viewBox: `${px(minX)} ${py(maxY)} ${px(maxX) - px(minX)} ${py(minY) - py(maxY)}`,
    href: `${OVERVIEW_FOLDER}/hoogte.webp`,
    width: overview.width,
    height: overview.height,
    a: { x: px(data.from[0]), y: py(data.from[1]) },
    b: { x: px(data.to[0]), y: py(data.to[1]) },
  };
}

function drawingOf(data: ProfileData) {
  const profile = readProfile(data);
  const { greppels, ditches, length } = profile;
  if (greppels.length < 2) {
    return null;
  }

  // The pond in the middle greppel, level with the lower of its two edges.
  const middle = Math.floor(greppels.length / 2);
  const at = greppels[middle].distance;
  const pond: Water = {
    from: at - POND_WIDTH / 2,
    to: at + POND_WIDTH / 2,
    level: Math.min(heightAt(data, at - POND_WIDTH / 2), heightAt(data, at + POND_WIDTH / 2)),
  };
  const waters = [...ditches, pond];

  const x = (distance: number) => LEFT + (distance / length) * (RIGHT - LEFT);
  const zoomed = greppels[1].distance;
  const zoomFrom = zoomed - ZOOM_WIDTH / 2;

  const whole = {
    ground: areas(groundParts(data, waters, 0, length), x, yWhole, BOTTOM),
    water: pools(waters, x, yWhole, BOTTOM),
    ticks: [-20, 0, 20, 40, 60].map((cm) => ({
      label: cm > 0 ? `+${cm}` : `${cm}`.replace('-', '−'),
      y: round(yWhole(cm / 100)),
    })),
    metres: [0, 20, 40, 60, 80].map((metre) => ({ label: metre, x: round(x(metre)) })),
    greppels: greppels.map((greppel, i) => ({
      x: round(x(greppel.distance)),
      // The long label of the pond has a row of its own, above the others.
      labelY: i === middle ? 12 : 30,
      bottom: round(yWhole(i === middle ? pond.level : greppel.height)),
      label: i === middle ? 'greppel met poel' : 'greppel',
    })),
    zoom: { x: round(x(zoomFrom)), width: round(x(zoomFrom + ZOOM_WIDTH) - x(zoomFrom)) },
    alt:
      'Doorsnede van A naar B, in volgorde: sloot, rug, ' +
      greppels.map((_, i) => (i === middle ? 'greppel met poel' : 'greppel')).join(', rug, ') +
      ', rug, sloot.',
  };

  const zoomHeights = Array.from({ length: ZOOM_WIDTH * 2 + 1 }, (_, i) =>
    heightAt(data, zoomFrom + i / 2),
  );
  const low = Math.min(...zoomHeights);
  const range = Math.max(...zoomHeights) - low || 1;
  const xZoom = (distance: number) => (distance - zoomFrom) * (WIDTH / ZOOM_WIDTH);
  const yZoom = (height: number) => 205 - ((height - low) / range) * 45;
  const stand = (plant: Plant) => {
    const distance = zoomed + plant.offset;
    const foot = round(yZoom(heightAt(data, distance)));
    return { ...plant, x: round(xZoom(distance)), foot, flower: round(foot - 28) };
  };
  const byHeight = (plants: Plant[]) => plants.map((plant) => plant.name).join(', ');
  const zoom = {
    ground: areas(groundParts(data, ditches, zoomFrom, zoomFrom + ZOOM_WIDTH), xZoom, yZoom, 240),
    plants: [...MOWN, ...ROUGH].map(stand),
    alt:
      `Eén greppel van dichtbij. Aan de kant van A gemaaid, van hoog naar laag: ${byHeight(MOWN)}. ` +
      `Aan de andere kant ruigte, van hoog naar laag: ${byHeight([...ROUGH].reverse())}.`,
  };

  return { whole, zoom };
}

/** Why a few decimetres matter, with a height profile from A to B. */
@Component({
  imports: [RouterLink],
  selector: 'app-height-profile',
  styleUrl: './height-profile.scss',
  templateUrl: './height-profile.html',
})
export class HeightProfile {
  // A static file, not part of the API, so it does not go through the generated client.
  private readonly data = toSignal(
    inject(HttpClient)
      .get<ProfileData>(`${OVERVIEW_FOLDER}/profiel.json`)
      .pipe(catchError(() => of(null))),
    { initialValue: null },
  );
  private readonly overview = toSignal(inject(OverviewFile).overview, { initialValue: null });

  protected readonly drawing = computed(() => {
    const data = this.data();
    return data ? drawingOf(data) : null;
  });

  protected readonly map = computed(() => {
    const data = this.data();
    const overview = this.overview();
    return data && overview ? mapOf(overview, data) : null;
  });
}
