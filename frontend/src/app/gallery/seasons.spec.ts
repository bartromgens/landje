import { testPhoto } from '../testing';
import { bySeason } from './seasons';

describe('bySeason', () => {
  it.each([
    ['2026-03-01', 'Lente 2026'],
    ['2026-05-31', 'Lente 2026'],
    ['2026-06-01', 'Zomer 2026'],
    ['2026-08-31', 'Zomer 2026'],
    ['2026-09-01', 'Herfst 2026'],
    ['2026-11-30', 'Herfst 2026'],
    ['2026-12-01', 'Winter 2026/2027'],
    ['2027-02-28', 'Winter 2026/2027'],
    [null, 'Zonder datum'],
  ])('puts %s in %s', (date, name) => {
    expect(bySeason([testPhoto('a', date)])[0].name).toBe(name);
  });

  it('groups photos and keeps their order', () => {
    const seasons = bySeason([
      testPhoto('a', '2026-07-02'),
      testPhoto('b', '2026-06-01'),
      testPhoto('c', '2025-07-01'),
    ]);
    expect(seasons.map((season) => [season.name, season.photos.map((p) => p.id)])).toEqual([
      ['Zomer 2026', ['a', 'b']],
      ['Zomer 2025', ['c']],
    ]);
  });
});
