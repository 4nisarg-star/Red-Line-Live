import { describe, expect, it } from 'vitest';
import { LAST } from './line';
import { placeOn } from './place';
import { buildShape } from './shape';
import { trailPath } from './trail';

const v = buildShape('v', 230, 700, { padAlong: 18, padAcross: 24, maxSpread: 120 });
const h = buildShape('h', 350, 84, { padAlong: 6, padAcross: 8, maxSpread: 64 });

const points = (d: string) => [...d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => ({ x: +m[1], y: +m[2] }));

describe('trailPath', () => {
  for (const [name, shape] of [['upright', v], ['sideways', h]] as const) {
    for (const dir of ['north', 'south'] as const) {
      it(`starts at the train and runs back from it, ${dir}bound on the ${name} map`, () => {
        const head = placeOn(shape, 20, dir, 6);
        const pts = points(trailPath(shape, head, 20, dir, 6, 40));
        expect(pts[0]).toEqual({ x: 0, y: 0 });
        // behind the train means toward -x once the train is turned to face +x, and about the length asked for
        const end = pts[pts.length - 1];
        expect(end.x).toBeLessThan(-20);
        // a bend makes the straight-line distance a little shorter than the 40 along the track
        expect(Math.hypot(end.x, end.y)).toBeGreaterThan(25);
        expect(Math.hypot(end.x, end.y)).toBeLessThan(42);
        for (let i = 1; i < pts.length; i++) expect(pts[i].x).toBeLessThan(pts[i - 1].x + 0.5);
      });
    }
  }

  it('stays in the train lane rather than cutting across the track', () => {
    const head = placeOn(v, 12, 'south', 6);
    const pts = points(trailPath(v, head, 12, 'south', 6, 40));
    // on a near-straight stretch the tail hardly leaves the line the train faces along
    expect(Math.max(...pts.map((p) => Math.abs(p.y)))).toBeLessThan(10);
  });

  it('stops where the line ends', () => {
    const head = placeOn(v, 0.1, 'north', 6);
    const north = points(trailPath(v, head, 0.1, 'north', 6, 40));
    expect(north.length).toBeGreaterThan(2);
    const head2 = placeOn(v, LAST, 'south', 6);
    const south = points(trailPath(v, head2, LAST, 'south', 6, 40));
    expect(south[south.length - 1].x).toBeLessThan(0);
  });
});
