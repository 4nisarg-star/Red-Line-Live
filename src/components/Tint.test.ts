import { describe, expect, it } from 'vitest';
import { tintColor } from './Tint';

describe('tintColor', () => {
  it('is plain white at full brightness and no warmth, so nothing changes', () => {
    expect(tintColor(1, 0)).toEqual([255, 255, 255]);
  });

  it('dims every channel evenly when only brightness changes', () => {
    const [r, g, b] = tintColor(0.5, 0);
    expect(r).toBe(g);
    expect(g).toBe(b);
    expect(r).toBeLessThan(255);
  });

  it('takes blue out faster than green, and leaves red alone, when warmth rises', () => {
    const [r, g, b] = tintColor(1, 1);
    expect(r).toBe(255);
    expect(g).toBeLessThan(255);
    expect(b).toBeLessThan(g);
  });

  it('never goes darker than the floor, so the controls can always be seen', () => {
    expect(tintColor(0, 0)[0]).toBe(Math.round(255 * 0.2));
    expect(tintColor(5, 5)).toEqual(tintColor(1, 1));
  });
});
