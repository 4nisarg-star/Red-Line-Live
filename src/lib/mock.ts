import { NORTH_TERMINAL, SOUTH_TERMINAL, nextStationFor, pointAtLat, stationById } from '../data/stations';
import type { Arrival, Train } from './types';

/**
 * Deterministic simulation of the Red Line, used for demo mode and local dev.
 * Trains shuttle end to end on an 80 minute round trip, so positions and
 * arrival predictions always agree with each other.
 */
const TRAINS = 9;
const ONE_WAY_MIN = 40;
const CYCLE_MIN = ONE_WAY_MIN * 2;
const MIN = 60000;

const span = NORTH_TERMINAL.lat - SOUTH_TERMINAL.lat;
const fractionOf = (lat: number) => (NORTH_TERMINAL.lat - lat) / span;

interface SimTrain {
  run: string;
  /** minutes into the 80 minute cycle */
  phase: number;
  delayed: boolean;
}

function simulate(now: number): SimTrain[] {
  const minutes = now / MIN;
  return Array.from({ length: TRAINS }, (_, k) => ({
    run: String(802 + k * 13),
    phase: (((minutes + (k * CYCLE_MIN) / TRAINS) % CYCLE_MIN) + CYCLE_MIN) % CYCLE_MIN,
    delayed: k === 4,
  }));
}

export function mockArrivals(mapid: string, now: number): Arrival[] {
  const station = stationById.get(mapid);
  if (!station) return [];
  const f = fractionOf(station.lat);
  const result: Arrival[] = [];

  for (const t of simulate(now)) {
    const southAt = f * ONE_WAY_MIN;
    const northAt = ONE_WAY_MIN + (1 - f) * ONE_WAY_MIN;
    const eta = (at: number) => (((at - t.phase) % CYCLE_MIN) + CYCLE_MIN) % CYCLE_MIN;

    const options: Array<['north' | 'south', number]> = [];
    if (f < 0.999) options.push(['south', eta(southAt)]);
    if (f > 0.001) options.push(['north', eta(northAt)]);

    for (const [direction, minutes] of options) {
      if (minutes > 28) continue;
      result.push({
        id: `${t.run}-${direction}`,
        run: t.run,
        destination: direction === 'south' ? SOUTH_TERMINAL.name : NORTH_TERMINAL.name,
        direction,
        etaMs: now + minutes * MIN,
        approaching: minutes <= 1,
        delayed: t.delayed,
        scheduled: false,
        fault: false,
      });
    }
  }
  return result.sort((a, b) => a.etaMs - b.etaMs);
}

export function mockPositions(now: number): Train[] {
  return simulate(now).map((t) => {
    const southbound = t.phase < ONE_WAY_MIN;
    const direction = southbound ? 'south' : 'north';
    const s = southbound ? t.phase / ONE_WAY_MIN : 1 - (t.phase - ONE_WAY_MIN) / ONE_WAY_MIN;
    const { lat, lon } = pointAtLat(NORTH_TERMINAL.lat - s * span);
    const next = nextStationFor(lat, direction);
    return {
      run: t.run,
      destination: southbound ? SOUTH_TERMINAL.name : NORTH_TERMINAL.name,
      direction,
      lat,
      lon,
      nextStation: next.name,
      nextStationId: next.id,
      approaching: false,
      delayed: t.delayed,
    };
  });
}
