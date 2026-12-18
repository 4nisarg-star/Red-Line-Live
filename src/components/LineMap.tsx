import type { CSSProperties, KeyboardEvent, MouseEvent, WheelEvent } from 'react';
import { useEffect, useMemo, useRef } from 'react';
import { STATIONS } from '../data/stations';
import type { Glider } from '../hooks/useGlide';
import { useSize } from '../hooks/useSize';
import { LABEL_REACH, litSpan, spreadLabels } from '../lib/line';
import { buildShape, type Shape } from '../lib/shape';

interface Props {
  /** 'v' is the tall map on the left of wide screens, 'h' the strip along the bottom of tall ones */
  axis: 'v' | 'h';
  sel: number;
  focus: number;
  open: boolean;
  gliders: Glider[];
  onOpenAt: (index: number) => void;
  onMove: (delta: number) => void;
}

/** Sideways distance between the two directions of travel, in pixels. */
const LANE = 5;
const TICK = 4;
/** Width of one letter of a map label, in px: 10px mono type plus its letter-spacing. Keep in step with .strip-name. */
const NAME_CH = 6.8;

const px = (n: number) => `${n.toFixed(1)}px`;

/**
 * The map of the whole line, drawn at the track's real shape. Each running train is a glowing dot that
 * travels along it, and a lit stretch follows the station being browsed. Names stay hidden until the
 * zoom is open, then only the ones near the browsed station show. Tapping it opens the zoom, and
 * scrolling over it steps through stations.
 */
export function LineMap({ axis, sel, focus, open, gliders, onOpenAt, onMove }: Props) {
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

  // When the box changes size the dots should snap to their new places, not drift there over seconds.
  const sizeKey = `${size.w}x${size.h}`;
  const lastSize = useRef(sizeKey);
  const resized = lastSize.current !== sizeKey;
  useEffect(() => {
    lastSize.current = sizeKey;
  });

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
      {shape && <Drawing shape={shape} sel={sel} focus={focus} open={open} gliders={gliders} snap={resized} />}
    </button>
  );
}

interface DrawingProps {
  shape: Shape;
  sel: number;
  focus: number;
  open: boolean;
  gliders: Glider[];
  snap: boolean;
}

function Drawing({ shape, sel, focus, open, gliders, snap }: DrawingProps) {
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

  return (
    <>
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

      <span className="mark mark-sel" style={mark(sel)} />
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

      {gliders.map((g) => {
        const p = shape.at(g.at);
        const lane = g.direction === 'north' ? -LANE : LANE;
        const x = vertical ? p.x + lane : p.x;
        const y = vertical ? p.y : p.y + lane;
        return (
          <span
            key={g.run}
            className="train"
            data-dir={g.direction}
            data-delayed={g.delayed}
            style={{ transform: `translate3d(${px(x)}, ${px(y)}, 0)`, transitionDuration: snap ? '0ms' : `${Math.round(g.ms)}ms` }}
          >
            <i />
          </span>
        );
      })}
    </>
  );
}
