import { describe, expect, it } from 'vitest';
import { STATIONS } from '../data/stations';
import {
  LAST,
  clampIndex,
  fractionalIndex,
  spreadLabels,
  laneTimes,
  litSpan,
  liveArrivals,
  trainMarks,
} from './line';
import type { Arrival, Train } from './types';

const arrival = (over: Partial<Arrival>): Arrival => ({
  id: 'a',
  run: '801',
  destination: 'Howard',
  direction: 'north',
  etaMs: 0,
  approaching: false,
  delayed: false,
  scheduled: false,
  fault: false,
  ...over,
});

describe('fractionalIndex', () => {
  it('puts a train exactly on a station at that station index', () => {
    STATIONS.forEach((s, i) => expect(fractionalIndex(s.lat)).toBeCloseTo(i, 6));
  });

  it('interpolates between two stations by latitude', () => {
    const mid = (STATIONS[7].lat + STATIONS[8].lat) / 2;
    expect(fractionalIndex(mid)).toBeCloseTo(7.5, 6);
  });

  it('clamps trains past either terminal', () => {
    expect(fractionalIndex(STATIONS[0].lat + 1)).toBe(0);
    expect(fractionalIndex(STATIONS[LAST].lat - 1)).toBe(LAST);
  });
});

describe('trainMarks', () => {
  it('turns positions into map marks and tolerates no data', () => {
    const t: Train = {
      run: '812',
      destination: 'Howard',
      direction: 'north',
      lat: STATIONS[7].lat,
      lon: STATIONS[7].lon,
      nextStation: 'Bryn Mawr',
      nextStationId: STATIONS[6].id,
      approaching: false,
      delayed: true,
    };
    expect(trainMarks([t])).toEqual([{ run: '812', direction: 'north', at: expect.closeTo(7, 6), delayed: true }]);
    expect(trainMarks(null)).toEqual([]);
  });
});

describe('litSpan', () => {
  it('is a short mark while idle and a wider stretch while the zoom is open', () => {
    const idle = litSpan(10, false);
    const open = litSpan(10, true);
    expect(open.to - open.from).toBeGreaterThan(idle.to - idle.from);
  });

  it('stays centred on the station and inside the line at both ends', () => {
    const mid = litSpan(10, true);
    expect((mid.from + mid.to) / 2).toBeCloseTo(10, 6);
    expect(litSpan(0, true).from).toBe(0);
    expect(litSpan(LAST, true).to).toBe(LAST);
  });
});

describe('liveArrivals and laneTimes', () => {
  const now = 1_000_000;
  const min = 60000;
  const list = [
    arrival({ id: 'gone', etaMs: now - 2 * min }),
    arrival({ id: 'n1', etaMs: now + 6 * min }),
    arrival({ id: 's1', direction: 'south', etaMs: now + 4 * min }),
    arrival({ id: 'n2', etaMs: now + 13 * min }),
    arrival({ id: 'n3', etaMs: now + 21 * min }),
    arrival({ id: 'n4', etaMs: now + 29 * min }),
  ];

  it('drops trains that left more than a minute ago', () => {
    expect(liveArrivals(list, now).map((a) => a.id)).not.toContain('gone');
    expect(liveArrivals(null, now)).toEqual([]);
  });

  it('gives the next train and the two after it, per direction', () => {
    const north = laneTimes(liveArrivals(list, now), 'north', now);
    expect(north.minutes).toBe(6);
    expect(north.then).toEqual([13, 21]);
    expect(north.due).toBe(false);

    const south = laneTimes(liveArrivals(list, now), 'south', now);
    expect(south.minutes).toBe(4);
    expect(south.then).toEqual([]);
  });

  it('calls a train due at a minute or less, and reports no train as null', () => {
    const soon = laneTimes([arrival({ etaMs: now + 40000 })], 'north', now);
    expect(soon.due).toBe(true);
    const none = laneTimes([], 'north', now);
    expect(none.minutes).toBeNull();
    expect(none.due).toBe(false);
  });
});

describe('clampIndex', () => {
  it('keeps an index on the line', () => {
    expect(clampIndex(-3)).toBe(0);
    expect(clampIndex(LAST + 4)).toBe(LAST);
    expect(clampIndex(5)).toBe(5);
  });
});

describe('spreadLabels', () => {
  it('leaves well-spaced names level with their stations', () => {
    expect(spreadLabels([0, 40, 80, 120, 160], 2, 2, 15)).toEqual([0, 40, 80, 120, 160]);
  });

  it('pushes crowded neighbours apart, outward from the focused station', () => {
    const out = spreadLabels([100, 107, 114, 121, 128, 135, 142], 3, 3, 15);
    expect(out[3]).toBe(121);
    for (let i = 1; i < out.length; i++) expect(out[i] - out[i - 1]).toBeGreaterThanOrEqual(15 - 1e-9);
    expect(out[2]).toBe(106);
    expect(out[4]).toBe(136);
  });

  it('keeps names beyond the reach where their stations are', () => {
    const out = spreadLabels([0, 5, 10, 15, 20, 25, 30], 3, 1, 15);
    expect(out[0]).toBe(0);
    expect(out[6]).toBe(30);
  });
});
