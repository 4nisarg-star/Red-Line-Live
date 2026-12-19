import type { MotionValue } from 'motion/react';
import { AnimatePresence, m, motionValue, useAnimationFrame } from 'motion/react';
import type { CSSProperties, KeyboardEvent, MouseEvent, WheelEvent } from 'react';
import { useMemo, useRef } from 'react';
import { STATIONS } from '../data/stations';
import type { Runner } from '../hooks/useFleet';
import { useSize } from '../hooks/useSize';
import type { Tier } from '../lib/chicago';
import { LABEL_REACH, LAST, litSpan, spreadLabels } from '../lib/line';
import { placeOn } from '../lib/place';
import { buildShape, type Shape } from '../lib/shape';
import { spread } from '../lib/spread';
import { TRAIL_PX, trailPath } from '../lib/trail';
import { Backdrop } from './Backdrop';
import { Comet } from './Comet';

interface Props {
  /** 'v' is the tall map on the left of wide screens, 'h' the strip along the bottom of tall ones */
  axis: 'v' | 'h';
  sel: number;
  focus: number;
  open: boolean;
  fleet: Runner[];
  onOpenAt: (index: number) => void;
  onMove: (delta: number) => void;
}

/** Sideways distance from the track to each direction's lane, in pixels. */
const LANE = 6;
/** Trains in the same lane are kept at least this far apart, so one dot is never on top of another. */
const GAP_PX = 15;
const TICK = 4;
/** Width of one letter of a map label, in px, at the system font's 11px. Keep in step with .strip-name. */
const NAME_CH = 6.2;

/** The map of the whole line is small, so the backdrop keeps to the streets that matter. */
const BACKDROP_TIERS: Tier[] = ['c1', 'c2', 'riv'];

const px = (n: number) => `${n.toFixed(1)}px`;

/**
 * The map of the whole line, drawn at the track's real shape. Each running train is a glowing dot that
 * travels along it, and a lit stretch follows the station being browsed. Names stay hidden until the
 * zoom is open, then only the ones near the browsed station show. Tapping it opens the zoom, and
 * scrolling over it steps through stations.
 */
export function LineMap({ axis, sel, focus, open, fleet, onOpenAt, onMove }: Props) {
  const [ref, size] = useSize<HTMLButtonElement>();
  const lastWheel = useRef(0);
  const vertical = axis === 'v';
  const ready = size.w > 0 && size.h > 0;

  const shape = useMemo<Shape | null>(() => {
    if (!ready) return null;
    return vertical
      ? buildShape('v', size.w, size.h, { padAlong: 18, padAcross: 24, maxSpread: Math.min(size.w * 0.5, 130) })
      : buildShape('h', size.w, size.h, { padAlong: 6, padAcross: 8, maxSpread: Math.min(size.h - 16, 64) });
  }, [ready, vertical, size.w, size.h]);

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    // A keyboard "click" has no position, so open on the committed station.
    if (e.detail === 0 || !shape) return onOpenAt(sel);
    const r = e.currentTarget.getBoundingClientRect();
    onOpenAt(shape.nearest(e.clientX - r.left, e.clientY - r.top));
  };

  const onWheel = (e: WheelEvent<HTMLButtonElement>) => {
    const t = Date.now();
    if (t - lastWheel.current < 160) return;
    lastWheel.current = t;
    onMove(e.deltaY > 0 ? 1 : -1);
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const back = vertical ? 'ArrowUp' : 'ArrowLeft';
    const forward = vertical ? 'ArrowDown' : 'ArrowRight';
    if (e.key !== back && e.key !== forward) return;
    e.preventDefault();
    onMove(e.key === forward ? 1 : -1);
  };

  return (
    <button
      ref={ref}
      className="strip"
      data-axis={axis}
      data-open={open}
      onClick={onClick}
      onWheel={onWheel}
      onKeyDown={onKey}
      aria-label="Open the zoomed map. Arrow keys step through stations."
    >
      {shape && <Drawing shape={shape} sel={sel} focus={focus} open={open} fleet={fleet} />}
    </button>
  );
}

interface DrawingProps {
  shape: Shape;
  sel: number;
  focus: number;
  open: boolean;
  fleet: Runner[];
}

/** What a train's marker is moved with: set every frame, never through React. */
interface Rig {
  x: MotionValue<number>;
  y: MotionValue<number>;
  deg: MotionValue<number>;
  /** The marker's tail, once drawn. Its shape is set every frame to follow the track. */
  tail: SVGPathElement | null;
  setTail: (path: SVGPathElement | null) => void;
}

function Drawing({ shape, sel, focus, open, fleet }: DrawingProps) {
  const vertical = shape.axis === 'v';
  const lit = litSpan(focus, open);
  const a = shape.arc(lit.from);
  const b = shape.arc(lit.to);

  // One path of short crossbars, one per station.
  const ticks = shape.stations
    .map((p) => {
      const x = Math.round(p.x) + 0.5;
      const y = Math.round(p.y) + 0.5;
      return vertical ? `M${x - TICK} ${y}h${TICK * 2}` : `M${x} ${y - TICK}v${TICK * 2}`;
    })
    .join('');

  const at = (i: number) => shape.stations[i];
  const mark = (i: number) => ({ transform: `translate3d(${px(at(i).x)}, ${px(at(i).y)}, 0)` }) as CSSProperties;
  const room = (p: { x: number }, i: number) => {
    const width = STATIONS[i].name.length * NAME_CH;
    // Right of the track if the name fits there, else left if it fits there, else wherever there is more room.
    if (p.x + 14 + width <= shape.w - 4) return 'right';
    if (p.x - 14 - width >= 4) return 'left';
    return p.x < shape.w - p.x ? 'right' : 'left';
  };

  const labelY = vertical ? spreadLabels(shape.stations.map((p) => p.y), focus, LABEL_REACH, 15) : [];
  const focusPt = at(focus);
  const hw = STATIONS[focus].name.length * 0.42;

  const rigs = useRef(new Map<string, Rig>());
  const rigFor = (r: Runner): Rig => {
    let rig = rigs.current.get(r.run);
    if (!rig) {
      const p = placeOn(shape, r.pos.get(), r.direction, LANE);
      const made: Rig = {
        x: motionValue(p.x),
        y: motionValue(p.y),
        deg: motionValue(p.deg),
        tail: null,
        setTail: (path) => {
          made.tail = path;
        },
      };
      rig = made;
      rigs.current.set(r.run, rig);
    }
    return rig;
  };

  // Each frame, read where every train is, push any that crowd each other apart, and place the markers.
  useAnimationFrame(() => {
    const px = (f: number) => {
      const a = shape.at(Math.max(0, f - 0.5));
      const b = shape.at(Math.min(LAST, f + 0.5));
      return Math.max(2, Math.hypot(b.x - a.x, b.y - a.y));
    };
    const gap = (f: number) => GAP_PX / px(f);
    for (const dir of ['north', 'south'] as const) {
      const lane = fleet.filter((r) => r.direction === dir);
      const at = lane.map((r) => r.pos.get());
      const apart = spread(at, gap, 0, LAST);
      lane.forEach((r, i) => {
        const rig = rigFor(r);
        const p = placeOn(shape, apart[i], dir, LANE);
        rig.x.set(p.x);
        rig.y.set(p.y);
        rig.deg.set(p.deg);
        rig.tail?.setAttribute('d', trailPath(shape, p, apart[i], dir, LANE, TRAIL_PX));
      });
    }
    // Forget the markers of trains that have gone. Ones still playing their exit keep their own values.
    if (rigs.current.size > fleet.length + 8) {
      const live = new Set(fleet.map((r) => r.run));
      for (const run of rigs.current.keys()) if (!live.has(run)) rigs.current.delete(run);
    }
  });

  return (
    <>
      <Backdrop shape={shape} tiers={BACKDROP_TIERS} />
      <svg className="strip-svg" width={shape.w} height={shape.h} viewBox={`0 0 ${shape.w} ${shape.h}`} aria-hidden="true">
        <path className="trk" d={shape.d} />
        <path className="trk-ticks" d={ticks} />
        <path
          className="trk-lit"
          d={shape.d}
          pathLength={1}
          style={{ strokeDasharray: `${(b - a).toFixed(4)} 2`, strokeDashoffset: (-a).toFixed(4) }}
        />
      </svg>

      {/* The station being tracked: a thin outline round the track, with a ring that spreads out now and then. */}
      <span className="mark-pulse" style={mark(sel)} aria-hidden="true">
        <i />
        <i />
      </span>
      <span className="mark mark-sel tracked" style={mark(sel)} />
      <span className="mark mark-focus" data-on={open} style={mark(focus)} />

      {vertical &&
        STATIONS.map((s, i) => {
          const d = Math.abs(i - focus);
          const p = at(i);
          const side = room(p, i);
          const style: CSSProperties =
            side === 'right' ? { left: px(p.x + 14), top: px(labelY[i]) } : { right: px(shape.w - p.x + 14), top: px(labelY[i]) };
          return (
            <span
              key={s.id}
              className="strip-name"
              data-side={side}
              data-d={open && d <= LABEL_REACH ? d : 'x'}
              data-sel={i === sel}
              style={style}
            >
              {s.name}
            </span>
          );
        })}

      {!vertical && (
        <>
          <span
            className="strip-float"
            data-on={open}
            style={{ '--cx': px(focusPt.x), '--hw': `${hw.toFixed(2)}em` } as CSSProperties}
          >
            {STATIONS[focus].name}
          </span>
          <span className="strip-end" data-end="start">
            Howard
          </span>
          <span className="strip-end" data-end="end">
            95th
          </span>
        </>
      )}

      <AnimatePresence>
        {fleet.map((r) => {
          const rig = rigFor(r);
          return (
            <m.span
              key={r.run}
              className="train"
              data-dir={r.direction}
              data-delayed={r.delayed}
              style={{ x: rig.x, y: rig.y, rotate: rig.deg }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
            >
              <m.span
                className="train-pop"
                initial={{ scale: 0.2 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0.4 }}
                transition={{ type: 'spring', stiffness: 380, damping: 17 }}
              >
                <Comet seed={r.run} onTail={rig.setTail} />
              </m.span>
            </m.span>
          );
        })}
      </AnimatePresence>
    </>
  );
}
