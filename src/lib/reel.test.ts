import { describe, expect, it } from 'vitest';
import { FLING_S, releaseVelocity, restFor, rubber, settleSpring } from './reel';

describe('rubber', () => {
  it('leaves positions inside the line alone', () => {
    expect(rubber(0, 38)).toBe(0);
    expect(rubber(12.4, 38)).toBe(12.4);
    expect(rubber(38, 38)).toBe(38);
  });

  it('stretches past either end, always less than the finger moved, and never past its give', () => {
    let prev = 0;
    for (let over = 0.1; over <= 20; over += 0.1) {
      const shown = rubber(38 + over, 38) - 38;
      expect(shown).toBeGreaterThan(prev);
      expect(shown).toBeLessThan(over);
      expect(shown).toBeLessThan(1.4);
      prev = shown;
    }
  });

  it('is the same at the start of the line, mirrored', () => {
    expect(rubber(-0.7, 38)).toBeCloseTo(-(rubber(38.7, 38) - 38), 9);
  });
});

describe('releaseVelocity', () => {
  it('reads the speed of the last hundred milliseconds, in stations a second', () => {
    const now = 1000;
    const s = [
      { t: 800, p: 0 },
      { t: 920, p: 0.6 },
      { t: 960, p: 0.9 },
      { t: 990, p: 1.1 },
    ];
    // 0.5 stations from t=920 to t=990 is about 7 a second
    expect(releaseVelocity(s, now)).toBeCloseTo((1.1 - 0.6) / 0.07, 3);
  });

  it('is zero for a finger that stopped before it lifted', () => {
    expect(
      releaseVelocity(
        [
          { t: 400, p: 0 },
          { t: 450, p: 2 },
        ],
        1000,
      ),
    ).toBe(0);
  });

  it('is zero with too little to go on', () => {
    expect(releaseVelocity([], 100)).toBe(0);
    expect(releaseVelocity([{ t: 90, p: 3 }], 100)).toBe(0);
  });

  it('is negative when moving toward Howard', () => {
    const s = [
      { t: 920, p: 5 },
      { t: 990, p: 4.5 },
    ];
    expect(releaseVelocity(s, 1000)).toBeLessThan(0);
  });
});

describe('restFor', () => {
  it('lets a slow release fall to the nearest station', () => {
    expect(restFor(7.4, 0, 38).target).toBe(7);
    expect(restFor(7.6, 0, 38).target).toBe(8);
  });

  it('throws a fast one ahead in the way it was going', () => {
    const r = restFor(10, 10, 38);
    expect(r.target).toBe(Math.round(10 + 10 * FLING_S));
    expect(restFor(10, -10, 38).target).toBe(Math.round(10 - 10 * FLING_S));
  });

  it('stops on the last station when thrown past the end, and says so', () => {
    const r = restFor(36, 20, 38);
    expect(r.target).toBe(38);
    expect(r.edge).toBe(true);
    expect(restFor(1, -20, 38)).toEqual({ target: 0, edge: true });
  });

  it('is not an edge release when it lands inside the line', () => {
    expect(restFor(20, 3, 38).edge).toBe(false);
  });
});

describe('settleSpring', () => {
  const zeta = (s: { stiffness: number; damping: number }) => s.damping / (2 * Math.sqrt(s.stiffness));

  it('is always underdamped, so there is a rebound, and never wildly so', () => {
    for (const d of [0.05, 0.4, 1, 3, 10, 25, 38]) {
      for (const edge of [false, true]) {
        const z = zeta(settleSpring(d, edge));
        expect(z).toBeGreaterThan(0.45);
        expect(z).toBeLessThan(0.95);
      }
    }
  });

  it('damps a long throw more than a short one, so the swing past the stop stays small', () => {
    expect(zeta(settleSpring(20, false))).toBeGreaterThan(zeta(settleSpring(1, false)));
  });

  it('is firmer against the end of the line', () => {
    expect(settleSpring(3, true).stiffness).toBeGreaterThan(settleSpring(3, false).stiffness);
  });
});
