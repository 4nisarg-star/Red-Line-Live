import { useCallback, useEffect, useRef, useState } from 'react';
import { clampIndex } from '../lib/line';

/** How long the zoomed map waits with no touch, scroll or click before it folds back into the skinny map. */
export const IDLE_MS = 2500;

/**
 * State for browsing stations on the skinny map and its pop-up zoom.
 *
 * `sel` is the committed station, the one the numbers show. `focus` is the station the zoom is
 * currently centred on, which only differs from `sel` while the person is browsing. Every
 * interaction restarts an idle timer, and when it runs out the zoom closes and focus snaps back to `sel`.
 */
export function useBrowse(sel: number, commitStation: (index: number) => void) {
  const [open, setOpen] = useState(false);
  const [browsed, setBrowsed] = useState(sel);
  const timer = useRef(0);
  const selRef = useRef(sel);
  selRef.current = sel;

  const close = useCallback(() => {
    clearTimeout(timer.current);
    setOpen(false);
  }, []);

  /** Any sign of life keeps the zoom open a little longer. */
  const touch = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(false), IDLE_MS);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  const openAt = useCallback(
    (i: number) => {
      setBrowsed(clampIndex(i));
      setOpen(true);
      touch();
    },
    [touch],
  );

  const move = useCallback(
    (delta: number) => {
      setBrowsed((f) => clampIndex((open ? f : selRef.current) + delta));
      setOpen(true);
      touch();
    },
    [open, touch],
  );

  const browseTo = useCallback(
    (i: number) => {
      setBrowsed(clampIndex(i));
      touch();
    },
    [touch],
  );

  const commit = useCallback(
    (i: number) => {
      const next = clampIndex(i);
      commitStation(next);
      setBrowsed(next);
      setOpen(true);
      touch();
    },
    [commitStation, touch],
  );

  return {
    open,
    /** Station the zoom is centred on; the committed station whenever it is closed. */
    focus: open ? browsed : sel,
    openAt,
    move,
    browseTo,
    commit,
    touch,
    close,
  };
}
