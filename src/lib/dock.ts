import { clampIndex } from './line';
import { indexAtKm, kmAtIndex } from './shape';
import type { Arrival, Direction } from './types';

/** How fast the dock map assumes a train travels, in kilometres a minute. Only sets how far away a dot sits. */
export const DOCK_KM_PER_MIN = 0.7;
/** How many trains each way the dock map shows. */
export const DOCK_PER_DIRECTION = 2;

export interface DockDot {
  id: string;
  direction: Direction;
  delayed: boolean;
  /** Fractional station index to draw it at */
  at: number;
  /** 0 to 1. Dots fade in at the edge of the map, and out a little after they pass the station. */
  opacity: number;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/**
 * Where the next trains each way are on the close-up map, worked out from their arrival times: a train
 * that is five minutes away sits five minutes of track from the station, so it reaches the station just
 * as the number reaches zero. Northbound trains come up from the south, southbound ones down from the north.
 */
export function dockDots(arrivals: Arrival[] | null | undefined, sel: number, now: number, halfKm: number): DockDot[] {
  if (!arrivals) return [];
  const selKm = kmAtIndex(clampIndex(sel));
  const dots: DockDot[] = [];

  for (const direction of ['north', 'south'] as const) {
    const sign = direction === 'north' ? 1 : -1;
    for (const a of arrivals.filter((x) => x.direction === direction).slice(0, DOCK_PER_DIRECTION)) {
      const minutes = (a.etaMs - now) / 60000;
      const away = minutes * DOCK_KM_PER_MIN;
      // Fade in over the outer fifth of the map, and fade out over the half minute after it has passed through.
      const edge = clamp01((halfKm - Math.abs(away)) / (halfKm * 0.2));
      const gone = minutes < 0 ? clamp01(1 + minutes / 0.5) : 1;
      dots.push({
        id: a.id,
        direction,
        delayed: a.delayed,
        at: indexAtKm(selKm + sign * away),
        opacity: Math.min(edge, gone),
      });
    }
  }
  return dots;
}
