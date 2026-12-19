import type { Config } from '@netlify/functions';
import { timingSafeEqual } from 'node:crypto';
import { STATIONS } from '../../src/data/stations.ts';
import { budgetMessage, notify, pausedMessage } from '../lib/alert.mts';
import {
  dailyBudget,
  heldBack,
  POSITIONS_SHARE,
  poolLeft,
  positionsFloor,
  readHistory,
  readUsage,
  reserve,
  STATION_SHARE,
  stationCap,
  stationFloor,
  STRETCH_AT,
  type Endpoint,
  type Protection,
  type Usage,
} from '../lib/budget.mts';

/**
 * Thin proxy in front of the CTA Train Tracker API.
 *
 * Why it exists:
 *  - The CTA API is http-only and sends no CORS headers, so an https page cannot call it.
 *  - The API key stays in an environment variable instead of shipping in the client bundle.
 *  - Responses are cached at the CDN edge, so many users share one upstream call.
 *
 * How it keeps the key's usage bounded (CTA caps calls per key per day, at 50,000 or 100,000 depending on which of
 * its pages you read). Each layer holds on its own:
 *  1. Only real Red Line stations are accepted, and no other query parameter is, so the set of distinct
 *     upstream requests is small and fixed.
 *  2. The cache key ignores everything but `mapid`, so adding junk parameters cannot skip the cache.
 *  3. Only cache misses run this code, and each one is counted in a daily budget (lib/budget). Near the
 *     budget the cache lifetime stretches, and past it the function stops calling CTA until tomorrow.
 *  4. Part of that budget is shared out in advance: every station is guaranteed the same number of calls, the
 *     positions feed has its own, and no station may use more than a daily cap. A few stations hogging the budget
 *     can't leave the others with nothing, and no station is favoured. (Someone who walks through all of them
 *     can still use up the shared pool.)
 *  5. Netlify rate-limits each IP before it can run the function over and over (see `config`).
 */

const BASE = 'http://lapi.transitchicago.com/api/1.0';

/** The only station ids the arrivals endpoint will pass on to CTA. */
const STATION_IDS = new Set(STATIONS.map((s) => s.id));
const STATION_NAMES = new Map(STATIONS.map((s) => [s.id, s.name]));

/** How the budget is shared out in advance. The same for every station. Read fresh, so env changes apply. */
function protection(): Protection {
  return {
    stations: STATIONS.map((s) => s.id),
    stationShare: STATION_SHARE,
    positionsShare: POSITIONS_SHARE,
    stationCap: stationCap(),
  };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });

/** True when the query string holds no parameter outside `allowed`. */
const onlyParams = (url: URL, allowed: string[]) => [...url.searchParams.keys()].every((k) => allowed.includes(k));

function tokenMatches(header: string | null, token: string): boolean {
  const given = Buffer.from((header ?? '').replace(/^Bearer\s+/i, ''));
  const want = Buffer.from(token);
  return given.length === want.length && timingSafeEqual(given, want);
}

/** Today in detail, from the counter, with the share of the budget used and stations ranked by calls. */
function today(u: Usage, budget: number, keep: Protection) {
  return {
    day: u.day,
    total: u.total,
    arrivals: u.arrivals,
    positions: u.positions,
    refused: u.refused,
    budget,
    remaining: Math.max(0, budget - u.total),
    percent: Math.round((u.total / budget) * 1000) / 10,
    shares: {
      /** Calls every station is guaranteed a day, whatever the others do. */
      stationCalls: stationFloor(budget, keep),
      /** Calls the positions feed is guaranteed, and how many it has used. */
      positionsCalls: positionsFloor(budget, keep),
      positionsUsed: u.positions,
      stationCap: keep.stationCap,
      /** Calls still kept free for guaranteed shares that haven't been used yet. */
      held: heldBack(u, budget, keep),
      /** Calls the shared pool can still give to stations past their guaranteed share. */
      poolLeft: poolLeft(u, budget, keep),
      /** True once a call was turned away because that pool ran out. */
      poolSpent: u.poolSpent,
    },
    hours: u.hours,
    stations: Object.entries(u.stations)
      .map(([id, calls]) => ({ id, name: STATION_NAMES.get(id) ?? id, calls }))
      .sort((a, b) => b.calls - a.calls),
  };
}

/**
 * The owner's view of usage. Off until USAGE_TOKEN is set, and then it needs that token in an Authorization
 * header (never in the URL, which ends up in logs). `?days=` sets how many past days to list, 1 to 60.
 */
async function usage(req: Request, url: URL): Promise<Response> {
  const token = process.env.USAGE_TOKEN;
  if (!token) return json({ error: 'Not found' }, 404);
  if (!tokenMatches(req.headers.get('authorization'), token)) {
    return json({ error: 'Unauthorized' }, 401, { 'www-authenticate': 'Bearer' });
  }
  const asked = Number.parseInt(url.searchParams.get('days') ?? '', 10);
  const days = Number.isFinite(asked) ? Math.min(60, Math.max(1, asked)) : 14;
  try {
    const budget = dailyBudget();
    const [now, history] = await Promise.all([readUsage(), readHistory(undefined, days)]);
    return json(
      {
        ...today(now, budget, protection()),
        history: history.map(({ day, total, arrivals, positions, refused }) => ({ day, total, arrivals, positions, refused })),
      },
      200,
      { 'cache-control': 'private, no-store' },
    );
  } catch {
    return json({ error: 'Usage counter unavailable' }, 503, { 'cache-control': 'private, no-store' });
  }
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);

  const url = new URL(req.url);
  if (url.pathname.endsWith('/usage')) return usage(req, url);

  const key = process.env.CTA_API_KEY;
  if (!key) return json({ error: 'Server is missing CTA_API_KEY' }, 500);

  let endpoint: Endpoint;
  let upstream: string;
  let ttl: number;
  let station: string | undefined;
  const vary: Record<string, string> = {};

  if (url.pathname.endsWith('/arrivals')) {
    if (!onlyParams(url, ['mapid'])) return json({ error: 'Unexpected query parameter' }, 400);
    const mapid = url.searchParams.get('mapid') ?? '';
    if (!STATION_IDS.has(mapid)) return json({ error: 'Unknown station' }, 400);
    endpoint = 'arrivals';
    station = mapid;
    upstream = `${BASE}/ttarrivals.aspx?key=${key}&mapid=${mapid}&rt=Red&max=12&outputType=JSON`;
    ttl = 10;
    // Without this the whole query string is the cache key, so `&x=1`, `&x=2`... would each miss the cache.
    vary['netlify-vary'] = 'query=mapid';
  } else if (url.pathname.endsWith('/positions')) {
    if (!onlyParams(url, [])) return json({ error: 'Unexpected query parameter' }, 400);
    endpoint = 'positions';
    upstream = `${BASE}/ttpositions.aspx?key=${key}&rt=Red&outputType=JSON`;
    ttl = 10;
  } else {
    return json({ error: 'Not found' }, 404);
  }

  const budget = dailyBudget();
  const keep = protection();
  const slot = await reserve(endpoint, budget, { station, protect: keep });
  if (!slot.ok) {
    if (slot.first) {
      const { title, body } = pausedMessage(slot.used, budget, stationFloor(budget, keep));
      console.warn(`${title}. ${body}`);
      await notify(title, body);
    }
    const error =
      slot.reason === 'budget'
        ? 'Live data is paused for today to protect the CTA key. It resumes tomorrow.'
        : 'Live data for this station is paused for today to protect the CTA key. It resumes tomorrow.';
    return json({ error }, 503, {
      'retry-after': '600',
      'cache-control': 'public, max-age=0, must-revalidate',
      // Let the edge answer the retries so they don't each run this function.
      'netlify-cdn-cache-control': 'public, s-maxage=300',
    });
  }
  if (slot.used != null && slot.used >= budget * STRETCH_AT) {
    // Slow the burn: fewer misses means fewer CTA calls, at the cost of slightly older data.
    ttl *= 4;
  }
  if (slot.crossed && slot.used != null) {
    // The one call that passed a level tells the owner. A slow webhook can't hold up more than a couple of seconds.
    const { title, body } = budgetMessage(slot.crossed, slot.used, budget);
    console.warn(`${title}. ${body}`);
    await notify(title, body);
  }

  try {
    const res = await fetch(upstream, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return json({ error: `CTA responded with ${res.status}` }, 502);
    const data = await res.json();
    return json(data, 200, {
      ...vary,
      // Browser always revalidates; the Netlify edge holds the response briefly.
      'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 2}`,
    });
  } catch {
    return json({ error: 'Could not reach the CTA API' }, 504);
  }
};

export const config: Config = {
  path: ['/api/arrivals', '/api/positions', '/api/usage'],
  // One client polls about 12 times a minute, so this leaves room for ten devices on one network
  // while stopping a script. Raise windowLimit if shared networks (a campus, an office) start seeing 429s.
  rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
