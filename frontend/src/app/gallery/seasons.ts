import { Photo } from '../photos';

export interface Season {
  name: string;
  photos: Photo[];
}

/** Groups photos by season, keeping their order. */
export function bySeason(photos: Photo[]): Season[] {
  const seasons = new Map<string, Photo[]>();
  for (const photo of photos) {
    const name = seasonName(photo.date);
    seasons.set(name, [...(seasons.get(name) ?? []), photo]);
  }
  return Array.from(seasons, ([name, group]) => ({ name, photos: group }));
}

export type SeasonOfYear = 'Lente' | 'Zomer' | 'Herfst' | 'Winter';

/** Which season of the year a date is in, whatever the year; undefined without a date. */
export function seasonOfYear(date: string | null): SeasonOfYear | undefined {
  if (!date) {
    return undefined;
  }
  const month = Number(date.split('-')[1]);
  if (month >= 3 && month <= 5) {
    return 'Lente';
  }
  if (month >= 6 && month <= 8) {
    return 'Zomer';
  }
  return month >= 9 && month <= 11 ? 'Herfst' : 'Winter';
}

function seasonName(date: string | null): string {
  if (!date) {
    return 'Zonder datum';
  }
  const [year, month] = date.split('-').map(Number);
  // Whole months, as meteorologists count them. December starts the winter of two years.
  if (month === 12) {
    return `Winter ${year}/${year + 1}`;
  }
  if (month <= 2) {
    return `Winter ${year - 1}/${year}`;
  }
  return `${['Lente', 'Zomer', 'Herfst'][Math.floor(month / 3) - 1]} ${year}`;
}
