import { describe, expect, it } from 'vitest';
import { LAST } from './line';
import { MAX_SPEED, shownAt, stepGlide, type GlideState, type Observation } from './glide';

const obs = (over: Partial<Observation> = {}): Observation => ({ run: '801', direction: 'south', delayed: false, at: 5.2, ...over });
const S = 1000;

describe('stepGlide', () => {
  it('shows a train that has just appeared right where it is', () => {
    const s = stepGlide(undefined, obs(), 0, 12 * S);
    expect(s.to).toBe(5.2);
    expect(s.ms).toBe(0);
  });

  it('keeps a train that is not moving where it is', () => {
    const a = stepGlide(undefined, obs(), 0, 12 * S);
    const b = stepGlide(a, obs(), 12 * S, 12 * S);
    expect(b.to).toBeCloseTo(5.2, 6);
    expect(b.ms).toBe(0);
  });

  it('sends a moving train on toward where it will be, at its own speed', () => {
    const a = stepGlide(undefined, obs({ at: 5.2 }), 0, 12 * S);
    const b = stepGlide(a, obs({ at: 5.4 }), 12 * S, 12 * S);
    // 0.2 stations in 12s is about 1.7e-5 per ms, so another 12s carries it about 0.2 further
    expect(b.v).toBeCloseTo(0.2 / (12 * S), 9);
    expect(b.to).toBeCloseTo(5.6, 2);
    expect(b.ms).toBe(12 * S);
    expect(b.from).toBeCloseTo(5.2, 6);
  });

  it('holds a train at the next station instead of running past it', () => {
    const a = stepGlide(undefined, obs({ at: 5.5 }), 0, 12 * S);
    const b = stepGlide(a, obs({ at: 5.7 }), 12 * S, 12 * S);
    const c = stepGlide(b, obs({ at: 5.9 }), 24 * S, 12 * S);
    expect(c.to).toBe(6);
    // it reaches the platform sooner than the full interval, then waits there
    expect(c.ms).toBeLessThan(12 * S);
    expect(c.ms).toBeGreaterThan(0);
  });

  it('holds a northbound train at the next station going north', () => {
    const a = stepGlide(undefined, obs({ direction: 'north', at: 5.3 }), 0, 12 * S);
    const b = stepGlide(a, obs({ direction: 'north', at: 5.1 }), 12 * S, 12 * S);
    expect(b.v).toBeLessThan(0);
    expect(b.to).toBe(5);
  });

  it('lets a train leave the platform it is standing at', () => {
    const a = stepGlide(undefined, obs({ at: 6 }), 0, 12 * S);
    const b = stepGlide(a, obs({ at: 6.15 }), 12 * S, 12 * S);
    expect(b.to).toBeGreaterThan(6.15);
    expect(b.to).toBeLessThanOrEqual(7);
  });

  it('never runs a dot backward, even when the feed lags the guess', () => {
    const a = stepGlide(undefined, obs({ at: 5.2 }), 0, 12 * S);
    const b = stepGlide(a, obs({ at: 5.5 }), 12 * S, 12 * S);
    const nowShown = shownAt(b, 24 * S);
    const c = stepGlide(b, obs({ at: 5.5 }), 24 * S, 12 * S);
    expect(c.from).toBeCloseTo(nowShown, 9);
    expect(c.to).toBeGreaterThanOrEqual(nowShown - 1e-9);
  });

  it('starts the next tween from where the dot is mid-way through the last one', () => {
    const a = stepGlide(undefined, obs({ at: 5.2 }), 0, 12 * S);
    const b = stepGlide(a, obs({ at: 5.4 }), 12 * S, 12 * S);
    const c = stepGlide(b, obs({ at: 5.5 }), 18 * S, 12 * S);
    expect(c.from).toBeCloseTo(shownAt(b, 18 * S), 9);
  });

  it('caps the speed at what a train can do', () => {
    const a = stepGlide(undefined, obs({ at: 5 }), 0, 12 * S);
    const b = stepGlide(a, obs({ at: 7 }), 5 * S, 12 * S);
    expect(Math.abs(b.v)).toBeLessThanOrEqual(MAX_SPEED + 1e-12);
  });

  it('does not tween a huge jump or a reversal, it just puts the dot there', () => {
    const a = stepGlide(undefined, obs({ at: 2 }), 0, 12 * S);
    const jump = stepGlide(a, obs({ at: 12 }), 12 * S, 12 * S);
    expect(jump.to).toBe(12);
    expect(jump.ms).toBe(0);
    const turned = stepGlide(a, obs({ at: LAST, direction: 'north' }), 12 * S, 12 * S);
    expect(turned.ms).toBe(0);
    expect(turned.direction).toBe('north');
  });

  it('stays on the line at the terminals', () => {
    const a = stepGlide(undefined, obs({ at: LAST - 0.3 }), 0, 12 * S);
    const b = stepGlide(a, obs({ at: LAST - 0.1 }), 12 * S, 12 * S);
    expect(b.to).toBeLessThanOrEqual(LAST);
  });
});

describe('shownAt', () => {
  const s: GlideState = { run: '1', direction: 'south', delayed: false, seenAt: 3, seenT: 0, v: 0, from: 3, to: 4, t0: 1000, ms: 2000 };
  it('moves linearly from the start to the end of a tween and stays at the end', () => {
    expect(shownAt(s, 1000)).toBe(3);
    expect(shownAt(s, 2000)).toBeCloseTo(3.5, 9);
    expect(shownAt(s, 9000)).toBe(4);
  });
});
