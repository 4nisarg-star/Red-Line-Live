import { mockArrivals, mockPositions } from './mock';
import { parseChicagoTime } from './time';
import type { Arrival, Direction, Train } from './types';

export class ApiError extends Error {
  /** How long the server asked callers to wait before trying again (from a Retry-After header). */
  retryAfterMs?: number;

  constructor(message: string, retryAfterMs?: number) {
    super(message);
    this.retryAfterMs = retryAfterMs;
  }
}

/** Retry-After is either a number of seconds or a date. Only the seconds form is used here. */
export function parseRetryAfter(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value.trim())) return undefined;
  return Number(value.trim()) * 1000;
}

type Raw = Record<string, string | undefined>;

interface RawAttributes {
  tmst?: string;
  errCd?: string;
  errNm?: string | null;
  eta?: Raw | Raw[];
  route?: { train?: Raw | Raw[] } | Array<{ train?: Raw | Raw[] }>;
}

const asArray = <T>(value: T | T[] | undefined | null): T[] =>
  value == null ? [] : Array.isArray(value) ? value : [value];

/** CTA trDr: 1 = toward Howard (north), 5 = toward 95th/Dan Ryan (south). */
const toDirection = (trDr?: string): Direction => (trDr === '1' ? 'north' : 'south');

function unwrap(payload: unknown): RawAttributes {
  const att = (payload as { ctatt?: RawAttributes } | null)?.ctatt;
  if (!att) throw new ApiError('Unexpected response from CTA');
  if (att.errCd && att.errCd !== '0') throw new ApiError(att.errNm || `CTA error ${att.errCd}`);
  return att;
}

export function normalizeArrivals(payload: unknown): Arrival[] {
  const att = unwrap(payload);
  return asArray(att.eta)
    .flatMap((e): Arrival[] => {
      const etaMs = parseChicagoTime(e.arrT);
      if (etaMs == null) return [];
      return [
        {
          id: `${e.rn}-${e.stpId}`,
          run: e.rn ?? '?',
          destination: e.destNm ?? 'Unknown',
          direction: toDirection(e.trDr),
          etaMs,
          approaching: e.isApp === '1',
          delayed: e.isDly === '1',
          scheduled: e.isSch === '1',
          fault: e.isFlt === '1',
        },
      ];
    })
    .sort((a, b) => a.etaMs - b.etaMs);
}

export function normalizePositions(payload: unknown): Train[] {
  const att = unwrap(payload);
  return asArray(att.route)
    .flatMap((r) => asArray(r.train))
    .flatMap((t): Train[] => {
      const lat = Number(t.lat);
      const lon = Number(t.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
      return [
        {
          run: t.rn ?? '?',
          destination: t.destNm ?? 'Unknown',
          direction: toDirection(t.trDr),
          lat,
          lon,
          nextStation: t.nextStaNm ?? '',
          nextStationId: t.nextStaId ?? '',
          approaching: t.isApp === '1',
          delayed: t.isDly === '1',
        },
      ];
    });
}

async function getJson(path: string, signal?: AbortSignal): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(path, { signal, headers: { accept: 'application/json' } });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError('Network unavailable');
  }
  if (!res.ok) {
    let message = res.status === 429 ? 'Too many requests, slowing down' : `Server error ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      /* keep default message */
    }
    throw new ApiError(message, parseRetryAfter(res.headers.get('retry-after')));
  }
  return res.json();
}

export async function getArrivals(mapid: string, demo: boolean, signal?: AbortSignal): Promise<Arrival[]> {
  if (demo) return mockArrivals(mapid, Date.now());
  return normalizeArrivals(await getJson(`/api/arrivals?mapid=${encodeURIComponent(mapid)}`, signal));
}

export async function getPositions(demo: boolean, signal?: AbortSignal): Promise<Train[]> {
  if (demo) return mockPositions(Date.now());
  return normalizePositions(await getJson('/api/positions', signal));
}
