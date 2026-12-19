/** The longest a failing poll will wait between tries. */
export const MAX_BACKOFF_MS = 5 * 60_000;

/** A request that fails is never retried sooner than this, however many tabs flip visible at once. */
export const MIN_GAP_MS = 5_000;

/**
 * Spreads a delay by up to `spread` either way, so a room of devices that started together
 * don't all ask at the same instant forever.
 */
export const jitter = (ms: number, spread = 0.1, rand: () => number = Math.random): number =>
  Math.round(ms * (1 - spread + rand() * spread * 2));

/**
 * How long to wait before the next poll.
 *
 * While requests succeed this is the normal interval. After each failure the wait doubles, up to
 * MAX_BACKOFF_MS, and never goes below the `Retry-After` the server asked for. That is what keeps a
 * phone on a bad connection, or a dock left open overnight while the API is down or its daily budget
 * is spent, from retrying every few seconds for hours.
 */
export function nextDelay(
  intervalMs: number,
  failures: number,
  retryAfterMs?: number,
  rand: () => number = Math.random,
): number {
  if (failures <= 0) return jitter(intervalMs, 0.1, rand);
  const doubled = Math.min(intervalMs * 2 ** Math.min(failures, 8), MAX_BACKOFF_MS);
  const asked = Math.min(retryAfterMs ?? 0, MAX_BACKOFF_MS);
  return jitter(Math.max(doubled, asked), 0.1, rand);
}
