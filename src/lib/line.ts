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
 * The lit stretch of the map, as fractional station indices. It is a short mark while idle and
 * widens to cover the stretch of stations the zoomed view is showing.
 */
export function litSpan(focus: number, open: boolean): { from: number; to: number } {
  const half = open ? 2.3 : 0.45;
  return { from: Math.max(0, focus - half), to: Math.min(LAST, focus + half) };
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

/** How many stations either side of the one being browsed keep their name on the map. */
export const LABEL_REACH = 3;

/**
 * Vertical places for the names beside the map. A name sits level with its station, except that the
 * ones around the station being browsed are pushed apart (outward from it) so they never overlap.
 */
export function spreadLabels(ys: number[], focus: number, reach: number, gap: number): number[] {
  const out = ys.slice();
  for (let k = 1; k <= reach; k++) {
    const up = focus - k;
    const down = focus + k;
    if (up >= 0) out[up] = Math.min(ys[up], out[up + 1] - gap);
    if (down < ys.length) out[down] = Math.max(ys[down], out[down - 1] + gap);
  }
  return out;
}
