import { describe, expect, it } from 'vitest';
import { STATIONS } from '../data/stations';
import { LAST } from './line';
import { BEND_KM, LINE_KM, buildShape, buildWindow, indexAtKm, kmAtIndex } from './shape';

const box = { padAlong: 18, padAcross: 24, maxSpread: 120 };

describe('buildShape', () => {
  const v = buildShape('v', 230, 700, box);
  const h = buildShape('h', 350, 84, { padAlong: 6, padAcross: 8, maxSpread: 64 });

  it('runs Howard to 95th along the long axis, and keeps stations in order', () => {
    for (let i = 1; i <= LAST; i++) {
      expect(v.stations[i].y).toBeGreaterThan(v.stations[i - 1].y);
      expect(h.stations[i].x).toBeGreaterThan(h.stations[i - 1].x);
    }
    expect(v.stations[0].y).toBeCloseTo(box.padAlong, 6);
    expect(v.stations[LAST].y).toBeCloseTo(700 - box.padAlong, 6);
  });

  it('spaces stations by their real distance, not evenly', () => {
    const gaps = v.stations.slice(1).map((p, i) => p.y - v.stations[i].y);
    expect(Math.max(...gaps)).toBeGreaterThan(Math.min(...gaps) * 1.5);
  });

  it('keeps the bend inside its room, and bends west to east like the real track', () => {
    const xs = v.stations.map((p) => p.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(box.maxSpread + 1e-6);
    expect(v.stations[LAST].x).toBeGreaterThan(v.stations[0].x);
    // on the sideways map east points up
    expect(h.stations[LAST].y).toBeLessThan(h.stations[0].y);
    const ys = h.stations.map((p) => p.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(64 + 1e-6);
  });

  it('is never wider than true scale allows', () => {
    const scale = (700 - 2 * box.padAlong) / LINE_KM;
    const xs = v.stations.map((p) => p.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(BEND_KM * scale * 1.7 + 1e-6);
  });

  it('passes through each station, and places a fractional index between its neighbours', () => {
    STATIONS.forEach((_, i) => {
      const p = v.at(i);
      expect(p.x).toBeCloseTo(v.stations[i].x, 6);
      expect(p.y).toBeCloseTo(v.stations[i].y, 6);
    });
    const mid = v.at(7.5);
    expect(mid.y).toBeGreaterThan(v.stations[7].y);
    expect(mid.y).toBeLessThan(v.stations[8].y);
    expect(v.at(-3).y).toBeCloseTo(v.stations[0].y, 6);
    expect(v.at(99).y).toBeCloseTo(v.stations[LAST].y, 6);
  });

  it('measures how far along the track an index is', () => {
    expect(v.arc(0)).toBe(0);
    expect(v.arc(LAST)).toBeCloseTo(1, 6);
    expect(v.arc(10)).toBeLessThan(v.arc(11));
  });

  it('finds the station nearest a tap along the line', () => {
    expect(v.nearest(100, -50)).toBe(0);
    expect(v.nearest(100, 9999)).toBe(LAST);
    expect(v.nearest(0, v.stations[12].y + 2)).toBe(12);
    expect(h.nearest(h.stations[20].x - 1, 0)).toBe(20);
  });
});

describe('buildWindow', () => {
  it('puts the chosen station at the centre of the box', () => {
    for (const i of [0, 7, 20, LAST]) {
      const v = buildWindow('v', 240, 700, i, 8);
      expect(v.stations[i].x).toBeCloseTo(120, 6);
      expect(v.stations[i].y).toBeCloseTo(350, 6);
      const h = buildWindow('h', 350, 120, i, 8);
      expect(h.stations[i].x).toBeCloseTo(175, 6);
      expect(h.stations[i].y).toBeCloseTo(60, 6);
    }
  });

  it('is at true scale along the line: the box spans twice the half-distance', () => {
    const v = buildWindow('v', 240, 700, 7, 8);
    const km = kmAtIndex(8) - kmAtIndex(7);
    expect(v.stations[8].y - v.stations[7].y).toBeCloseTo(km * (700 / 16), 6);
  });

  it('keeps the nearby track inside the box sideways', () => {
    const v = buildWindow('v', 240, 700, 14, 8);
    for (const p of v.stations) {
      if (Math.abs(p.y - 350) <= 350) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(240);
      }
    }
  });
});

describe('kmAtIndex and indexAtKm', () => {
  it('are inverses, and clamp at the ends of the line', () => {
    for (const f of [0, 3.25, 12.5, 20.9, LAST]) expect(indexAtKm(kmAtIndex(f))).toBeCloseTo(f, 6);
    expect(indexAtKm(-5)).toBe(0);
    expect(indexAtKm(999)).toBe(LAST);
    expect(kmAtIndex(LAST)).toBeCloseTo(LINE_KM, 6);
  });
});

describe('project and tangent', () => {
  const shapes = {
    'a whole-line upright map': buildShape('v', 230, 700, box),
    'a whole-line sideways map': buildShape('h', 350, 84, { padAlong: 6, padAcross: 8, maxSpread: 64 }),
    'an upright close-up': buildWindow('v', 240, 700, 14, 8),
    'a sideways close-up': buildWindow('h', 350, 120, 14, 8),
  };

  for (const [name, shape] of Object.entries(shapes)) {
    it(`puts every station's real latitude and longitude on that station, on ${name}`, () => {
      for (const i of [0, 4, 10, 14, 20, 27, LAST]) {
        const p = shape.project(STATIONS[i].lat, STATIONS[i].lon);
        expect(p.x).toBeCloseTo(shape.stations[i].x, 0);
        expect(p.y).toBeCloseTo(shape.stations[i].y, 0);
      }
    });

    it(`has a unit tangent that points from Howard toward 95th, on ${name}`, () => {
      const long = shape.axis === 'v' ? 'y' : 'x';
      for (const f of [0, 1.5, 9, 14.5, 22, 30, LAST]) {
        const t = shape.tangent(f);
        expect(Math.hypot(t.x, t.y)).toBeCloseTo(1, 6);
        expect(t[long]).toBeGreaterThan(0);
      }
    });
  }
});
