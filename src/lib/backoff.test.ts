import { describe, expect, it } from 'vitest';
import { jitter, MAX_BACKOFF_MS, nextDelay } from './backoff';

const mid = () => 0.5; // no jitter: the exact middle of the spread
const low = () => 0;
const high = () => 1;

describe('jitter', () => {
  it('stays within the spread', () => {
    expect(jitter(20000, 0.1, low)).toBe(18000);
    expect(jitter(20000, 0.1, mid)).toBe(20000);
    expect(jitter(20000, 0.1, high)).toBe(22000);
  });
});

describe('nextDelay', () => {
  it('keeps the normal interval while requests succeed', () => {
    expect(nextDelay(20000, 0, undefined, mid)).toBe(20000);
  });

  it('doubles after each failure', () => {
    expect(nextDelay(20000, 1, undefined, mid)).toBe(40000);
    expect(nextDelay(20000, 2, undefined, mid)).toBe(80000);
    expect(nextDelay(20000, 3, undefined, mid)).toBe(160000);
  });

  it('never waits longer than the cap, however long the outage', () => {
    expect(nextDelay(20000, 40, undefined, mid)).toBe(MAX_BACKOFF_MS);
    expect(nextDelay(12000, 100, undefined, mid)).toBe(MAX_BACKOFF_MS);
  });

  it('honours Retry-After when it asks for more than the backoff would', () => {
    expect(nextDelay(20000, 1, 120_000, mid)).toBe(120_000);
    expect(nextDelay(20000, 1, 5_000, mid)).toBe(40_000);
  });

  it('caps an absurd Retry-After', () => {
    expect(nextDelay(20000, 1, 24 * 3600 * 1000, mid)).toBe(MAX_BACKOFF_MS);
  });
});
