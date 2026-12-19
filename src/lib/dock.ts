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

/** The next trains each way that the close-up map draws. */
export function dockPicks(arrivals: Arrival[] | null | undefined): Arrival[] {
  if (!arrivals) return [];
  return (['north', 'south'] as const).flatMap((direction) => arrivals.filter((x) => x.direction === direction).slice(0, DOCK_PER_DIRECTION));
}

/**
 * Where one train is on the close-up map, worked out from its arrival time: a train that is five minutes
 * away sits five minutes of track from the station, so it reaches the station just as the number reaches
 * zero. Northbound trains come up from the south, southbound ones down from the north. It is a plain
 * function of the clock, so it can be asked again every frame.
 */
export function dockPosition(a: Arrival, sel: number, now: number, halfKm: number): { at: number; opacity: number } {
  const selKm = kmAtIndex(clampIndex(sel));
  const sign = a.direction === 'north' ? 1 : -1;
  const minutes = (a.etaMs - now) / 60000;
  const away = minutes * DOCK_KM_PER_MIN;
  // Fade in over the outer fifth of the map, and fade out over the half minute after it has passed through.
  const edge = clamp01((halfKm - Math.abs(away)) / (halfKm * 0.2));
  const gone = minutes < 0 ? clamp01(1 + minutes / 0.5) : 1;
  return { at: indexAtKm(selKm + sign * away), opacity: Math.min(edge, gone) };
}

/** The dots for the close-up map at one moment. */
export function dockDots(arrivals: Arrival[] | null | undefined, sel: number, now: number, halfKm: number): DockDot[] {
  return dockPicks(arrivals).map((a) => ({ id: a.id, direction: a.direction, delayed: a.delayed, ...dockPosition(a, sel, now, halfKm) }));
}
