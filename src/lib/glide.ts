import { LAST } from './line';
import type { Direction } from './types';

/**
 * Where a train is between position updates.
 *
 * The feed reports where a train was at one moment, and only every so often. Each train keeps a smoothed
 * speed worked out from its last two different positions, and between updates it is assumed to carry on
 * at that speed, but never past the next station: a train that has stopped at a platform waits there
 * until the feed shows it leave.
 *
 * `reckon` answers "where is it now?" for any moment, so it is a continuous line that can be sampled
 * every frame. A new update shifts that line a little. Nothing here smooths the shift, because that is
 * the job of the spring that follows it (see hooks/useFleet).
 */

/** Fastest a train can move, in stations per millisecond (about two stations a minute). */
export const MAX_SPEED = 3.3e-5;
/**
 * How fast a train is assumed to go before its own speed is known: the line's average, stops included
 * (one end to the other takes about 40 minutes), in stations per millisecond. Without it, every train
 * would stand still for its first poll, then lurch when the second one arrived.
 */
export const CRUISE_SPEED = 1.3e-5;
/** Within this many stations of a platform, a train that has just appeared might be standing at it. */
const PLATFORM = 0.08;
/** A jump bigger than this many stations is a restart or a reversal, so the dot just appears there. */
const TELEPORT = 2.5;

export interface Observation {
  run: string;
  direction: Direction;
  delayed: boolean;
  /** Fractional station index from the feed */
  at: number;
}

export interface Track {
  run: string;
  direction: Direction;
  delayed: boolean;
  /** Last position that differed from the one before it, and when it was first seen */
  seenAt: number;
  seenT: number;
  /** Smoothed speed in stations per millisecond. South is positive. */
  v: number;
  /** `v` is the typical speed, a guess waiting for the first real measurement, not something observed */
  guessed: boolean;
}

const sign = (d: Direction) => (d === 'south' ? 1 : -1);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** The next station a train will reach, going the way it is heading. */
function stationAhead(at: number, dir: 1 | -1): number {
  return dir > 0 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1;
}

/** Where the train should be at time t: carried on at its speed, held back at the next station. */
export function reckon(s: Track, t: number): number {
  const dir = sign(s.direction);
  const projected = s.seenAt + s.v * (t - s.seenT);
  const limit = clamp(stationAhead(s.seenAt, dir), 0, LAST);
  const held = dir > 0 ? Math.min(projected, limit) : Math.max(projected, limit);
  // It never sits behind where it was last seen.
  return clamp(dir > 0 ? Math.max(held, s.seenAt) : Math.min(held, s.seenAt), 0, LAST);
}

/**
 * The shown position never runs backward. If a fresh update puts the train behind the dot, the dot
 * waits for the train to catch up rather than reversing.
 */
export function forward(shown: number, wanted: number, direction: Direction): number {
  return sign(direction) > 0 ? Math.max(shown, wanted) : Math.min(shown, wanted);
}

export interface Observed {
  track: Track;
  /** The train is new, turned round, or moved so far that it should appear there instead of travelling */
  jump: boolean;
}

export function observe(prev: Track | undefined, obs: Observation, t: number): Observed {
  const dir = sign(obs.direction);
  const fresh = (): Observed => {
    // Between stations it is surely moving, so set it off at the typical speed. At a platform it may be
    // standing there, so wait for the feed to show it leave.
    const atPlatform = Math.abs(obs.at - Math.round(obs.at)) < PLATFORM;
    const v = atPlatform ? 0 : dir * CRUISE_SPEED;
    return {
      track: { run: obs.run, direction: obs.direction, delayed: obs.delayed, seenAt: obs.at, seenT: t, v, guessed: v !== 0 },
      jump: true,
    };
  };

  if (!prev || prev.direction !== obs.direction) return fresh();
  if (Math.abs(obs.at - reckon(prev, t)) > TELEPORT) return fresh();

  let { seenAt, seenT, v, guessed } = prev;
  if (Math.abs(obs.at - seenAt) > 0.002) {
    const dt = Math.max(1000, t - seenT);
    let measured = (obs.at - seenAt) / dt;
    // A train only travels the way it is heading, and never faster than a train can.
    if (measured * dir < 0) measured = 0;
    measured = clamp(measured, -MAX_SPEED, MAX_SPEED);
    // The first real measurement replaces the guess; after that each one is blended into the average.
    v = v !== 0 && !guessed ? 0.5 * v + 0.5 * measured : measured;
    guessed = false;
    seenAt = obs.at;
    seenT = t;
  }
  return { track: { run: obs.run, direction: obs.direction, delayed: obs.delayed, seenAt, seenT, v, guessed }, jump: false };
}
