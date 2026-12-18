import type { CSSProperties, KeyboardEvent, MouseEvent, WheelEvent } from 'react';
import { useRef } from 'react';
import { STATIONS } from '../data/stations';
import { useSize } from '../hooks/useSize';
import { LAST, clampIndex, labelStep, litRange, showLabel, type TrainMark } from '../lib/line';

interface Props {
  /** 'v' is the tall map on the left of wide screens, 'h' the strip along the bottom of tall ones */
  axis: 'v' | 'h';
  sel: number;
  focus: number;
  open: boolean;
  marks: TrainMark[];
  onOpenAt: (index: number) => void;
  onMove: (delta: number) => void;
}

const pct = (n: number) => `${n}%`;

/**
 * The skinny map: the whole line in one glance, with every running train and a lit stretch that
 * follows the station being browsed. Tapping it opens the zoom, and scrolling over it steps through stations.
 */
export function LineMap({ axis, sel, focus, open, marks, onOpenAt, onMove }: Props) {
  const [ref, size] = useSize<HTMLButtonElement>();
  const lastWheel = useRef(0);
  const lit = litRange(focus, open);
  const vertical = axis === 'v';
  const step = vertical ? labelStep(size.h) : 1;

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    // A keyboard "click" has no position, so open on the committed station.
    if (e.detail === 0) return onOpenAt(sel);
    const r = e.currentTarget.getBoundingClientRect();
    const f = vertical ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
    onOpenAt(clampIndex(Math.round(f * LAST)));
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
      onClick={onClick}
      onWheel={onWheel}
      onKeyDown={onKey}
      aria-label="Open the zoomed map. Arrow keys step through stations."
    >
      <span className="strip-line" />
      <span className="strip-lit" style={{ '--a': pct(lit.start), '--s': pct(lit.size) } as CSSProperties} />

      {marks.map((m) => (
        <span
          key={m.run}
          className="strip-train"
          data-dir={m.direction}
          data-delayed={m.delayed}
          style={{ '--at': pct((m.at / LAST) * 100) } as CSSProperties}
        />
      ))}

      {STATIONS.map((s, i) => (
        <span
          key={s.id}
          className="strip-stn"
          data-focus={i === focus}
          data-sel={i === sel}
          style={{ '--at': pct((i / LAST) * 100) } as CSSProperties}
        >
          <span className="strip-tick" />
          {vertical && showLabel(i, step, focus, sel) && <span className="strip-name">{s.name}</span>}
        </span>
      ))}

      {!vertical && (
        <>
          <span
            className="strip-float"
            style={{ '--at': pct((focus / LAST) * 100), '--hw': `${(STATIONS[focus].name.length * 0.42).toFixed(2)}em` } as CSSProperties}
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
    </button>
  );
}
