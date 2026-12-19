import { describe, expect, it } from 'vitest';
import { placeOn } from './place';
import { buildShape } from './shape';

const v = buildShape('v', 230, 700, { padAlong: 18, padAcross: 24, maxSpread: 120 });
const h = buildShape('h', 350, 84, { padAlong: 6, padAcross: 8, maxSpread: 64 });

describe('placeOn', () => {
  it('keeps each train a steady lane-width from the track, square to it', () => {
    for (const shape of [v, h]) {
      for (const f of [2, 9.5, 17, 26]) {
        const on = shape.at(f);
        const t = shape.tangent(f);
        for (const dir of ['north', 'south'] as const) {
          const p = placeOn(shape, f, dir, 7);
          expect(Math.hypot(p.x - on.x, p.y - on.y)).toBeCloseTo(7, 6);
          // no push along the track
          expect((p.x - on.x) * t.x + (p.y - on.y) * t.y).toBeCloseTo(0, 6);
        }
      }
    }
  });

  it('puts the two directions on opposite sides of the track', () => {
    for (const shape of [v, h]) {
      const on = shape.at(12);
      const n = placeOn(shape, 12, 'north', 7);
      const s = placeOn(shape, 12, 'south', 7);
      expect(n.x - on.x).toBeCloseTo(-(s.x - on.x), 6);
      expect(n.y - on.y).toBeCloseTo(-(s.y - on.y), 6);
    }
  });

  it('puts southbound trains east of the track on the upright map and below it on the sideways one', () => {
    expect(placeOn(v, 12, 'south', 7).x).toBeGreaterThan(v.at(12).x);
    expect(placeOn(h, 12, 'south', 7).y).toBeGreaterThan(h.at(12).y);
  });

  it('turns each train to follow the track the way it is going', () => {
    const norm = (d: number) => ((d % 360) + 360) % 360;
    // On a straight stretch of the upright map south is down the page (90 degrees) and north is up (270)
    expect(Math.abs(norm(placeOn(v, 25, 'south', 7).deg) - 90)).toBeLessThan(25);
    expect(Math.abs(norm(placeOn(v, 25, 'north', 7).deg) - 270)).toBeLessThan(25);
    // On the sideways map south is to the right (0) and north is to the left (180)
    const s = norm(placeOn(h, 25, 'south', 7).deg);
    expect(Math.min(s, 360 - s)).toBeLessThan(25);
    expect(Math.abs(norm(placeOn(h, 25, 'north', 7).deg) - 180)).toBeLessThan(25);
  });
});
