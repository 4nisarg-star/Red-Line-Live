import { m, useAnimationFrame, useMotionValue, useSpring } from 'motion/react';
import type { CSSProperties } from 'react';
import { useMemo, useRef } from 'react';
import { useSize } from '../hooks/useSize';
import type { Tier } from '../lib/chicago';
import { dockPicks, dockPosition } from '../lib/dock';
import { placeOn } from '../lib/place';
import { buildWindow, type Shape } from '../lib/shape';
import { TRAIL_PX, trailPath } from '../lib/trail';
import type { Arrival } from '../lib/types';
import { Backdrop } from './Backdrop';
import { Comet } from './Comet';

interface Props {
  axis: 'v' | 'h';
  /** Index of the selected station */
  sel: number;
  arrivals: Arrival[] | null;
}

/** Kilometres of track shown each side of the station. At the line's pace that is about seventeen minutes of travel. */
export const HALF_KM = 12;
const LANE = 6;
const TICK = 4;
/** The close-up has room for every street tier. */
const BACKDROP_TIERS: Tier[] = ['c1', 'c2', 'c3', 'riv'];

const px = (n: number) => `${n.toFixed(1)}px`;

/**
 * Dock mode's map: a quiet close-up of the track around the selected station, like watching trains from a
 * plane. The next two trains each way drift toward the station and through it, timed to the numbers.
 */
export function DockMap({ axis, sel, arrivals }: Props) {
  const [ref, size] = useSize<HTMLDivElement>();
  const vertical = axis === 'v';
  const shape = useMemo(
    () => (size.w > 0 && size.h > 0 ? buildWindow(axis, size.w, size.h, sel, HALF_KM) : null),
    [axis, size.w, size.h, sel],
  );
  const picks = dockPicks(arrivals);

  const ticks = shape
    ? shape.stations
        .map((p, i) => {
          if (i === sel) return '';
          const x = Math.round(p.x) + 0.5;
          const y = Math.round(p.y) + 0.5;
          return vertical ? `M${x - TICK} ${y}h${TICK * 2}` : `M${x} ${y - TICK}v${TICK * 2}`;
        })
        .join('')
    : '';
  const here = shape?.stations[sel];

  return (
    <div ref={ref} className="strip dock-map" data-axis={axis} aria-hidden="true">
      {shape && here && (
        <>
          <Backdrop shape={shape} tiers={BACKDROP_TIERS} />
          <svg className="strip-svg" width={shape.w} height={shape.h} viewBox={`0 0 ${shape.w} ${shape.h}`}>
            <path className="trk" d={shape.d} />
            <path className="trk-ticks" d={ticks} />
          </svg>

          <span className="dock-pulse" style={{ transform: `translate3d(${px(here.x)}, ${px(here.y)}, 0)` } as CSSProperties}>
            <i />
            <i />
          </span>
          <span className="mark mark-sel" style={{ transform: `translate3d(${px(here.x)}, ${px(here.y)}, 0)` }} />

          {picks.map((a) => (
            <DockTrain key={`${sel}:${a.id}`} arrival={a} sel={sel} shape={shape} />
          ))}
        </>
      )}
    </div>
  );
}

/** Same soft spring as the board's trains: a revised arrival time glides the dot to its new place. */
const SPRING = { stiffness: 30, damping: 11, restDelta: 5e-5, restSpeed: 5e-5 };

/**
 * One train on the close-up. Where it is follows from the clock and its arrival time, asked again every
 * frame, so it drifts toward the station in step with the numbers. A spring follows that, which smooths
 * over it when the feed revises the arrival time.
 */
function DockTrain({ arrival, sel, shape }: { arrival: Arrival; sel: number; shape: Shape }) {
  const first = dockPosition(arrival, sel, Date.now(), HALF_KM);
  const start = placeOn(shape, first.at, arrival.direction, LANE);
  const src = useMotionValue(first.at);
  const pos = useSpring(src, SPRING);
  const x = useMotionValue(start.x);
  const y = useMotionValue(start.y);
  const deg = useMotionValue(start.deg);
  const fade = useMotionValue(first.opacity);
  const tail = useRef<SVGPathElement | null>(null);
  const setTail = useRef((path: SVGPathElement | null) => {
    tail.current = path;
  }).current;

  useAnimationFrame(() => {
    const d = dockPosition(arrival, sel, Date.now(), HALF_KM);
    src.set(d.at);
    fade.set(d.opacity);
    const here = pos.get();
    const p = placeOn(shape, here, arrival.direction, LANE);
    x.set(p.x);
    y.set(p.y);
    deg.set(p.deg);
    tail.current?.setAttribute('d', trailPath(shape, p, here, arrival.direction, LANE, TRAIL_PX));
  });

  return (
    <m.span
      className="train dock-train"
      data-dir={arrival.direction}
      data-delayed={arrival.delayed}
      style={{ x, y, rotate: deg, opacity: fade }}
    >
      <span className="train-pop">
        <Comet seed={arrival.id} onTail={setTail} />
      </span>
    </m.span>
  );
}
