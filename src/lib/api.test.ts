import { describe, expect, it } from 'vitest';
import { ApiError, normalizeArrivals, normalizePositions } from './api';

const eta = (over: Record<string, string>) => ({
  staId: '40340',
  stpId: '30067',
  rn: '827',
  destNm: '95th/Dan Ryan',
  trDr: '5',
  arrT: '2026-12-17T18:35:00',
  isApp: '0',
  isSch: '0',
  isDly: '0',
  isFlt: '0',
  ...over,
});

describe('normalizeArrivals', () => {
  it('maps and sorts arrivals, converting CTA direction codes', () => {
    const result = normalizeArrivals({
      ctatt: {
        errCd: '0',
        eta: [eta({ rn: '900', arrT: '2026-12-17T18:40:00' }), eta({ rn: '827', trDr: '1', destNm: 'Howard', isApp: '1' })],
      },
    });
    expect(result.map((a) => a.run)).toEqual(['827', '900']);
    expect(result[0]).toMatchObject({ direction: 'north', destination: 'Howard', approaching: true });
    expect(result[1].direction).toBe('south');
  });

  it('accepts a single eta object, which the CTA sends when only one train is predicted', () => {
    expect(normalizeArrivals({ ctatt: { errCd: '0', eta: eta({}) } })).toHaveLength(1);
  });

  it('returns an empty list when there are no predictions', () => {
    expect(normalizeArrivals({ ctatt: { errCd: '0' } })).toEqual([]);
  });

  it('throws the CTA error message for a bad key or request', () => {
    expect(() => normalizeArrivals({ ctatt: { errCd: '101', errNm: 'Invalid API key' } })).toThrow(ApiError);
    expect(() => normalizeArrivals({})).toThrow('Unexpected response');
  });
});

describe('normalizePositions', () => {
  it('flattens trains and skips entries without coordinates', () => {
    const result = normalizePositions({
      ctatt: {
        errCd: '0',
        route: [
          {
            train: [
              { rn: '801', destNm: 'Howard', trDr: '1', lat: '41.9', lon: '-87.65', nextStaNm: 'Belmont' },
              { rn: '802', destNm: 'Howard', trDr: '1' },
            ],
          },
        ],
      },
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ run: '801', direction: 'north', nextStation: 'Belmont' });
  });

  it('handles a route with no trains', () => {
    expect(normalizePositions({ ctatt: { errCd: '0', route: [{}] } })).toEqual([]);
  });
});
