import { useCallback, useEffect, useRef, useState } from 'react';

interface PollState<T> {
  data: T | null;
  error: string | null;
  updatedAt: number | null;
  loading: boolean;
}

/**
 * Polls `fetcher` on an interval. Pauses while the tab is hidden, refreshes
 * immediately when it becomes visible again, and keeps the last good data
 * on screen if a later request fails. Changing `key` resets the state.
 */
export function usePolling<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  intervalMs: number,
  key: string,
) {
  const [state, setState] = useState<PollState<T>>({ data: null, error: null, updatedAt: null, loading: true });
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const tickRef = useRef<() => void>(() => {});

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;

    setState({ data: null, error: null, updatedAt: null, loading: true });

    const schedule = () => {
      clearTimeout(timer);
      if (alive && document.visibilityState === 'visible') timer = setTimeout(tick, intervalMs);
    };

    const tick = async () => {
      controller?.abort();
      controller = new AbortController();
      try {
        const data = await fetcherRef.current(controller.signal);
        if (alive) setState({ data, error: null, updatedAt: Date.now(), loading: false });
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
        if (alive) setState((s) => ({ ...s, error: (e as Error).message || 'Request failed', loading: false }));
      }
      schedule();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
      else clearTimeout(timer);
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
  }, [key, intervalMs]);

  const refresh = useCallback(() => tickRef.current(), []);
  return { ...state, refresh };
}
