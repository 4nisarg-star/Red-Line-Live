/**
 * The feel of the station list: one fractional position that a finger, wheel or key moves, and a loose,
 * springy pull toward the nearest station once it is let go.
 *
 * Positions are station indexes (0 is Howard). Nothing here touches the screen, so the feel can be tuned
 * and tested on its own.
 */

/**
 * How the list settles. Stiffness is low so the pull toward a stop is soft rather than a click, and the
 * damping is chosen per throw by `settleSpring`, so it runs a little past the stop and eases back.
 */
export const LOOSE_STIFFNESS = 150;
/** Settling against either end of the line: firmer. */
export const EDGE_STIFFNESS = 230;
/** Following the wheel while it is still turning: heavy and smooth, so notches blend into one glide. */
export const FOLLOW = { stiffness: 120, damping: 21 } as const;
/** Opening onto a station, or being sent to one by a key or a tap: no bounce, it just arrives. */
export const GLIDE = { stiffness: 120, damping: 22 } as const;

/** How far ahead of where it is going, in seconds of its current speed, a flung list is thrown. */
export const FLING_S = 0.32;
/** Stations of travel per wheel notch of about a hundred pixels, when a station is about as tall. */
export const WHEEL_GAIN = 0.95;

/**
 * A drag past either end stretches like rubber: it follows the finger at first, then less and less, and
 * never gets further than `give` stations beyond the end.
 */
export function rubber(p: number, last: number, give = 1.4): number {
  const stretch = (over: number) => (1 - 1 / ((over * 0.55) / give + 1)) * give;
  if (p < 0) return -stretch(-p);
  if (p > last) return last + stretch(p - last);
  return p;
}

export interface Sample {
  /** Milliseconds */
  t: number;
  /** Position in stations */
  p: number;
}

/**
 * How fast the position was moving at the moment of release, in stations a second. It looks at the last
 * hundred milliseconds only, and counts a finger that stopped before lifting as stopped.
 */
export function releaseVelocity(samples: Sample[], now: number): number {
  const recent = samples.filter((s) => now - s.t <= 100);
  if (recent.length < 2) return 0;
  const a = recent[0];
  const b = recent[recent.length - 1];
  if (now - b.t > 80 || b.t - a.t < 8) return 0;
  return ((b.p - a.p) / (b.t - a.t)) * 1000;
}

export interface Rest {
  /** The station it will come to rest on */
  target: number;
  /** It was thrown past an end, so it should use the firmer spring there */
  edge: boolean;
}

/** Where a list let go at `pos` with speed `v` ends up: thrown ahead a little, then pulled to the nearest station. */
export function restFor(pos: number, v: number, last: number): Rest {
  const thrown = pos + v * FLING_S;
  return { target: Math.max(0, Math.min(last, Math.round(thrown))), edge: thrown < -0.25 || thrown > last + 0.25 };
}

/**
 * The spring for coming to rest `travel` stations from where it was let go. A fixed spring overshoots by a
 * fixed share of the distance, so a long throw would swing a hundred pixels past its stop. This asks for the
 * rebound instead: a tenth of the distance on a short move, but never more than a third of a station, so
 * a nudge has a visible give and a hard throw only a small, soft one.
 */
export function settleSpring(travel: number, edge: boolean): { stiffness: number; damping: number } {
  const stiffness = edge ? EDGE_STIFFNESS : LOOSE_STIFFNESS;
  const d = Math.max(Math.abs(travel), 0.05);
  // A throw also arrives with speed, which adds to the swing, so ask for a little less than the target.
  const share = Math.min(0.075, 0.26 / d);
  const ln = Math.log(share);
  const zeta = -ln / Math.sqrt(Math.PI * Math.PI + ln * ln);
  return { stiffness, damping: 2 * zeta * Math.sqrt(stiffness) };
}
