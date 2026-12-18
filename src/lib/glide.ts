import { LAST } from './line';
import type { Direction } from './types';

/**
 * Smooth train motion between position updates.
 *
 * The feed reports where a train was at one moment, and only every so often. To make a dot travel
 * rather than jump, each train keeps a smoothed speed worked out from its last two different positions.
 * For the next interval the dot is sent on toward where it should be by then, but never past the next
 * station: a train that has stopped at a platform waits there until the feed shows it leave.
 * The browser does the actual tween with a linear CSS transition, so a fast train moves quickly and
 * a train held at a station stays put.
 */

/** Fastest a train can move, in stations per millisecond (about two stations a minute). */
export const MAX_SPEED = 3.3e-5;
/** A jump bigger than this many stations is a restart or a reversal, so the dot just appears there. */
const TELEPORT = 2.5;

export interface Observation {
  run: string;
  direction: Direction;
  delayed: boolean;
  /** Fractional station index from the feed */
  at: number;
}

export interface GlideState {
  run: string;
  direction: Direction;
  delayed: boolean;
  /** Last position that differed from the one before it, and when it was first seen */
  seenAt: number;
  seenT: number;
  /** Smoothed speed in stations per millisecond. South is positive. */
  v: number;
  /** The tween now under way */
  from: number;
  to: number;
  t0: number;
  ms: number;
}

const sign = (d: Direction) => (d === 'south' ? 1 : -1);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Where the dot is at time t, matching the linear transition the browser runs. */
export function shownAt(s: GlideState, t: number): number {
  if (s.ms <= 0) return s.to;
  return s.from + (s.to - s.from) * clamp((t - s.t0) / s.ms, 0, 1);
}

/** The next station a train will reach, going the way it is heading. */
function stationAhead(at: number, dir: 1 | -1): number {
  return dir > 0 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1;
}

export function stepGlide(prev: GlideState | undefined, obs: Observation, t: number, interval: number): GlideState {
  const dir = sign(obs.direction);
  const fresh = (): GlideState => ({
    run: obs.run,
    direction: obs.direction,
    delayed: obs.delayed,
    seenAt: obs.at,
    seenT: t,
    v: 0,
    from: obs.at,
    to: obs.at,
    t0: t,
    ms: 0,
  });

  if (!prev || prev.direction !== obs.direction) return fresh();

  const shown = shownAt(prev, t);
  if (Math.abs(obs.at - shown) > TELEPORT) return fresh();

  let { seenAt, seenT, v } = prev;
  if (Math.abs(obs.at - seenAt) > 0.002) {
    const dt = Math.max(1000, t - seenT);
    let measured = (obs.at - seenAt) / dt;
    // A train only travels the way it is heading, and never faster than a train can.
    if (measured * dir < 0) measured = 0;
    measured = clamp(measured, -MAX_SPEED, MAX_SPEED);
    v = v !== 0 ? 0.5 * v + 0.5 * measured : measured;
    seenAt = obs.at;
    seenT = t;
  }

  // Where the train should be when the next update is due, held back at the next station.
  const projected = seenAt + v * (t + interval - seenT);
  const limit = clamp(stationAhead(seenAt, dir), 0, LAST);
  let to = dir > 0 ? Math.min(projected, limit) : Math.max(projected, limit);
  const clamped = to === limit && projected !== limit;
  // The dot never runs backward to meet a position that is behind it.
  to = dir > 0 ? Math.max(to, shown) : Math.min(to, shown);
  to = clamp(to, 0, LAST);

  const distance = Math.abs(to - shown);
  let ms = distance < 0.002 ? 0 : interval;
  // Held back at a station: arrive at the train's own speed, then wait.
  if (ms > 0 && clamped && Math.abs(v) > 0) ms = Math.min(interval, distance / Math.abs(v));

  return { run: obs.run, direction: obs.direction, delayed: obs.delayed, seenAt, seenT, v, from: shown, to, t0: t, ms };
}
