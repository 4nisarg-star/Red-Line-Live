import type { Config } from '@netlify/functions';

/**
 * Thin proxy in front of the CTA Train Tracker API.
 *
 * Why it exists:
 *  - The CTA API is http-only and sends no CORS headers, so an https page cannot call it.
 *  - The API key stays in an environment variable instead of shipping in the client bundle.
 *  - Responses are cached at the CDN edge, so many users share one upstream call.
 */

const BASE = 'http://lapi.transitchicago.com/api/1.0';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);

  const key = process.env.CTA_API_KEY;
  if (!key) return json({ error: 'Server is missing CTA_API_KEY' }, 500);

  const url = new URL(req.url);
  let upstream: string;
  let ttl: number;

  if (url.pathname.endsWith('/arrivals')) {
    const mapid = url.searchParams.get('mapid') ?? '';
    if (!/^4\d{4}$/.test(mapid)) return json({ error: 'Invalid mapid' }, 400);
    upstream = `${BASE}/ttarrivals.aspx?key=${key}&mapid=${mapid}&rt=Red&max=12&outputType=JSON`;
    ttl = 15;
  } else if (url.pathname.endsWith('/positions')) {
    upstream = `${BASE}/ttpositions.aspx?key=${key}&rt=Red&outputType=JSON`;
    ttl = 10;
  } else {
    return json({ error: 'Not found' }, 404);
  }

  try {
    const res = await fetch(upstream, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return json({ error: `CTA responded with ${res.status}` }, 502);
    const data = await res.json();
    return json(data, 200, {
      // Browser always revalidates; the Netlify edge holds the response briefly.
      'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 2}`,
    });
  } catch {
    return json({ error: 'Could not reach the CTA API' }, 504);
  }
};

export const config: Config = {
  path: ['/api/arrivals', '/api/positions'],
};
