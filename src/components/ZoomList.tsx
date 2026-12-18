import type { CSSProperties } from 'react';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { STATIONS } from '../data/stations';
import type { TrainMark } from '../lib/line';

interface Props {
  axis: 'v' | 'h';
  open: boolean;
  focus: number;
  sel: number;
  marks: TrainMark[];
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
export function ZoomList({ axis, open, focus, sel, marks, onPick, onBrowse, onActivity }: Props) {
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

  // Trains drawn on the row of the station they are nearest to, offset by how far past it they are.
  const trainsAt = useMemo(() => {
    const by = new Map<number, TrainMark[]>();
    for (const m of marks) {
      const i = Math.round(m.at);
      by.set(i, [...(by.get(i) ?? []), m]);
    }
    return by;
  }, [marks]);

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
              {(trainsAt.get(i) ?? []).map((m) => (
                <span
                  key={m.run}
                  className="zoom-train"
                  data-dir={m.direction}
                  data-delayed={m.delayed}
                  style={{ '--off': m.at - i } as CSSProperties}
                />
              ))}
            </button>
          );
        })}
        <div className="zoom-pad" />
      </div>
      <span className="zoom-marker" />
    </>
  );
}
