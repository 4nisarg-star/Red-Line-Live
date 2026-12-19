import type { Pt, Shape } from './shape';
import type { Direction } from './types';

export interface Placed extends Pt {
  /** Which way the train points on screen, in degrees (0 is toward +x) */
  deg: number;
}

/**
 * Where a train is drawn: on the track at a fractional station index, pushed sideways into its own
 * lane (so the two directions run side by side like the real double track) and turned to follow the
 * track. The lane is measured square to the track, not along a fixed screen axis, so it stays a steady
 * distance away through the bends.
 */
export function placeOn(shape: Shape, at: number, direction: Direction, lane: number): Placed {
  const p = shape.at(at);
  const t = shape.tangent(at);
  const vertical = shape.axis === 'v';
  // The sideways direction: east on the upright map, down on the sideways one. North trains take the other side.
  const nx = vertical ? t.y : -t.y;
  const ny = vertical ? -t.x : t.x;
  const off = direction === 'north' ? -lane : lane;
  return {
    x: p.x + nx * off,
    y: p.y + ny * off,
    deg: (Math.atan2(t.y, t.x) * 180) / Math.PI + (direction === 'north' ? 180 : 0),
  };
}
