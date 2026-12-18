import { useEffect, useRef, useState } from 'react';
import { stepGlide, type GlideState } from '../lib/glide';
import { fractionalIndex } from '../lib/line';
import type { Direction, Train } from '../lib/types';

export interface Glider {
  run: string;
  direction: Direction;
  delayed: boolean;
  /** Fractional station index the dot is travelling toward */
  at: number;
  /** How long it takes to get there, in milliseconds. Zero means it is already there. */
  ms: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/**
 * Turns each batch of train positions into a destination and a travel time per train, so the map can
 * tween the dots instead of jumping them. See lib/glide for how a destination is chosen.
 */
export function useGlide(trains: Train[] | null | undefined): Glider[] {
  const [list, setList] = useState<Glider[]>([]);
  const store = useRef(new Map<string, GlideState>());
  const lastBatch = useRef(0);

  useEffect(() => {
    if (!trains) return;
    const t = Date.now();
    // The next batch should arrive about as late as this one did.
    const interval = lastBatch.current ? clamp(t - lastBatch.current, 5000, 25000) : 12000;
    lastBatch.current = t;

    const next = new Map<string, GlideState>();
    for (const tr of trains) {
      const obs = { run: tr.run, direction: tr.direction, delayed: tr.delayed, at: fractionalIndex(tr.lat) };
      next.set(tr.run, stepGlide(store.current.get(tr.run), obs, t, interval));
    }
    store.current = next;
    setList([...next.values()].map((s) => ({ run: s.run, direction: s.direction, delayed: s.delayed, at: s.to, ms: s.ms })));
  }, [trains]);

  return list;
}
