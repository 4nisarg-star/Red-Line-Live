const chicago = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Offset (ms) between Chicago wall-clock time and UTC at a given instant. */
function chicagoOffset(utcMs: number): number {
  const parts = Object.fromEntries(chicago.formatToParts(new Date(utcMs)).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour) % 24,
    Number(parts.minute),
    Number(parts.second),
  );
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/**
 * The CTA API returns Chicago local time with no zone, e.g. "2026-12-17T18:31:21".
 * Parsing that with `new Date()` is only right when the device is in Chicago,
 * so convert it to a true epoch regardless of where the phone is.
 */
export function parseChicagoTime(value?: string | null): number | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
  if (!m) return null;
  const naive = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
  let guess = naive - chicagoOffset(naive);
  guess = naive - chicagoOffset(guess); // second pass settles DST boundaries
  return guess;
}

export function minutesUntil(etaMs: number, now: number): number {
  return Math.max(0, Math.round((etaMs - now) / 60000));
}

export function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatClockSeconds(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
}
