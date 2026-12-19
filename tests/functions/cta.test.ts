import { getStore } from '@netlify/blobs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../netlify/functions/cta.mts';
import { readUsage } from '../../netlify/lib/budget.mts';
import { MemoryStore } from './memoryStore';

vi.mock('@netlify/blobs', async () => {
  const { MemoryStore } = await import('./memoryStore');
  const store = new MemoryStore();
  return { getStore: () => store };
});

const mem = () => getStore('cta-usage') as unknown as MemoryStore;
const call = (path: string, init: RequestInit = {}) => handler(new Request(`https://example.com${path}`, init));
const upstreamOk = () => vi.fn().mockImplementation(async () => new Response(JSON.stringify({ ctatt: { errCd: '0' } })));

describe('CTA proxy function', () => {
  beforeEach(() => {
    process.env.CTA_API_KEY = 'test-key';
    mem().clear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.CTA_API_KEY;
    delete process.env.CTA_DAILY_BUDGET;
    delete process.env.CTA_STATION_CAP;
    delete process.env.USAGE_TOKEN;
    delete process.env.ALERT_WEBHOOK_URL;
  });

  it('forwards arrivals requests with the server-side key and caches at the edge', async () => {
    const fetchMock = upstreamOk();
    vi.stubGlobal('fetch', fetchMock);

    const res = await call('/api/arrivals?mapid=40340');

    expect(res.status).toBe(200);
    expect(res.headers.get('netlify-cdn-cache-control')).toContain('s-maxage=10');
    const upstream = String(fetchMock.mock.calls[0][0]);
    expect(upstream).toContain('mapid=40340');
    expect(upstream).toContain('key=test-key');
    expect(upstream).toContain('rt=Red');
  });

  it('rejects a malformed mapid before calling upstream', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = await call('/api/arrivals?mapid=1;drop');
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('only passes on real Red Line stations, not any number that looks like one', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect((await call('/api/arrivals?mapid=49999')).status).toBe(400);
    expect((await call('/api/arrivals')).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses extra query parameters, which would otherwise be a way around the cache', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect((await call('/api/arrivals?mapid=40340&bust=1')).status).toBe(400);
    expect((await call('/api/positions?bust=1')).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('tells the edge to build the arrivals cache key from mapid alone', async () => {
    vi.stubGlobal('fetch', upstreamOk());
    const res = await call('/api/arrivals?mapid=40340');
    expect(res.headers.get('netlify-vary')).toBe('query=mapid');
  });

  it('never leaks the key in a response body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('boom')));
    const res = await call('/api/positions');
    expect(res.status).toBe(504);
    expect(await res.text()).not.toContain('test-key');
  });

  it('fails clearly when the key is not configured', async () => {
    delete process.env.CTA_API_KEY;
    expect((await call('/api/positions')).status).toBe(500);
  });

  it('only allows GET and known paths', async () => {
    expect((await call('/api/positions', { method: 'POST' })).status).toBe(405);
    expect((await call('/api/other')).status).toBe(404);
  });

  describe('daily budget', () => {
    it('counts every call that reaches CTA', async () => {
      vi.stubGlobal('fetch', upstreamOk());
      await call('/api/arrivals?mapid=40340');
      await call('/api/positions');
      await call('/api/positions');
      expect(await readUsage(mem())).toMatchObject({ total: 3, arrivals: 1, positions: 2 });
    });

    it('does not count requests it rejects up front', async () => {
      vi.stubGlobal('fetch', upstreamOk());
      await call('/api/arrivals?mapid=49999');
      await call('/api/positions?x=1');
      expect(mem().writes).toBe(0);
    });

    it('stops calling CTA once the budget is spent, and says when to come back', async () => {
      process.env.CTA_DAILY_BUDGET = '2';
      const fetchMock = upstreamOk();
      vi.stubGlobal('fetch', fetchMock);

      expect((await call('/api/positions')).status).toBe(200);
      expect((await call('/api/positions')).status).toBe(200);
      const refused = await call('/api/positions');

      expect(refused.status).toBe(503);
      expect(refused.headers.get('retry-after')).toBe('600');
      expect(refused.headers.get('netlify-cdn-cache-control')).toContain('s-maxage=300');
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('stretches the cache lifetime as the budget runs low', async () => {
      process.env.CTA_DAILY_BUDGET = '10';
      vi.stubGlobal('fetch', upstreamOk());
      const lifetimes: string[] = [];
      for (let i = 0; i < 8; i++) {
        lifetimes.push((await call('/api/positions')).headers.get('netlify-cdn-cache-control') ?? '');
      }
      expect(lifetimes[6]).toContain('s-maxage=10,'); // 7th call, 70% used
      expect(lifetimes[7]).toContain('s-maxage=40,'); // 8th call reaches 80%
    });

    describe('alerts', () => {
      const hook = 'https://ntfy.sh/a-long-random-topic';
      const webhookCalls = (fetchMock: ReturnType<typeof vi.fn>) =>
        fetchMock.mock.calls.filter(([u]) => String(u).startsWith('https://ntfy.sh/'));

      it('sends one note at each of 50, 80 and 100 percent, and never repeats one', async () => {
        process.env.CTA_DAILY_BUDGET = '10';
        process.env.ALERT_WEBHOOK_URL = hook;
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const fetchMock = upstreamOk();
        vi.stubGlobal('fetch', fetchMock);

        for (let i = 0; i < 10; i++) await call('/api/positions'); // spends the whole budget
        await call('/api/positions'); // refused
        await call('/api/positions'); // refused again

        const notes = webhookCalls(fetchMock).map(([, init]) => String((init as RequestInit).body));
        expect(notes).toHaveLength(3);
        expect(notes[0]).toContain('50%');
        expect(notes[1]).toContain('80%');
        expect(notes[2]).toContain('100%');
        expect(notes[2]).toContain('paused');
      });

      it('never puts the CTA key or the webhook address in a note', async () => {
        process.env.CTA_DAILY_BUDGET = '2';
        process.env.ALERT_WEBHOOK_URL = hook;
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const fetchMock = upstreamOk();
        vi.stubGlobal('fetch', fetchMock);
        await call('/api/positions');
        await call('/api/positions');
        for (const [, init] of webhookCalls(fetchMock)) {
          const sent = JSON.stringify(init);
          expect(sent).not.toContain('test-key');
          expect(sent).not.toContain('a-long-random-topic');
        }
      });

      it('still answers the request when the webhook is down', async () => {
        process.env.CTA_DAILY_BUDGET = '2';
        process.env.ALERT_WEBHOOK_URL = hook;
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.stubGlobal('fetch', vi.fn().mockImplementation(async (u: unknown) => {
          if (String(u).startsWith('https://ntfy.sh/')) throw new Error('unreachable');
          return new Response(JSON.stringify({ ctatt: { errCd: '0' } }));
        }));
        expect((await call('/api/positions')).status).toBe(200); // crosses 50%, webhook fails
        expect((await call('/api/positions')).status).toBe(200); // crosses 100%
      });

      it('does nothing without a webhook configured', async () => {
        process.env.CTA_DAILY_BUDGET = '2';
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const fetchMock = upstreamOk();
        vi.stubGlobal('fetch', fetchMock);
        await call('/api/positions');
        await call('/api/positions');
        expect(fetchMock).toHaveBeenCalledTimes(2); // only the two CTA calls
      });
    });

    describe('guaranteed shares', () => {
      // A budget of 1000 gives each of the 33 stations 9 guaranteed calls, the positions 200, and the rest is a shared pool.
      const hook = 'https://ntfy.sh/a-long-random-topic';
      const howard = '/api/arrivals?mapid=40900';
      const berwyn = '/api/arrivals?mapid=40340';
      const roosevelt = '/api/arrivals?mapid=41400';
      const statuses = async (path: string, n: number) => {
        const out: number[] = [];
        for (let i = 0; i < n; i++) out.push((await call(path)).status);
        return out;
      };

      it('lets one busy station run out without taking the others down with it', async () => {
        process.env.CTA_DAILY_BUDGET = '1000';
        const fetchMock = upstreamOk();
        vi.stubGlobal('fetch', fetchMock);

        // Howard: 9 guaranteed calls plus everything the pool can give, then it is turned away.
        const run = await statuses(howard, 520);
        expect(run.filter((s) => s === 200)).toHaveLength(512);
        const paused = await call(howard);
        expect(paused.status).toBe(503);
        expect((await paused.json()).error).toContain('this station');
        expect(paused.headers.get('retry-after')).toBe('600');
        expect(paused.headers.get('netlify-cdn-cache-control')).toContain('s-maxage=300');

        // Every other station still has its own 9 calls, and the positions feed its 200.
        expect(await statuses(roosevelt, 9)).toEqual(Array(9).fill(200));
        expect(await statuses('/api/positions', 5)).toEqual(Array(5).fill(200));
        // Past its 9, a station is in the pool, which is spent.
        expect((await call(roosevelt)).status).toBe(503);
      });

      it('gives Berwyn no more and no less than any other station', async () => {
        process.env.CTA_DAILY_BUDGET = '1000';
        vi.stubGlobal('fetch', upstreamOk());
        const served = async (path: string) => {
          mem().clear();
          return (await statuses(path, 530)).filter((s) => s === 200).length;
        };
        const forBerwyn = await served(berwyn);
        expect(forBerwyn).toBe(512);
        expect(await served(howard)).toBe(forBerwyn);
        expect(await served(roosevelt)).toBe(forBerwyn);
      });

      it('caps every station alike, with no exceptions', async () => {
        process.env.CTA_STATION_CAP = '2';
        vi.stubGlobal('fetch', upstreamOk());
        for (const path of [berwyn, howard]) expect(await statuses(path, 3)).toEqual([200, 200, 503]);
        expect((await call(roosevelt)).status).toBe(200); // another station is not affected
      });

      it('sends one note when the shared pool runs out, however many calls are turned away', async () => {
        process.env.CTA_DAILY_BUDGET = '1000';
        process.env.ALERT_WEBHOOK_URL = hook;
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const fetchMock = upstreamOk();
        vi.stubGlobal('fetch', fetchMock);
        await statuses(howard, 520); // 8 of these are turned away

        const notes = fetchMock.mock.calls
          .filter(([u]) => String(u).startsWith('https://ntfy.sh/'))
          .map(([, init]) => String((init as RequestInit).body));
        const spent = notes.filter((n) => n.includes('guaranteed') && n.includes('paused until midnight'));
        expect(spent).toHaveLength(1);
        expect(spent[0]).toContain('9 calls');
        expect(spent[0]).not.toContain('test-key');
        expect(spent[0]).not.toContain('a-long-random-topic');
      });

      it('shows the shares on the usage page data', async () => {
        process.env.USAGE_TOKEN = 's3cret';
        process.env.CTA_DAILY_BUDGET = '1000';
        vi.stubGlobal('fetch', upstreamOk());
        await call('/api/positions');
        await call(berwyn);
        const owner = { headers: { authorization: 'Bearer s3cret' } };
        let body = await (await call('/api/usage', owner)).json();
        expect(body.shares).toEqual({
          stationCalls: 9,
          positionsCalls: 200,
          positionsUsed: 1,
          stationCap: 4320,
          held: 199 + (33 * 9 - 1), // what positions and the stations haven't used of their shares
          poolLeft: 1000 - 2 - (199 + 296),
          poolSpent: false,
        });

        await statuses(howard, 520);
        body = await (await call('/api/usage', owner)).json();
        expect(body.shares.poolSpent).toBe(true);
        expect(body.shares.poolLeft).toBe(0);
        expect(body.refused).toBe(8);
      });
    });

    it('keeps serving when the counter is down', async () => {
      mem().broken = true;
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.stubGlobal('fetch', upstreamOk());
      expect((await call('/api/positions')).status).toBe(200);
    });
  });

  describe('usage endpoint', () => {
    const asOwner = { headers: { authorization: 'Bearer s3cret' } };

    it('does not exist until a token is configured', async () => {
      expect((await call('/api/usage', asOwner)).status).toBe(404);
    });

    it('rejects a missing or wrong token', async () => {
      process.env.USAGE_TOKEN = 's3cret';
      expect((await call('/api/usage')).status).toBe(401);
      expect((await call('/api/usage', { headers: { authorization: 'Bearer nope' } })).status).toBe(401);
    });

    it('reports today in detail with the right token, and is never cached', async () => {
      process.env.USAGE_TOKEN = 's3cret';
      process.env.CTA_DAILY_BUDGET = '500';
      vi.stubGlobal('fetch', upstreamOk());
      await call('/api/positions');
      await call('/api/arrivals?mapid=40340');
      await call('/api/arrivals?mapid=40340');
      await call('/api/arrivals?mapid=40900');

      const res = await call('/api/usage', asOwner);
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toContain('no-store');
      const body = await res.json();
      expect(body).toMatchObject({ total: 4, positions: 1, arrivals: 3, refused: 0, budget: 500, remaining: 496, percent: 0.8 });
      expect(body.hours).toHaveLength(24);
      expect(body.hours.reduce((a: number, b: number) => a + b, 0)).toBe(4);
      // Stations are ranked by calls and carry their names.
      expect(body.stations).toEqual([
        { id: '40340', name: 'Berwyn', calls: 2 },
        { id: '40900', name: 'Howard', calls: 1 },
      ]);
      expect(body.history).toHaveLength(1);
      expect(body.history[0]).toMatchObject({ total: 4 });
      expect(body.history[0].hours).toBeUndefined(); // history rows are totals only
    });

    it('lists as many past days as asked, within limits', async () => {
      process.env.USAGE_TOKEN = 's3cret';
      for (const d of ['10', '11', '12', '13']) await mem().setJSON(`day/2026-12-${d}`, { total: 1, arrivals: 1, positions: 0 });
      const days = async (q: string) => ((await (await call(`/api/usage${q}`, asOwner)).json()).history as { day: string }[]).map((h) => h.day);
      expect(await days('?days=2')).toEqual(['2026-12-13', '2026-12-12']);
      expect(await days('?days=0')).toHaveLength(1); // below the minimum becomes 1
      expect(await days('?days=abc')).toHaveLength(4); // not a number: the default
    });

    it('says so when the counter is down instead of showing zeros', async () => {
      process.env.USAGE_TOKEN = 's3cret';
      mem().broken = true;
      expect((await call('/api/usage', asOwner)).status).toBe(503);
    });

    it('does not accept the token in the URL', async () => {
      process.env.USAGE_TOKEN = 's3cret';
      expect((await call('/api/usage?token=s3cret')).status).toBe(401);
    });
  });
});
