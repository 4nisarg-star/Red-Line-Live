import { LAST } from './line';
import { placeOn } from './place';
import type { Shape } from './shape';
import type { Direction } from './types';

/** How long a train's tail is, in pixels. The stylesheet fades it out over the same distance. */
export const TRAIL_PX = 54;

const SAMPLES = 8;
/** How finely a track is measured, in steps per station */
const STEPS = 16;

/** The distance in pixels along the track from Howard to each of a run of evenly spaced station indexes. */
const tables = new WeakMap<Shape, Float64Array>();
function lengthTable(shape: Shape): Float64Array {
  let t = tables.get(shape);
  if (!t) {
    t = new Float64Array(LAST * STEPS + 1);
    let prev = shape.at(0);
    for (let i = 1; i < t.length; i++) {
      const p = shape.at(i / STEPS);
      t[i] = t[i - 1] + Math.hypot(p.x - prev.x, p.y - prev.y);
      prev = p;
    }
    tables.set(shape, t);
  }
  return t;
}

/** How far along the track, in pixels, a station index is */
function distanceAt(t: Float64Array, f: number): number {
  const x = Math.min(LAST, Math.max(0, f)) * STEPS;
  const i = Math.min(t.length - 2, Math.floor(x));
  return t[i] + (t[i + 1] - t[i]) * (x - i);
}

/** The station index that lies a given distance along the track, the other way round */
function indexAt(t: Float64Array, d: number): number {
  const goal = Math.min(t[t.length - 1], Math.max(0, d));
  let lo = 0;
  let hi = t.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= goal) lo = mid;
    else hi = mid;
  }
  const span = t[hi] - t[lo];
  return (lo + (span > 0 ? (goal - t[lo]) / span : 0)) / STEPS;
}

/**
 * The tail of a train, as an SVG path that runs back along the track from the train, in a frame where the
 * train is at the origin and facing +x (so the tail runs toward -x). It follows the bends of the track
 * and sits in the train's own lane, which a straight streak would not. It is `lenPx` long measured along
 * the track, however unevenly the stations are spaced there, and is cut short where the line ends.
 *
 * `head` is where the train is drawn and `at` the station index it is drawn at.
 */
export function trailPath(
  shape: Shape,
  head: { x: number; y: number; deg: number },
  at: number,
  direction: Direction,
  lane: number,
  lenPx: number,
): string {
  const behind = direction === 'south' ? -1 : 1;
  const table = lengthTable(shape);
  const here = distanceAt(table, at);

  const rad = (head.deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  let d = 'M0 0';
  for (let k = 1; k <= SAMPLES; k++) {
    const f = indexAt(table, here + (behind * lenPx * k) / SAMPLES);
    const p = placeOn(shape, f, direction, lane);
    const dx = p.x - head.x;
    const dy = p.y - head.y;
    // Turn the offset by minus the train's heading, so the train faces +x
    d += `L${(dx * cos + dy * sin).toFixed(1)} ${(-dx * sin + dy * cos).toFixed(1)}`;
  }
  return d;
}
