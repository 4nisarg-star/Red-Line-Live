import { describe, expect, it } from 'vitest';
import { spread } from './spread';

const flat = (g: number) => () => g;

describe('spread', () => {
  it('leaves positions that already have room exactly where they are', () => {
    expect(spread([1, 4, 9], flat(2), 0, 20)).toEqual([1, 4, 9]);
  });

  it('pushes two close positions apart, evenly', () => {
    const [a, b] = spread([5, 5.2], flat(1), 0, 20);
    expect(b - a).toBeGreaterThanOrEqual(1 - 1e-9);
    expect((a + b) / 2).toBeCloseTo(5.1, 6);
  });

  it('returns results in the order given, not sorted order', () => {
    const out = spread([9, 5.1, 5], flat(1), 0, 20);
    expect(out[0]).toBe(9);
    expect(out[2]).toBeLessThan(out[1]);
    expect(out[1] - out[2]).toBeGreaterThanOrEqual(1 - 1e-9);
  });

  it('spaces out a whole bunch', () => {
    const out = spread([5, 5.1, 5.2, 5.3], flat(1), 0, 20).sort((a, b) => a - b);
    for (let i = 1; i < out.length; i++) expect(out[i] - out[i - 1]).toBeGreaterThanOrEqual(1 - 1e-6);
  });

  it('stays inside the line', () => {
    const out = spread([0, 0.1, 0.2], flat(1), 0, 20);
    expect(Math.min(...out)).toBeGreaterThanOrEqual(0);
    const far = spread([19.8, 19.9, 20], flat(1), 0, 20);
    expect(Math.max(...far)).toBeLessThanOrEqual(20);
  });

  it('copes with nothing, and with one', () => {
    expect(spread([], flat(1), 0, 1)).toEqual([]);
    expect(spread([3], flat(1), 0, 9)).toEqual([3]);
  });

  it('uses a gap that depends on where the pair is', () => {
    const wide = (at: number) => (at > 10 ? 3 : 0.5);
    const [a, b] = spread([12, 12.5], wide, 0, 30);
    expect(b - a).toBeGreaterThanOrEqual(3 - 1e-6);
  });
});
