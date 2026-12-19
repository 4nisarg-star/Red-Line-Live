import { describe, expect, it } from 'vitest';
import { LAST } from './line';
import { CRUISE_SPEED, MAX_SPEED, forward, observe, reckon, type Observation, type Track } from './glide';

const obs = (over: Partial<Observation> = {}): Observation => ({ run: '801', direction: 'south', delayed: false, at: 5.2, ...over });
const S = 1000;
const first = (o: Observation, t = 0): Track => observe(undefined, o, t).track;

describe('observe', () => {
  it('shows a train that has just appeared right where it is', () => {
    const r = observe(undefined, obs(), 0);
    expect(r.jump).toBe(true);
    expect(reckon(r.track, 0)).toBe(5.2);
  });

  it('sets a new train that is between stations off at the typical speed, and no further than the next station', () => {
    const r = observe(undefined, obs(), 0).track;
    expect(r.v).toBeCloseTo(CRUISE_SPEED, 12);
    expect(reckon(r, 10 * S)).toBeCloseTo(5.2 + 10 * S * CRUISE_SPEED, 9);
    expect(reckon(r, 600 * S)).toBe(6);
    const n = observe(undefined, obs({ direction: 'north' }), 0).track;
    expect(reckon(n, 600 * S)).toBe(5);
  });

  it('does not set off a new train that is standing at a platform', () => {
    const r = observe(undefined, obs({ at: 6.02 }), 0).track;
    expect(r.v).toBe(0);
    expect(reckon(r, 60 * S)).toBeCloseTo(6.02, 9);
  });

  it('replaces the guessed speed with the measured one rather than averaging the two', () => {
    const a = first(obs({ at: 5.2 }));
    const b = observe(a, obs({ at: 5.26 }), 12 * S).track;
    expect(b.v).toBeCloseTo(0.06 / (12 * S), 12);
    // ... but the next measurement is blended into it
    const c = observe(b, obs({ at: 5.46 }), 24 * S).track;
    expect(c.v).toBeCloseTo(0.5 * b.v + 0.5 * (0.2 / (12 * S)), 12);
  });

  it('keeps a train that is standing still at a platform where it is', () => {
    const a = first(obs({ at: 6 }));
    const b = observe(a, obs({ at: 6 }), 12 * S).track;
    expect(reckon(b, 12 * S)).toBe(6);
    expect(reckon(b, 24 * S)).toBe(6);
  });

  it('works out a speed from two different positions and carries on at it', () => {
    const a = first(obs({ at: 5.2 }));
    const { track: b, jump } = observe(a, obs({ at: 5.4 }), 12 * S);
    expect(jump).toBe(false);
    // 0.2 stations in 12s
    expect(b.v).toBeCloseTo(0.2 / (12 * S), 9);
    expect(reckon(b, 12 * S)).toBeCloseTo(5.4, 6);
    expect(reckon(b, 24 * S)).toBeCloseTo(5.6, 2);
  });

  it('moves continuously: the position at every moment lies on one straight line between updates', () => {
    const a = first(obs({ at: 5.2 }));
    const b = observe(a, obs({ at: 5.35 }), 10 * S).track;
    const p = [10, 11, 12, 13].map((s) => reckon(b, s * S));
    const steps = [p[1] - p[0], p[2] - p[1], p[3] - p[2]];
    expect(steps[0]).toBeGreaterThan(0);
    expect(steps[1]).toBeCloseTo(steps[0], 9);
    expect(steps[2]).toBeCloseTo(steps[0], 9);
  });

  it('holds a train at the next station instead of running past it', () => {
    const a = first(obs({ at: 5.5 }));
    const b = observe(a, obs({ at: 5.7 }), 12 * S).track;
    const c = observe(b, obs({ at: 5.9 }), 24 * S).track;
    expect(reckon(c, 24 * S)).toBeCloseTo(5.9, 6);
    expect(reckon(c, 300 * S)).toBe(6);
  });

  it('holds a northbound train at the next station going north', () => {
    const a = first(obs({ direction: 'north', at: 5.3 }));
    const b = observe(a, obs({ direction: 'north', at: 5.1 }), 12 * S).track;
    expect(b.v).toBeLessThan(0);
    expect(reckon(b, 300 * S)).toBe(5);
  });

  it('lets a train leave the platform it is standing at', () => {
    const a = first(obs({ at: 6 }));
    const b = observe(a, obs({ at: 6.15 }), 12 * S).track;
    expect(reckon(b, 24 * S)).toBeGreaterThan(6.15);
    expect(reckon(b, 600 * S)).toBeLessThanOrEqual(7);
  });

  it('never carries a train backward, even if the feed disagrees', () => {
    const a = first(obs({ at: 5.5 }));
    const b = observe(a, obs({ at: 5.3 }), 12 * S).track;
    expect(b.v).toBe(0);
    expect(reckon(b, 24 * S)).toBeGreaterThanOrEqual(5.3);
  });

  it('caps the speed at what a train can do', () => {
    const a = first(obs({ at: 5.1 }));
    const b = observe(a, obs({ at: 7.1 }), 2 * S).track;
    expect(b.v).toBeLessThanOrEqual(MAX_SPEED + 1e-12);
  });

  it('shows a train that turns round, or restarts far away, at once', () => {
    const a = first(obs({ at: 5.2 }));
    expect(observe(a, obs({ direction: 'north', at: 5.2 }), 12 * S).jump).toBe(true);
    expect(observe(a, obs({ at: 12 }), 12 * S).jump).toBe(true);
  });

  it('stays on the line', () => {
    const a = first(obs({ direction: 'south', at: LAST - 0.1 }));
    const b = observe(a, obs({ direction: 'south', at: LAST - 0.02 }), 12 * S).track;
    expect(reckon(b, 600 * S)).toBeLessThanOrEqual(LAST);
    const c = first(obs({ direction: 'north', at: 0.1 }));
    const d = observe(c, obs({ direction: 'north', at: 0.02 }), 12 * S).track;
    expect(reckon(d, 600 * S)).toBeGreaterThanOrEqual(0);
  });
});

describe('forward', () => {
  it('lets the dot go on in the direction of travel', () => {
    expect(forward(5, 5.1, 'south')).toBe(5.1);
    expect(forward(5, 4.9, 'north')).toBe(4.9);
  });

  it('keeps the dot where it is rather than reversing it', () => {
    expect(forward(5, 4.9, 'south')).toBe(5);
    expect(forward(5, 5.1, 'north')).toBe(5);
  });
});
