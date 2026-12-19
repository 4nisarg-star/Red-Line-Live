import type { AnimationPlaybackControls, MotionStyle, MotionValue } from 'motion/react';
import { AnimatePresence, animate, m, useMotionValueEvent, useReducedMotion } from 'motion/react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { STATIONS } from '../data/stations';
import type { Runner } from '../hooks/useFleet';
import { LAST, clampIndex } from '../lib/line';
import { FOLLOW, GLIDE, WHEEL_GAIN, releaseVelocity, restFor, rubber, settleSpring, type Sample } from '../lib/reel';
import { Comet } from './Comet';

interface Props {
  axis: 'v' | 'h';
  open: boolean;
  focus: number;
  sel: number;
  /** The running trains, drawn between the stations they are between */
  fleet: Runner[];
  /**
   * Where the list is centred, as a fractional station index. This list moves it, and the map's purple
   * ball reads it, so the two stay together to the pixel.
   */
  pos: MotionValue<number>;
  /** A station was tapped: show it */
  onPick: (index: number) => void;
  /** The list was moved so another station is now centred */
  onBrowse: (index: number) => void;
  /** The list is being moved or touched: keep it open */
  onActivity: () => void;
}

/** How far a pointer must travel before it counts as a drag and not a tap, in pixels. */
const SLOP = 6;

/** Who is moving the list: the person (and the settle after they let go), or the app (a key, a tap, opening). */
type Mode = 'idle' | 'user' | 'program';

/**
 * The pop-up zoom: a list of stations that moves like something with weight. There is no native scrolling
 * here. A finger, a wheel or a key sets one position, held in a motion value, and the rows are slid by it a
 * frame at a time. Let go and it is thrown a little further, then pulled toward the nearest station on a loose
 * spring, so it runs just past the stop and eases back. Pulled past either end it stretches like rubber and
 * springs back. Which station is centred follows the position, so the lit stretch of the skinny map and
 * its purple ball follow along without any scroll maths of their own.
 */
export function ZoomList({ axis, open, focus, sel, fleet, pos, onPick, onBrowse, onActivity }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const reelRef = useRef<HTMLDivElement>(null);
  const horizontal = axis === 'h';
  const reduced = useReducedMotion();

  /** Pixels from one station to the next, read from the rows themselves */
  const unit = useRef(0);
  const mode = useRef<Mode>('idle');
  const anim = useRef<AnimationPlaybackControls | null>(null);
  /** The station last handed to onBrowse, so a focus change we caused doesn't move the list again */
  const reported = useRef(focus);
  const latest = useRef({ open, focus, onBrowse, onActivity, reduced });
  latest.current = { open, focus, onBrowse, onActivity, reduced };

  const paint = useCallback(() => {
    const reel = reelRef.current;
    if (!reel) return;
    const px = -pos.get() * unit.current;
    reel.style.transform = horizontal ? `translate3d(${px}px, 0, 0)` : `translate3d(0, ${px}px, 0)`;
  }, [pos, horizontal]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const row = root.querySelector<HTMLElement>('[data-st]');
      if (row) unit.current = horizontal ? row.offsetWidth : row.offsetHeight;
      paint();
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [horizontal, paint]);

  useMotionValueEvent(pos, 'change', () => {
    paint();
    if (mode.current !== 'user') return;
    const i = clampIndex(Math.round(pos.get()));
    if (i === reported.current) return;
    reported.current = i;
    latest.current.onBrowse(i);
  });

  /** Moves the position to a station on a spring. A person who asked for less motion just gets there. */
  const spring = useCallback(
    (target: number, tune: { stiffness: number; damping: number }, who: Mode, velocity = pos.getVelocity()) => {
      anim.current?.stop();
      mode.current = who;
      if (latest.current.reduced) {
        pos.jump(target);
        mode.current = 'idle';
        return;
      }
      anim.current = animate(pos, target, {
        type: 'spring',
        ...tune,
        velocity,
        restDelta: 4e-4,
        restSpeed: 8e-3,
        onComplete: () => {
          mode.current = 'idle';
        },
      });
    },
    [pos],
  );

  const letGo = useCallback(
    (v: number) => {
      const from = pos.get();
      const rest = restFor(from, v, LAST);
      reported.current = clampIndex(Math.round(from));
      spring(rest.target, settleSpring(rest.target - from, rest.edge), 'user', v);
    },
    [pos, spring],
  );

  // Opening centres the list on its station, by gliding there; after that, a station set from outside (a key
  // on the map, a tap on a row) is glided to. A move the list made itself has already updated `reported`.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (!open) {
      wasOpen.current = false;
      anim.current?.stop();
      mode.current = 'idle';
      return;
    }
    if (!wasOpen.current) {
      wasOpen.current = true;
      reported.current = focus;
      spring(focus, GLIDE, 'program');
      return;
    }
    if (mode.current === 'user' || reported.current === focus) return;
    reported.current = focus;
    spring(focus, GLIDE, 'program');
  }, [open, focus, spring]);

  // The wheel needs a listener that can cancel the page's own scroll, which React's onWheel can't.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let aim = 0;
    let turning = false;
    let timer = 0;
    const onWheel = (e: WheelEvent) => {
      if (!latest.current.open) return;
      e.preventDefault();
      const px = unit.current || 100;
      const raw = horizontal && Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const dist = raw * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? px * 3 : 1);
      if (!turning) {
        turning = true;
        aim = pos.get();
      }
      aim = Math.max(-0.3, Math.min(LAST + 0.3, aim + (dist / px) * WHEEL_GAIN));
      spring(aim, FOLLOW, 'user');
      latest.current.onActivity();
      clearTimeout(timer);
      // When the wheel stops, settle on a station like any other release.
      timer = window.setTimeout(() => {
        turning = false;
        letGo(pos.getVelocity() * 0.5);
      }, 120);
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      root.removeEventListener('wheel', onWheel);
      clearTimeout(timer);
    };
  }, [horizontal, pos, spring, letGo]);

  // Dragging. Capture waits until the pointer has really moved, so a plain tap still reaches its row.
  const drag = useRef<{ id: number; from: number; start: number; moved: boolean; samples: Sample[] } | null>(null);
  const justDragged = useRef(false);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    anim.current?.stop();
    drag.current = { id: e.pointerId, from: horizontal ? e.clientX : e.clientY, start: pos.get(), moved: false, samples: [] };
    latest.current.onActivity();
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const delta = (horizontal ? e.clientX : e.clientY) - d.from;
    if (!d.moved) {
      if (Math.abs(delta) < SLOP) return;
      d.moved = true;
      mode.current = 'user';
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const p = rubber(d.start - delta / (unit.current || 100), LAST);
    pos.set(p);
    const t = performance.now();
    d.samples.push({ t, p });
    if (d.samples.length > 12) d.samples.shift();
    latest.current.onActivity();
  };

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    // The click that follows a drag is not a tap on a row.
    justDragged.current = true;
    window.setTimeout(() => (justDragged.current = false), 0);
    letGo(releaseVelocity(d.samples, performance.now()));
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const back = horizontal ? 'ArrowLeft' : 'ArrowUp';
    const forward = horizontal ? 'ArrowRight' : 'ArrowDown';
    if (e.key !== back && e.key !== forward) return;
    e.preventDefault();
    latest.current.onBrowse(clampIndex(latest.current.focus + (e.key === forward ? 1 : -1)));
  };

  return (
    <>
      <div
        ref={rootRef}
        className="zoom-scroll"
        data-axis={axis}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
        // Focusing a row would make the browser scroll this clipped box to reveal it, which would knock the rows out of place.
        onScroll={(e) => {
          e.currentTarget.scrollTop = 0;
          e.currentTarget.scrollLeft = 0;
        }}
      >
        <div ref={reelRef} className="zoom-reel">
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
                onClick={() => {
                  if (!justDragged.current) onPick(i);
                }}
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
      </div>
      <span className="zoom-marker" />
    </>
  );
}
