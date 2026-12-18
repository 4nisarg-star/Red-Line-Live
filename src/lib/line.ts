import { STATIONS } from '../data/stations';
import { minutesUntil } from './time';
import type { Arrival, Direction, Train } from './types';

/** Index of the last station (95th/Dan Ryan). Howard is 0. */
export const LAST = STATIONS.length - 1;

export const clampIndex = (i: number) => Math.max(0, Math.min(LAST, i));

/**
 * Where a latitude sits along the line, as a fractional station index
 * (0 = Howard, LAST = 95th/Dan Ryan). Used to place trains on the straight maps.
 */
export function fractionalIndex(lat: number): number {
  if (lat >= STATIONS[0].lat) return 0;
  if (lat <= STATIONS[LAST].lat) return LAST;
  for (let i = 0; i < LAST; i++) {
    const a = STATIONS[i];
    const b = STATIONS[i + 1];
    if (lat <= a.lat && lat >= b.lat) return i + (a.lat - lat) / (a.lat - b.lat);
  }
  return 0;
}

export interface TrainMark {
  run: string;
  direction: Direction;
  /** Fractional station index */
  at: number;
  delayed: boolean;
}

export function trainMarks(trains: Train[] | null | undefined): TrainMark[] {
  return (trains ?? []).map((t) => ({
    run: t.run,
    direction: t.direction,
    at: fractionalIndex(t.lat),
    delayed: t.delayed,
  }));
}

/**
 * The lit stretch of the skinny map, as percentages of its length. It is a short mark while idle
 * and widens to cover the stretch of stations the zoomed view is showing.
 */
export function litRange(focus: number, open: boolean): { start: number; size: number } {
  const half = open ? 2.3 : 0.45;
  const start = Math.max(0, ((focus - half) / LAST) * 100);
  const end = Math.min(100, ((focus + half) / LAST) * 100);
  return { start, size: end - start };
}

/** Drop trains that left more than a minute ago while the next refresh is pending. */
export function liveArrivals(arrivals: Arrival[] | null | undefined, now: number): Arrival[] {
  return (arrivals ?? []).filter((a) => a.etaMs > now - 60000);
}

export interface LaneTimes {
  /** The next train, if any */
  first: Arrival | undefined;
  /** Whole minutes to the next train */
  minutes: number | null;
  /** The next train is here or about to be (a minute or less) */
  due: boolean;
  /** Minutes to the two trains after the next one */
  then: number[];
}

export function laneTimes(arrivals: Arrival[], direction: Direction, now: number): LaneTimes {
  const mine = arrivals.filter((a) => a.direction === direction);
  const first = mine[0];
  const minutes = first ? minutesUntil(first.etaMs, now) : null;
  return {
    first,
    minutes,
    due: minutes != null && minutes <= 1,
    then: mine.slice(1, 3).map((a) => minutesUntil(a.etaMs, now)),
  };
}

/** How far ahead the dock display draws approaching trains. */
export const DOCK_WINDOW_MIN = 20;

/** Position of an approaching train along a dock lane, 0 (at the station) to 1 (a full window away). */
export function lanePosition(etaMs: number, now: number): number {
  const f = (etaMs - now) / (DOCK_WINDOW_MIN * 60000);
  return Math.max(0.02, Math.min(0.98, f));
}

/**
 * Which station labels fit on the skinny map. With plenty of room every label shows; on a short
 * screen only every nth one does, and the labels next to the highlighted stations give way to them.
 */
export function labelStep(heightPx: number, minGapPx = 16): number {
  if (heightPx <= 0) return 1;
  const spacing = heightPx / LAST;
  return Math.max(1, Math.ceil(minGapPx / spacing));
}

export function showLabel(i: number, step: number, focus: number, sel: number): boolean {
  if (i === focus || i === sel) return true;
  if (step <= 1) return true;
  if (Math.abs(i - focus) < step || Math.abs(i - sel) < step) return false;
  return i % step === 0;
}
