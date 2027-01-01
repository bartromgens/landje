/** What `manage.py fetch_relief` wrote: heights in metres NAP along the line from A to B. */
export interface ProfileData {
  from: [number, number];
  to: [number, number];
  step: number;
  /** One every `step` metres from A; null where the laser found no ground, in the water. */
  heights: (number | null)[];
}

/** A stretch of water, drawn flat: distances from A in metres and its level in metres NAP. */
export interface Water {
  from: number;
  to: number;
  level: number;
}

export interface Point {
  distance: number;
  height: number;
}

export interface Profile {
  length: number;
  /** The ditches on both sides of the land: at A and at B. */
  ditches: Water[];
  /** The lowest point of each greppel, from A. */
  greppels: Point[];
  /** The highest points: between the ditch and the first greppel, and so on to the other ditch. */
  ridges: Point[];
}

const WATER_BELOW = 0; // metres NAP: lower than this, or empty, is water at the ends of the line
const DITCH_ZONE = 10; // metres from both ends in which the ditches lie
const AROUND = 5; // metres: a greppel is the lowest point this far around
const FLANK = 7.5; // metres within which the ground rises at least DEPTH on both sides
const DEPTH = 0.1; // metres

/** The water in one ditch, within the samples `first` to `last`. */
function ditch(data: ProfileData, first: number, last: number): Water | null {
  const wet: number[] = [];
  for (let i = first; i <= last; i++) {
    const height = data.heights[i];
    if (height === null || height < WATER_BELOW) {
      wet.push(i);
    }
  }
  if (wet.length === 0) {
    return null;
  }
  const from = wet[0];
  const to = wet[wet.length - 1];
  // The level the laser measured, or else the lowest ground next to the empty cells.
  let measured = data.heights.slice(from, to + 1).filter((h) => h !== null);
  if (measured.length === 0) {
    measured = [data.heights[from - 1], data.heights[to + 1]].filter((h) => h != null);
    measured = measured.length ? [Math.min(...measured)] : [WATER_BELOW];
  }
  measured.sort((a, b) => a - b);
  const middle = (measured.length - 1) / 2;
  const level = (measured[Math.floor(middle)] + measured[Math.ceil(middle)]) / 2;
  return { from: from * data.step, to: to * data.step, level };
}

function highest(data: ProfileData, first: number, last: number): Point {
  let best = { distance: first * data.step, height: -Infinity };
  for (let i = first; i <= last; i++) {
    const height = data.heights[i];
    if (height !== null && height > best.height) {
      best = { distance: i * data.step, height };
    }
  }
  return best;
}

export function readProfile(data: ProfileData): Profile {
  const { heights, step } = data;
  const end = heights.length - 1;
  const zone = Math.round(DITCH_ZONE / step);
  const ditches = [
    ditch(data, 0, Math.min(zone, end)),
    ditch(data, Math.max(end - zone, 0), end),
  ].filter((water) => water !== null);

  const around = Math.round(AROUND / step);
  const flank = Math.round(FLANK / step);
  const found: number[] = [];
  heights.forEach((height, i) => {
    if (height === null || i < around || i > end - around) {
      return;
    }
    // Strictly lower than everything before it, so a flat bottom counts once.
    const lower = (j: number, other: number | null) =>
      other !== null && (j < i ? other <= height : other < height);
    if (heights.slice(i - around, i + around + 1).some((h, k) => lower(i - around + k, h))) {
      return;
    }
    const rises = (from: number, to: number) =>
      highest(data, Math.max(from, 0), Math.min(to, end)).height - height >= DEPTH;
    if (rises(i - flank, i) && rises(i, i + flank)) {
      found.push(i);
    }
  });

  const greppels = found.map((i) => ({ distance: i * step, height: heights[i]! }));
  const edges = [0, ...found, end];
  const ridges = edges.slice(1).map((to, k) => highest(data, edges[k], to));
  return { length: end * step, ditches, greppels, ridges };
}

/** The height at a distance from A, between the samples next to it that have one. */
export function heightAt(data: ProfileData, distance: number): number {
  const known = data.heights
    .map((height, i) => ({ distance: i * data.step, height }))
    .filter((point): point is Point => point.height !== null);
  const after = known.findIndex((point) => point.distance >= distance);
  if (after <= 0) {
    return known.at(after)?.height ?? 0;
  }
  const a = known[after - 1];
  const b = known[after];
  return a.height + ((distance - a.distance) / (b.distance - a.distance)) * (b.height - a.height);
}

/**
 * The ground between two distances, cut where there is water: one line of points per stretch of
 * land. A stretch next to water ends at the level of that water.
 */
export function groundParts(
  data: ProfileData,
  waters: Water[],
  from: number,
  to: number,
): Point[][] {
  const parts: Point[][] = [];
  const sorted = [...waters].sort((a, b) => a.from - b.from);
  let start = from;
  let startLevel: number | null = null;
  for (const water of [...sorted, null]) {
    const stop = water ? Math.min(water.from, to) : to;
    if (water && water.to < start) {
      continue;
    }
    if (stop > start) {
      const inside = data.heights
        .map((height, i) => ({ distance: i * data.step, height }))
        .filter(
          (point): point is Point =>
            point.height !== null && point.distance > start && point.distance < stop,
        );
      parts.push([
        { distance: start, height: startLevel ?? heightAt(data, start) },
        ...inside,
        { distance: stop, height: water && stop < to ? water.level : heightAt(data, stop) },
      ]);
    }
    if (!water || water.from >= to) {
      break;
    }
    start = Math.max(water.to, from);
    startLevel = water.level;
  }
  return parts;
}
