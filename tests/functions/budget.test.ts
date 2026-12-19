import { describe, expect, it, vi } from 'vitest';
import {
  chicagoHour,
  crossedLevel,
  dailyBudget,
  dayKey,
  DEFAULT_DAILY_BUDGET,
  readHistory,
  readUsage,
  reserve,
} from '../../netlify/lib/budget.mts';
import { MemoryStore } from './memoryStore';

const noon = new Date('2026-12-18T18:00:00Z'); // 12:00 in Chicago

describe('daily budget', () => {
  it('counts each call by endpoint and refuses once the budget is spent', async () => {
    const store = new MemoryStore();
    expect(await reserve('arrivals', 3, { store, now: noon })).toMatchObject({ ok: true, used: 1 });
    expect(await reserve('positions', 3, { store, now: noon })).toMatchObject({ ok: true, used: 2 });
    expect(await reserve('arrivals', 3, { store, now: noon })).toMatchObject({ ok: true, used: 3 });

    expect(await reserve('arrivals', 3, { store, now: noon })).toEqual({ ok: false, used: 3 });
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
