import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../netlify/functions/cta.mts';

const call = (path: string, method = 'GET') => handler(new Request(`https://example.com${path}`, { method }));

describe('CTA proxy function', () => {
  beforeEach(() => {
    process.env.CTA_API_KEY = 'test-key';
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.CTA_API_KEY;
  });

  it('forwards arrivals requests with the server-side key and caches at the edge', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ctatt: { errCd: '0' } })));
    vi.stubGlobal('fetch', fetchMock);

    const res = await call('/api/arrivals?mapid=40340');

    expect(res.status).toBe(200);
    expect(res.headers.get('netlify-cdn-cache-control')).toContain('s-maxage=15');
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
    expect((await call('/api/positions', 'POST')).status).toBe(405);
    expect((await call('/api/other')).status).toBe(404);
  });
});
