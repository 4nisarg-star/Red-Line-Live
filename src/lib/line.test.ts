import { describe, expect, it } from 'vitest';
import { STATIONS } from '../data/stations';
import {
  LAST,
  clampIndex,
  fractionalIndex,
  labelStep,
  lanePosition,
  laneTimes,
  litRange,
  liveArrivals,
  showLabel,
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

describe('litRange', () => {
  it('is a short mark while idle and a wider stretch while the zoom is open', () => {
    expect(litRange(10, true).size).toBeGreaterThan(litRange(10, false).size);
  });

  it('stays inside the line at both ends', () => {
    const top = litRange(0, true);
    const bottom = litRange(LAST, true);
    expect(top.start).toBe(0);
    expect(bottom.start + bottom.size).toBeCloseTo(100, 6);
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

describe('lanePosition', () => {
  const now = 0;
  it('maps time to the station onto a 0 to 1 lane and clamps it', () => {
    expect(lanePosition(10 * 60000, now)).toBeCloseTo(0.5, 6);
    expect(lanePosition(-5 * 60000, now)).toBeCloseTo(0.02, 6);
    expect(lanePosition(90 * 60000, now)).toBeCloseTo(0.98, 6);
  });
});

describe('station labels', () => {
  it('shows every label when there is room and thins them out when there is not', () => {
    expect(labelStep(700)).toBe(1);
    expect(labelStep(300)).toBeGreaterThan(1);
    expect(labelStep(0)).toBe(1);
  });

  it('always shows the focused and selected stations and clears their neighbours', () => {
    const step = 3;
    expect(showLabel(10, step, 10, 4)).toBe(true);
    expect(showLabel(4, step, 10, 4)).toBe(true);
    expect(showLabel(11, step, 10, 4)).toBe(false);
    expect(showLabel(9, step, 10, 4)).toBe(false);
    expect(showLabel(18, step, 10, 4)).toBe(true);
    expect(showLabel(19, step, 10, 4)).toBe(false);
  });
});

describe('clampIndex', () => {
  it('keeps an index on the line', () => {
    expect(clampIndex(-3)).toBe(0);
    expect(clampIndex(LAST + 4)).toBe(LAST);
    expect(clampIndex(5)).toBe(5);
  });
});
