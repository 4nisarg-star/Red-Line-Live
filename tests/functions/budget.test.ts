import { describe, expect, it, vi } from 'vitest';
import {
  chicagoHour,
  crossedLevel,
  dailyBudget,
  dayKey,
  DEFAULT_DAILY_BUDGET,
  DEFAULT_STATION_CAP,
  heldBack,
  poolLeft,
  positionsFloor,
  readHistory,
  readUsage,
  reserve,
  stationCap,
  stationFloor,
  type Protection,
} from '../../netlify/lib/budget.mts';
import { MemoryStore } from './memoryStore';

const noon = new Date('2026-12-18T18:00:00Z'); // 12:00 in Chicago

describe('daily budget', () => {
  it('counts each call by endpoint and refuses once the budget is spent', async () => {
    const store = new MemoryStore();
    expect(await reserve('arrivals', 3, { store, now: noon })).toMatchObject({ ok: true, used: 1 });
    expect(await reserve('positions', 3, { store, now: noon })).toMatchObject({ ok: true, used: 2 });
    expect(await reserve('arrivals', 3, { store, now: noon })).toMatchObject({ ok: true, used: 3 });

    expect(await reserve('arrivals', 3, { store, now: noon })).toEqual({ ok: false, used: 3, reason: 'budget' });
    // A refused call is not counted in the total, so a flood of refusals can't inflate it.
    expect(await readUsage(store, noon)).toMatchObject({ day: '2026-12-18', total: 3, arrivals: 2, positions: 1 });
  });

  it('notes refused calls separately', async () => {
    const store = new MemoryStore();
    await reserve('positions', 1, { store, now: noon });
    await reserve('positions', 1, { store, now: noon });
    await reserve('positions', 1, { store, now: noon });
    expect(await readUsage(store, noon)).toMatchObject({ total: 1, refused: 2 });
  });

  it('records which hour and which station each call belongs to', async () => {
    const store = new MemoryStore();
    const nineAm = new Date('2026-12-18T15:00:00Z');
    await reserve('arrivals', 100, { store, now: noon, station: '40340' });
    await reserve('arrivals', 100, { store, now: noon, station: '40340' });
    await reserve('arrivals', 100, { store, now: nineAm, station: '40900' });
    await reserve('positions', 100, { store, now: noon });

    const u = await readUsage(store, noon);
    expect(u.hours[12]).toBe(3);
    expect(u.hours[9]).toBe(1);
    expect(u.hours.reduce((a, b) => a + b, 0)).toBe(4);
    expect(u.stations).toEqual({ '40340': 2, '40900': 1 }); // positions have no station
  });

  it('starts a fresh count on a new Chicago day', async () => {
    const store = new MemoryStore();
    await reserve('arrivals', 1, { store, now: noon });
    expect((await reserve('arrivals', 1, { store, now: noon })).ok).toBe(false);

    const tomorrow = new Date('2026-12-19T18:00:00Z');
    expect(await reserve('arrivals', 1, { store, now: tomorrow })).toMatchObject({ ok: true, used: 1 });
  });

  it('rolls over at midnight in Chicago, not at midnight UTC', () => {
    expect(dayKey(new Date('2026-12-19T05:30:00Z'))).toBe('2026-12-18'); // 11:30pm in Chicago
    expect(dayKey(new Date('2026-12-19T06:30:00Z'))).toBe('2026-12-19'); // 12:30am in Chicago
    expect(chicagoHour(new Date('2026-12-19T05:30:00Z'))).toBe(23);
    expect(chicagoHour(new Date('2026-12-19T06:30:00Z'))).toBe(0);
  });

  it('does not lose counts when two instances write at once', async () => {
    const store = new MemoryStore();
    const results = await Promise.all(Array.from({ length: 4 }, () => reserve('positions', 100, { store, now: noon })));
    expect(results.every((r) => r.ok)).toBe(true);
    // Every call that said ok was really counted, never silently overwritten.
    const counted = results.filter((r) => r.ok && r.used != null).length;
    expect((await readUsage(store, noon)).total).toBe(counted);
  });

  it('lets the call through when the counter is down', async () => {
    const store = new MemoryStore();
    store.broken = true;
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await reserve('arrivals', 5, { store, now: noon })).toEqual({ ok: true, used: null });
    log.mockRestore();
  });

  it('reads the budget from the environment and ignores nonsense', () => {
    expect(dailyBudget('25000')).toBe(25000);
    expect(dailyBudget('abc')).toBe(DEFAULT_DAILY_BUDGET);
    expect(dailyBudget('-5')).toBe(DEFAULT_DAILY_BUDGET);
    expect(dailyBudget(undefined)).toBe(DEFAULT_DAILY_BUDGET);
  });
});

describe('guaranteed shares', () => {
  // A budget of 100 with four stations: each is guaranteed 10 calls, positions 20, and 40 are a shared pool.
  const ids = ['a', 'b', 'c', 'd'];
  const share: Protection = { stations: ids, stationShare: 0.4, positionsShare: 0.2, stationCap: 1000 };
  const arrivals = (store: MemoryStore, station: string, protect = share) =>
    reserve('arrivals', 100, { store, now: noon, station, protect });
  const positions = (store: MemoryStore) => reserve('positions', 100, { store, now: noon, protect: share });
  const times = async <T>(n: number, f: () => Promise<T>) => {
    const out: T[] = [];
    for (let i = 0; i < n; i++) out.push(await f());
    return out;
  };

  it('works out the same guaranteed share for every station', () => {
    expect(stationFloor(100, share)).toBe(10);
    expect(positionsFloor(100, share)).toBe(20);
    const fresh = { positions: 0, stations: {}, total: 0 };
    expect(heldBack(fresh, 100, share)).toBe(60);
    expect(poolLeft(fresh, 100, share)).toBe(40);
  });

  it('shares 40,000 calls as 363 for each of the 33 stations, 8,000 for positions and the rest as a pool', () => {
    const real: Protection = { stations: Array.from({ length: 33 }, (_, i) => String(i)), stationShare: 0.3, positionsShare: 0.2, stationCap: 4320 };
    const fresh = { positions: 0, stations: {}, total: 0 };
    expect(stationFloor(DEFAULT_DAILY_BUDGET, real)).toBe(363);
    expect(positionsFloor(DEFAULT_DAILY_BUDGET, real)).toBe(8000);
    expect(heldBack(fresh, DEFAULT_DAILY_BUDGET, real)).toBe(33 * 363 + 8000);
    expect(poolLeft(fresh, DEFAULT_DAILY_BUDGET, real)).toBe(DEFAULT_DAILY_BUDGET - 33 * 363 - 8000);
  });

  it('lets one busy station use the pool, then turns it away while the others keep their own share', async () => {
    const store = new MemoryStore();
    // Station a uses its 10 guaranteed calls, then all 40 in the pool.
    for (const r of await times(50, () => arrivals(store, 'a'))) expect(r.ok).toBe(true);
    expect(await arrivals(store, 'a')).toMatchObject({ ok: false, reason: 'pool', used: 50, first: true });

    // The others still get theirs, as does the positions feed...
    for (const id of ['b', 'c', 'd']) for (const r of await times(10, () => arrivals(store, id))) expect(r.ok).toBe(true);
    for (const r of await times(20, () => positions(store))) expect(r.ok).toBe(true);
    // ...and nothing past that, since the whole budget is now spent.
    expect(await arrivals(store, 'b')).toMatchObject({ ok: false, reason: 'budget', used: 100 });
    expect(await positions(store)).toMatchObject({ ok: false, reason: 'budget' });
  });

  it('turns a station away once it is past its share and only guaranteed calls are left', async () => {
    const store = new MemoryStore();
    await times(50, () => arrivals(store, 'a'));
    await times(10, () => arrivals(store, 'b')); // b has used its own 10
    expect(await arrivals(store, 'b')).toMatchObject({ ok: false, reason: 'pool' });
    // c has used none of its 10, so it is not turned away.
    expect((await arrivals(store, 'c')).ok).toBe(true);
  });

  it('treats every station the same: no favourites', async () => {
    // The same busy day for each station on its own: the same calls get through, and it is stopped at the same one.
    const day = async (id: string) => {
      const store = new MemoryStore();
      return (await times(60, () => arrivals(store, id))).map((r) => (r.ok ? 'ok' : r.reason));
    };
    const first = await day('a');
    for (const id of ['b', 'c', 'd']) expect(await day(id)).toEqual(first);
    expect(first.filter((r) => r === 'ok')).toHaveLength(50); // 10 guaranteed plus the 40 in the pool
    expect(first[50]).toBe('pool');
  });

  it('keeps unused guaranteed calls free, and frees them as they are used', async () => {
    const store = new MemoryStore();
    await times(50, () => arrivals(store, 'a'));
    const u = await readUsage(store, noon);
    expect(heldBack(u, 100, share)).toBe(50); // b, c, d: 30, positions: 20
    expect(poolLeft(u, 100, share)).toBe(0);
    await times(10, () => arrivals(store, 'b'));
    const after = await readUsage(store, noon);
    expect(heldBack(after, 100, share)).toBe(40);
    expect(poolLeft(after, 100, share)).toBe(0); // the pool did not grow: b's calls came out of b's own share
  });

  it('gives positions calls past their share the same footing as any station past its own', async () => {
    const store = new MemoryStore();
    for (const r of await times(60, () => positions(store))) expect(r.ok).toBe(true); // 20 guaranteed, 40 from the pool
    expect(await positions(store)).toMatchObject({ ok: false, reason: 'pool' });
    expect((await arrivals(store, 'a')).ok).toBe(true); // stations still have theirs
  });

  it('caps what one station can use, whichever station it is', async () => {
    const store = new MemoryStore();
    const capped: Protection = { ...share, stationCap: 12 };
    for (const r of await times(12, () => arrivals(store, 'a', capped))) expect(r.ok).toBe(true);
    expect(await arrivals(store, 'a', capped)).toMatchObject({ ok: false, reason: 'station' });
    expect((await arrivals(store, 'b', capped)).ok).toBe(true);
    // The cap is the same for every station, so d is stopped at the same call.
    for (const r of await times(12, () => arrivals(store, 'd', capped))) expect(r.ok).toBe(true);
    expect(await arrivals(store, 'd', capped)).toMatchObject({ ok: false, reason: 'station' });
  });

  it('does not count a station cap as the pool running out', async () => {
    const store = new MemoryStore();
    const capped: Protection = { ...share, stationCap: 1 };
    await arrivals(store, 'a', capped);
    await arrivals(store, 'a', capped);
    expect((await readUsage(store, noon)).poolSpent).toBe(false);
  });

  it('says so on exactly one refusal, the first one that finds the pool spent', async () => {
    const store = new MemoryStore();
    await times(50, () => arrivals(store, 'a'));
    const refusals = await times(3, () => arrivals(store, 'a'));
    expect(refusals.map((r) => !r.ok && r.first)).toEqual([true, undefined, undefined]);
    expect((await readUsage(store, noon)).poolSpent).toBe(true);
  });

  it('says so once even when many refusals arrive together', async () => {
    const store = new MemoryStore();
    await times(50, () => arrivals(store, 'a'));
    const results = await Promise.all(Array.from({ length: 6 }, () => arrivals(store, 'a')));
    expect(results.filter((r) => !r.ok && r.first)).toHaveLength(1);
  });

  it('starts the next Chicago day with every share unused', async () => {
    const store = new MemoryStore();
    await times(51, () => arrivals(store, 'a'));
    const tomorrow = new Date('2026-12-19T18:00:00Z');
    expect((await reserve('arrivals', 100, { store, now: tomorrow, station: 'a', protect: share })).ok).toBe(true);
  });

  it('treats every call alike when no shares are given', async () => {
    const store = new MemoryStore();
    for (let i = 0; i < 100; i++) expect((await reserve('arrivals', 100, { store, now: noon, station: 'a' })).ok).toBe(true);
  });

  it('reads the station cap from the environment and ignores nonsense', () => {
    expect(stationCap('2000')).toBe(2000);
    expect(stationCap('0')).toBe(DEFAULT_STATION_CAP);
    expect(stationCap('lots')).toBe(DEFAULT_STATION_CAP);
    expect(stationCap(undefined)).toBe(DEFAULT_STATION_CAP);
  });
});

describe('alert levels', () => {
  it('names a level only on the call that crosses it', () => {
    expect(crossedLevel(19_998, 19_999, 40_000)).toBeUndefined();
    expect(crossedLevel(19_999, 20_000, 40_000)).toBe(50);
    expect(crossedLevel(20_000, 20_001, 40_000)).toBeUndefined();
    expect(crossedLevel(31_999, 32_000, 40_000)).toBe(80);
    expect(crossedLevel(39_999, 40_000, 40_000)).toBe(100);
  });

  it('reports the highest level when a tiny budget crosses several at once', () => {
    expect(crossedLevel(0, 1, 1)).toBe(100);
    expect(crossedLevel(1, 2, 2)).toBe(100);
  });

  it('raises each level exactly once over a full day of calls', async () => {
    const store = new MemoryStore();
    const levels: number[] = [];
    for (let i = 0; i < 12; i++) {
      const r = await reserve('positions', 10, { store, now: noon });
      if (r.ok && r.crossed) levels.push(r.crossed);
    }
    expect(levels).toEqual([50, 80, 100]);
  });

  it('raises each level once even when calls arrive at the same moment', async () => {
    const store = new MemoryStore();
    const results = await Promise.all(Array.from({ length: 4 }, () => reserve('positions', 4, { store, now: noon })));
    const levels = results.flatMap((r) => (r.ok && r.crossed ? [r.crossed] : []));
    // Whatever order the writes land in, no level is announced twice.
    expect(new Set(levels).size).toBe(levels.length);
  });
});

describe('history', () => {
  it('lists the most recent days first and honours the limit', async () => {
    const store = new MemoryStore();
    for (const d of ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']) {
      await reserve('positions', 100, { store, now: new Date(`${d}T18:00:00Z`) });
    }
    const all = await readHistory(store, 14);
    expect(all.map((u) => u.day)).toEqual(['2026-12-17', '2026-12-16', '2026-12-15', '2026-12-14']);
    expect((await readHistory(store, 2)).map((u) => u.day)).toEqual(['2026-12-17', '2026-12-16']);
  });

  it('reads a day saved before hours and stations were tracked', async () => {
    const store = new MemoryStore();
    await store.setJSON('day/2026-12-01', { day: '2026-12-01', total: 7, arrivals: 4, positions: 3 });
    const [old] = await readHistory(store, 5);
    expect(old).toMatchObject({ day: '2026-12-01', total: 7, refused: 0, stations: {} });
    expect(old.hours).toHaveLength(24);
  });
});
