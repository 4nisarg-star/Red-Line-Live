import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiError } from '../lib/api';
import { MIN_GAP_MS, nextDelay } from '../lib/backoff';

interface PollState<T> {
  data: T | null;
  error: string | null;
  updatedAt: number | null;
  loading: boolean;
}

/**
 * Polls `fetcher` on an interval. Pauses while the tab is hidden, refreshes
 * when it becomes visible again, and keeps the last good data on screen if a
 * later request fails. Changing `key` resets the state.
 *
 * It is also gentle on the server, because a dock left on for days adds up:
 *  - each wait is jittered a little, so devices don't all ask at the same moment
 *  - after a failure the wait doubles (up to five minutes) and never undercuts a Retry-After
 *  - coming back to the tab never fires a second request within a few seconds of the last one
 *  - `enabled: false` stops polling altogether and keeps whatever data is on screen
 */
export function usePolling<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  intervalMs: number,
  key: string,
  enabled = true,
) {
  const [state, setState] = useState<PollState<T>>({ data: null, error: null, updatedAt: null, loading: true });
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const tickRef = useRef<() => void>(() => {});
  const keyRef = useRef(key);

  useEffect(() => {
    if (!enabled) return;

    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let failures = 0;
    let lastTickAt = 0;
    let nextAt = 0;

    // A new key is a new question. The same key (the interval changed, or polling paused and resumed)
    // keeps the data that is on screen instead of blanking it.
    if (keyRef.current !== key) {
      keyRef.current = key;
      setState({ data: null, error: null, updatedAt: null, loading: true });
    }

    const schedule = (delay: number) => {
      clearTimeout(timer);
      nextAt = Date.now() + delay;
      if (alive && document.visibilityState === 'visible') timer = setTimeout(tick, delay);
    };

    const tick = async () => {
      lastTickAt = Date.now();
      controller?.abort();
      controller = new AbortController();
      let retryAfterMs: number | undefined;
      try {
        const data = await fetcherRef.current(controller.signal);
        failures = 0;
        if (alive) setState({ data, error: null, updatedAt: Date.now(), loading: false });
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
        failures += 1;
        retryAfterMs = (e as ApiError).retryAfterMs;
        if (alive) setState((s) => ({ ...s, error: (e as Error).message || 'Request failed', loading: false }));
      }
      schedule(nextDelay(intervalMs, failures, retryAfterMs));
    };

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') {
        clearTimeout(timer);
        return;
      }
      const now = Date.now();
      // Refresh right away, unless one just ran or a failure told us to hold off.
      const wait = Math.max(lastTickAt + MIN_GAP_MS - now, failures > 0 ? nextAt - now : 0, 0);
      if (wait > 0) schedule(wait);
      else tick();
    };

    tickRef.current = tick;
    tick();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      alive = false;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [key, intervalMs, enabled]);

  const refresh = useCallback(() => tickRef.current(), []);
  return { ...state, refresh };
}
