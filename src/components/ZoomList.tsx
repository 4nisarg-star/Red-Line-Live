import type { MotionStyle } from 'motion/react';
import { AnimatePresence, m } from 'motion/react';
import type { CSSProperties } from 'react';
import { useCallback, useEffect, useRef } from 'react';
import { STATIONS } from '../data/stations';
import type { Runner } from '../hooks/useFleet';
import { Comet } from './Comet';

interface Props {
  axis: 'v' | 'h';
  open: boolean;
  focus: number;
  sel: number;
  /** The running trains, drawn between the stations they are between */
  fleet: Runner[];
  /** A station was tapped: show it */
  onPick: (index: number) => void;
  /** The list was scrolled so another station is now centred */
  onBrowse: (index: number) => void;
  /** The list is being scrolled or touched: keep it open */
  onActivity: () => void;
}

/**
 * The pop-up zoom: a scroll-snap list of stations. Native scroll-snap does the scrolling, and an
 * IntersectionObserver watching a thin band through the middle of the list reports which station
 * is centred, so the lit stretch of the skinny map follows along without any scroll maths.
 */
export function ZoomList({ axis, open, focus, sel, fleet, onPick, onBrowse, onActivity }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const horizontal = axis === 'h';

  // Set while we move the list ourselves, so the observer doesn't mistake that for the person scrolling.
  const programmatic = useRef(false);
  const settleTimer = useRef(0);
  // The station the observer last reported, so the resulting focus change doesn't scroll the list again.
  const fromScroll = useRef<number | null>(null);
  const latest = useRef({ open, focus, onBrowse, onActivity });
  latest.current = { open, focus, onBrowse, onActivity };

  const scrollToStation = useCallback(
    (i: number, smooth: boolean) => {
      const root = rootRef.current;
      const row = root?.querySelector<HTMLElement>('[data-st]');
      if (!root || !row) return;
      const size = horizontal ? row.offsetWidth : row.offsetHeight;
      if (!size) return;
      programmatic.current = true;
      clearTimeout(settleTimer.current);
      settleTimer.current = window.setTimeout(() => (programmatic.current = false), smooth ? 900 : 250);
      root.scrollTo({ [horizontal ? 'left' : 'top']: i * size, behavior: smooth ? 'smooth' : 'auto' });
    },
    [horizontal],
  );

  const wasOpen = useRef(false);
  useEffect(() => {
    if (!open) {
      wasOpen.current = false;
      return;
    }
    if (!wasOpen.current) {
      wasOpen.current = true;
      fromScroll.current = null;
      scrollToStation(focus, false);
      return;
    }
    if (fromScroll.current === focus) {
      fromScroll.current = null;
      return;
    }
    scrollToStation(focus, true);
  }, [open, focus, scrollToStation]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const cur = latest.current;
          if (!e.isIntersecting || programmatic.current || !cur.open) continue;
          const i = Number((e.target as HTMLElement).dataset.st);
          if (i === cur.focus) continue;
          fromScroll.current = i;
          cur.onBrowse(i);
        }
      },
      { root, rootMargin: horizontal ? '0px -49% 0px -49%' : '-49% 0px -49% 0px', threshold: 0 },
    );
    root.querySelectorAll('[data-st]').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [horizontal]);

  useEffect(() => () => clearTimeout(settleTimer.current), []);

  return (
    <>
      <div
        ref={rootRef}
        className="zoom-scroll"
        data-axis={axis}
        onScroll={() => {
          if (!programmatic.current && latest.current.open) latest.current.onActivity();
        }}
      >
        <div className="zoom-pad" />
        {STATIONS.map((s, i) => {
          const d = Math.abs(i - focus);
          return (
            <button
              key={s.id}
              className="zoom-row"
              data-st={i}
              data-focus={d === 0}
              data-sel={i === sel}
              aria-label={`Show ${s.name}`}
              onClick={() => onPick(i)}
              style={{ '--d': d, '--len': s.name.length } as CSSProperties}
            >
              <span className="zoom-line" />
              <span className="zoom-tick" />
              <span className="zoom-name">{s.name}</span>
              {i === sel && <span className="zoom-tag">Showing</span>}
            </button>
          );
        })}
        <div className="zoom-pad" />

        {/* One layer of trains over all the rows, so a train can pass from one station's row to the next. */}
        <AnimatePresence initial={false}>
          {open &&
            fleet.map((r) => (
              <m.span
                key={r.run}
                className="zoom-train"
                data-dir={r.direction}
                data-delayed={r.delayed}
                style={{ '--at': r.pos } as MotionStyle}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
              >
                <m.span
                  className="zoom-pop"
                  initial={{ scale: 0.3 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0.5 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 17 }}
                >
                  <Comet seed={r.run} />
                </m.span>
              </m.span>
            ))}
        </AnimatePresence>
      </div>
      <span className="zoom-marker" />
    </>
  );
}
