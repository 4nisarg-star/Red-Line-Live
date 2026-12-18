import type { CSSProperties } from 'react';
import { useMemo } from 'react';
import { useSize } from '../hooks/useSize';
import { dockDots } from '../lib/dock';
import { buildWindow } from '../lib/shape';
import type { Arrival } from '../lib/types';

interface Props {
  axis: 'v' | 'h';
  /** Index of the selected station */
  sel: number;
  arrivals: Arrival[] | null;
  now: number;
}

/** Kilometres of track shown each side of the station. At the line's pace that is about seventeen minutes of travel. */
const HALF_KM = 12;
const LANE = 5;
const TICK = 4;
const px = (n: number) => `${n.toFixed(1)}px`;

/**
 * Dock mode's map: a quiet close-up of the track around the selected station, like watching trains from a
 * plane. The next two trains each way drift toward the station and through it, timed to the numbers.
 */
export function DockMap({ axis, sel, arrivals, now }: Props) {
  const [ref, size] = useSize<HTMLDivElement>();
  const vertical = axis === 'v';
  const shape = useMemo(
    () => (size.w > 0 && size.h > 0 ? buildWindow(axis, size.w, size.h, sel, HALF_KM) : null),
    [axis, size.w, size.h, sel],
  );
  const dots = dockDots(arrivals, sel, now, HALF_KM);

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
          <svg className="strip-svg" width={shape.w} height={shape.h} viewBox={`0 0 ${shape.w} ${shape.h}`}>
            <path className="trk" d={shape.d} />
            <path className="trk-ticks" d={ticks} />
          </svg>

          <span className="dock-pulse" style={{ transform: `translate3d(${px(here.x)}, ${px(here.y)}, 0)` } as CSSProperties}>
            <i />
            <i />
          </span>
          <span className="mark mark-sel" style={{ transform: `translate3d(${px(here.x)}, ${px(here.y)}, 0)` }} />

          {dots.map((d) => {
            const p = shape.at(d.at);
            const lane = d.direction === 'north' ? -LANE : LANE;
            const x = vertical ? p.x + lane : p.x;
            const y = vertical ? p.y : p.y + lane;
            return (
              <span
                key={d.id}
                className="train dock-train"
                data-dir={d.direction}
                data-delayed={d.delayed}
                style={{ transform: `translate3d(${px(x)}, ${px(y)}, 0)`, opacity: d.opacity }}
              >
                <i />
              </span>
            );
          })}
        </>
      )}
    </div>
  );
}
