import { describe, expect, it } from 'vitest';
import { minutesUntil, parseChicagoTime } from './time';

describe('parseChicagoTime', () => {
  it('treats CTA timestamps as Chicago time in winter (CST, UTC-6)', () => {
    expect(parseChicagoTime('2026-12-17T18:30:00')).toBe(Date.UTC(2026, 11, 18, 0, 30, 0));
  });

  it('treats CTA timestamps as Chicago time in summer (CDT, UTC-5)', () => {
    expect(parseChicagoTime('2026-07-01T12:00:00')).toBe(Date.UTC(2026, 6, 1, 17, 0, 0));
  });

  it('handles the spring-forward boundary', () => {
    // 2026-03-08 03:30 local is CDT (UTC-5) because clocks jumped at 02:00.
    expect(parseChicagoTime('2026-03-08T03:30:00')).toBe(Date.UTC(2026, 2, 8, 8, 30, 0));
  });

  it('returns null for missing or malformed input', () => {
    expect(parseChicagoTime(undefined)).toBeNull();
    expect(parseChicagoTime('soon')).toBeNull();
  });
});

describe('minutesUntil', () => {
  it('rounds to the nearest minute and never goes negative', () => {
    expect(minutesUntil(10 * 60000 + 20000, 0)).toBe(10);
    expect(minutesUntil(10 * 60000 + 40000, 0)).toBe(11);
    expect(minutesUntil(0, 5 * 60000)).toBe(0);
  });
});
