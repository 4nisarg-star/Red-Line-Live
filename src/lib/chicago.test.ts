import { describe, expect, it } from 'vitest';
import { CHICAGO, backdropPaths, type Tier } from './chicago';

const inChicago = ([lat, lon]: [number, number]) => lat > 41.6 && lat < 42.2 && lon > -88 && lon < -87.4;

describe('CHICAGO', () => {
  it('holds every street tier and the river, all of them inside Chicago', () => {
    for (const tier of ['c1', 'c2', 'c3', 'riv'] as Tier[]) {
      expect(CHICAGO.streets[tier].length).toBeGreaterThan(0);
      for (const line of CHICAGO.streets[tier]) {
        expect(line.length).toBeGreaterThanOrEqual(2);
        for (const pt of line) expect(inChicago(pt)).toBe(true);
      }
    }
  });

  it('has the heavier tiers sparser than the lighter ones', () => {
    const count = (t: Tier) => CHICAGO.streets[t].reduce((n, l) => n + l.length, 0);
    expect(count('c1')).toBeLessThan(count('c3'));
  });

  it('has a shoreline that runs north to south along the lake, east of the city', () => {
    const { shore } = CHICAGO;
    expect(shore.length).toBeGreaterThan(100);
    // the shore runs on a little past the city at both ends, so it gets a wider box than the streets
    expect(shore.every(([lat, lon]) => lat > 41.6 && lat < 42.2 && lon > -88 && lon < -87.2)).toBe(true);
    expect(shore[0][0]).toBeGreaterThan(shore[shore.length - 1][0]);
    // Lake Shore Drive is well west of the water's edge at the Loop, so the shore is east of -87.6
    const loop = shore.reduce((best, p) => (Math.abs(p[0] - 41.88) < Math.abs(best[0] - 41.88) ? p : best));
    expect(loop[1]).toBeGreaterThan(-87.63);
  });
});

describe('backdropPaths', () => {
  // A trivial map: longitude is x, latitude is y, 1000 px per degree
  const project = (lat: number, lon: number) => ({ x: (lon + 87.7) * 1000, y: (42.1 - lat) * 1000 });

  it('draws only the tiers it is asked for', () => {
    const p = backdropPaths(project, 400, 400, ['c1']);
    expect(p.c1.startsWith('M')).toBe(true);
    expect(p.c2).toBe('');
    expect(p.c3).toBe('');
    expect(p.riv).toBe('');
  });

  it('closes the lake round the far side of the water', () => {
    const p = backdropPaths(project, 400, 400, []);
    expect(p.lake.startsWith('M')).toBe(true);
    expect(p.lake.endsWith('Z')).toBe(true);
  });

  it('leaves out streets that are wholly outside the box', () => {
    const farAway = backdropPaths((lat, lon) => ({ x: (lon + 87.7) * 1000 + 50000, y: (42.1 - lat) * 1000 }), 400, 400, ['c1', 'c2', 'c3', 'riv']);
    expect(farAway.c1 + farAway.c2 + farAway.c3 + farAway.riv).toBe('');
  });
});
