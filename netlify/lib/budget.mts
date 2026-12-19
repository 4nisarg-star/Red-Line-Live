import { getStore } from '@netlify/blobs';

/**
 * A daily counter for calls that actually reach the CTA API.
 *
 * Only cache misses run the function, so this counts real upstream calls, not page views. The count lives in
 * Netlify Blobs so every function instance shares it. A Blobs entry has an ETag, and a write that names the
 * ETag it read fails if someone else wrote in between, so two instances can't silently overwrite each other.
 *
 * The counter is a safety net, not a gate the app depends on: if Blobs is unavailable the call goes ahead
 * (fail open) and the CDN cache, the station whitelist and CTA's own cap still bound the damage.
 *
 * Part of the budget is shared out in advance (see `Protection`): every station gets the same guaranteed number
 * of calls a day, and the train positions get their own. Whatever is left is a shared pool, first come first
 * served. That way a few busy or abusive stations can't leave the rest with nothing, and no station is favoured.
 */

export type Endpoint = 'arrivals' | 'positions';

export interface Usage {
  day: string;
  total: number;
  arrivals: number;
  positions: number;
  /** Calls turned away after the budget was spent. Not part of `total`. */
  refused: number;
  /** Calls that reached CTA in each Chicago hour of the day. Index 0 is midnight to 1am. */
  hours: number[];
  /** Arrivals calls by station id. Positions are one call for the whole line, so they have no station. */
  stations: Record<string, number>;
  /** True once a call was turned away because the shared pool ran out, with guaranteed calls still held for others. */
  poolSpent: boolean;
}

/** The slice of a Blobs store this module uses. The real store satisfies it; tests pass a fake. */
export interface UsageStore {
  getWithMetadata(key: string, options: { type: 'json' }): Promise<{ data: unknown; etag?: string } | null>;
  setJSON(
    key: string,
    value: unknown,
    options?: { onlyIfMatch?: string; onlyIfNew?: boolean },
  ): Promise<{ modified: boolean }>;
  list(options: { prefix: string }): Promise<{ blobs: { key: string }[] }>;
}

/** The real Blobs store, typed so the build fails if the library ever stops matching `UsageStore`. */
export const defaultStore = (): UsageStore => getStore('cta-usage');

/**
 * CTA's pages disagree on the daily limit per key (one says 50,000, another 100,000), so the default sits at
 * 80% of the lower figure. Raise it with CTA_DAILY_BUDGET once you know your key's real limit.
 */
export const DEFAULT_DAILY_BUDGET = 40_000;

/** Past this share of the budget the function stretches its cache lifetime to slow the burn. */
export const STRETCH_AT = 0.8;

/** Shares of the budget that raise an alert, once each per day. */
export const ALERT_AT = [0.5, STRETCH_AT, 1] as const;

export function dailyBudget(raw = process.env.CTA_DAILY_BUDGET): number {
  const n = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_DAILY_BUDGET;
}

/** The share of the budget split equally between the stations as a guaranteed minimum for each. */
export const STATION_SHARE = 0.3;

/**
 * The share of the budget kept for the train positions feed. It is one call every 10 seconds however many people
 * watch, so 20% (8,000 of the default 40,000, about 22 hours of it) covers nearly a full day.
 */
export const POSITIONS_SHARE = 0.2;

/**
 * Most calls any one station may use in a day. 4,320 is twelve hours of Live view (one call every 10 seconds),
 * so a station would have to be watched around the clock to hit it.
 */
export const DEFAULT_STATION_CAP = 4_320;

export function stationCap(raw = process.env.CTA_STATION_CAP): number {
  const n = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_STATION_CAP;
}

export interface Protection {
  /** Every station id the proxy accepts. Each gets the same guaranteed share. */
  stations: readonly string[];
  /** Share of the budget split equally between the stations. */
  stationShare: number;
  /** Share of the budget kept for the positions feed. */
  positionsShare: number;
  /** Most calls one station may use in a day. */
  stationCap: number;
}

/** The calls each station is guaranteed, whatever the other stations do. Same for all of them. */
export const stationFloor = (budget: number, p: Pick<Protection, 'stations' | 'stationShare'>): number =>
  p.stations.length > 0 ? Math.floor((budget * p.stationShare) / p.stations.length) : 0;

/** The calls the positions feed is guaranteed. */
export const positionsFloor = (budget: number, p: Pick<Protection, 'positionsShare'>): number => Math.floor(budget * p.positionsShare);

/** Guaranteed calls not used yet: each station's unused floor plus the positions' unused part. These are kept free. */
export function heldBack(usage: Pick<Usage, 'positions' | 'stations'>, budget: number, p: Protection): number {
  const floor = stationFloor(budget, p);
  let held = Math.max(0, positionsFloor(budget, p) - usage.positions);
  for (const id of p.stations) held += Math.max(0, floor - (usage.stations[id] ?? 0));
  return held;
}

/** How many more calls the shared pool can give out today, to stations that have used up their guaranteed share. */
export const poolLeft = (usage: Pick<Usage, 'total' | 'positions' | 'stations'>, budget: number, p: Protection): number =>
  Math.max(0, budget - usage.total - heldBack(usage, budget, p));

/** The calendar day in Chicago, which is when CTA's "daily" most plausibly rolls over. */
export const dayKey = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(now);

/** The hour of the day in Chicago, 0 to 23. */
export const chicagoHour = (now: Date = new Date()): number =>
  Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' }).format(now)) % 24;

function parse(raw: unknown, day: string): Usage {
  const r = (raw ?? {}) as Partial<Usage>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  const stations: Record<string, number> = {};
  if (r.stations && typeof r.stations === 'object') {
    for (const [id, calls] of Object.entries(r.stations)) if (n(calls) > 0) stations[id] = n(calls);
  }
  return {
    day,
    total: n(r.total),
    arrivals: n(r.arrivals),
    positions: n(r.positions),
    refused: n(r.refused),
    hours: Array.from({ length: 24 }, (_, i) => n(Array.isArray(r.hours) ? r.hours[i] : 0)),
    stations,
    poolSpent: r.poolSpent === true,
  };
}

type Current = { data: unknown; etag?: string } | null;

/** The condition for a write: only if nobody has written since we read. An entry with no ETag can't be guarded. */
const guardFor = (current: Current) => (current ? (current.etag ? { onlyIfMatch: current.etag } : {}) : { onlyIfNew: true });

/** The highest alert level (as a percentage) that this call moved the count across, or undefined. */
export function crossedLevel(before: number, after: number, budget: number): number | undefined {
  let hit: number | undefined;
  for (const share of ALERT_AT) {
    const at = Math.ceil(budget * share);
    if (before < at && after >= at) hit = Math.round(share * 100);
  }
  return hit;
}

export interface ReserveOptions {
  /** Station id, for arrivals calls. */
  station?: string;
  /** Share out part of the budget in advance. Without it every call draws on one pool. */
  protect?: Protection;
  store?: UsageStore;
  now?: Date;
}

/** Why a call was turned away: the whole budget is spent, the shared pool is spent, or this station hit its own cap. */
export type Refusal = 'budget' | 'pool' | 'station';

export type Reservation =
  /** `used` is the count after this call, or null when the counter couldn't be reached. `crossed` is set on the one call that passes an alert level. */
  | { ok: true; used: number | null; crossed?: number }
  /** `first` is set on the one call that finds the shared pool spent for the first time that day. */
  | { ok: false; used: number; reason: Refusal; first?: true };

/**
 * Takes one call out of today's budget. Returns `ok: false` once the budget is spent. A refused call is not
 * counted in `total` (so a flood of refusals can't inflate it) but is noted in `refused`.
 *
 * Because each write is guarded by the ETag it read, exactly one call can be the one that moves the total across
 * an alert level, so `crossed` fires once per level per day however many instances are running.
 */
export async function reserve(endpoint: Endpoint, budget: number, options: ReserveOptions = {}): Promise<Reservation> {
  const { station, protect, store = defaultStore(), now = new Date() } = options;
  const day = dayKey(now);
  const key = `day/${day}`;
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const current = await store.getWithMetadata(key, { type: 'json' });
      const usage = parse(current?.data, day);

      const refusal = refusalFor(usage, budget, endpoint, station, protect);
      if (refusal) {
        let first = false;
        try {
          const next: Usage = { ...usage, refused: usage.refused + 1, poolSpent: usage.poolSpent || refusal === 'pool' };
          const written = await store.setJSON(key, next, guardFor(current));
          first = refusal === 'pool' && !usage.poolSpent && written.modified;
        } catch {
          /* the note is best effort */
        }
        return { ok: false, used: usage.total, reason: refusal, ...(first ? { first: true as const } : {}) };
      }

      const hours = [...usage.hours];
      hours[chicagoHour(now)] += 1;
      const stations = station ? { ...usage.stations, [station]: (usage.stations[station] ?? 0) + 1 } : usage.stations;
      const next: Usage = { ...usage, total: usage.total + 1, [endpoint]: usage[endpoint] + 1, hours, stations };

      const result = await store.setJSON(key, next, guardFor(current));
      if (result.modified) return { ok: true, used: next.total, crossed: crossedLevel(usage.total, next.total, budget) };
    }
  } catch (e) {
    console.error('usage counter unavailable, letting the call through', (e as Error).message);
  }
  // Counter unreachable or too contended: don't take the app down over bookkeeping.
  return { ok: true, used: null };
}

/**
 * Whether today's count says this call must be turned away. A call within its own guaranteed share (a station's
 * floor, or the positions' part) is stopped only by the whole budget. One past it draws on the shared pool, which
 * is what is left once every guaranteed call that hasn't been used yet is kept free.
 */
function refusalFor(
  usage: Usage,
  budget: number,
  endpoint: Endpoint,
  station: string | undefined,
  protect: Protection | undefined,
): Refusal | undefined {
  if (usage.total >= budget) return 'budget';
  if (!protect) return undefined;

  const used = endpoint === 'positions' ? usage.positions : station != null ? (usage.stations[station] ?? 0) : 0;
  if (endpoint === 'arrivals' && used >= protect.stationCap) return 'station';

  const guaranteed = endpoint === 'positions' ? positionsFloor(budget, protect) : stationFloor(budget, protect);
  if (used < guaranteed) return undefined;
  return usage.total >= budget - heldBack(usage, budget, protect) ? 'pool' : undefined;
}

export async function readUsage(store: UsageStore = defaultStore(), now: Date = new Date()): Promise<Usage> {
  const day = dayKey(now);
  const current = await store.getWithMetadata(`day/${day}`, { type: 'json' });
  return parse(current?.data, day);
}

/** The most recent days that have a count, newest first. Days with no calls at all have no entry. */
export async function readHistory(store: UsageStore = defaultStore(), days = 14): Promise<Usage[]> {
  const { blobs } = await store.list({ prefix: 'day/' });
  const keys = blobs.map((b) => b.key).sort().reverse().slice(0, days);
  const rows = await Promise.all(
    keys.map(async (key) => {
      const entry = await store.getWithMetadata(key, { type: 'json' });
      return entry ? parse(entry.data, key.slice('day/'.length)) : null;
    }),
  );
  return rows.filter((r): r is Usage => r !== null);
}
