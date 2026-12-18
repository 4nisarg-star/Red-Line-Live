import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { STATIONS, stationIndex } from '../data/stations';
import { MAP_H, MAP_W, UNITS_PER_KM, networkDotPath, networkPath, project, stationPoints, trackPath } from '../lib/geometry';
import { ROADS, type Chunk } from '../lib/roads';
import type { Train } from '../lib/types';

export type MapMode = 'focus' | 'overview';

/** Stations that keep their name in the zoomed-out view, in priority order. */
const LANDMARKS = ['40900', '40540', '41320', '41220', '41450', '41090', '41400', '40190', '40910', '40450'];

/** How much ground the focused view shows along its shorter side. */
const FOCUS_KM = 3.4;
/** Above this zoom the smaller collector streets fade in. */
const DETAIL_ZOOM = 2.6;

/** Everything that glows or labels is sized in screen pixels, so it looks the same at every zoom. */
const LABEL_PX = 10.5;
const LANE_PX = 4.5;
const TAIL_PX = 11;

interface Cam {
  /** screen pixels per map unit */
  s: number;
  /** map point held at the centre of the free area */
  cx: number;
  cy: number;
}
interface Free {
  l: number;
  t: number;
  r: number;
  b: number;
}

interface Props {
  trains: Train[] | null;
  selectedId: string;
  mode: MapMode;
  onSelect: (id: string) => void;
  /** station id -> runs that are delayed on approach to it */
  delayed: Map<string, string[]>;
}

interface Label {
  id: string;
  x: number;
  y: number;
  left: boolean;
  text: string;
  width: number;
  height: number;
  selected: boolean;
  delayText?: string;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function planLabels(
  selectedId: string,
  delayed: Map<string, string[]>,
  font: number,
  view: { x0: number; y0: number; x1: number; y1: number },
  center: { x: number; y: number },
): Label[] {
  const near = STATIONS.map((s, i) => ({ id: s.id, d: Math.hypot(stationPoints[i].x - center.x, stationPoints[i].y - center.y) }))
    .sort((a, b) => a.d - b.d)
    .map((n) => n.id);
  const order = [selectedId, ...delayed.keys(), ...LANDMARKS, ...near];
  const seen = new Set<string>();
  const out: Label[] = [];

  for (const id of order) {
    if (seen.has(id)) continue;
    seen.add(id);
    const idx = stationIndex.get(id);
    if (idx == null) continue;
    const p = stationPoints[idx];
    if (p.x < view.x0 - font * 4 || p.x > view.x1 + font * 4 || p.y < view.y0 - font * 2 || p.y > view.y1 + font * 2) continue;

    const selected = id === selectedId;
    const runs = delayed.get(id);
    const text = STATIONS[idx].name;
    const height = runs ? font * 2.4 : font * 1.4;
    const width = text.length * font * 0.68 + font * 1.5;

    // Skip a label that would sit on top of one we already placed.
    if (out.some((l) => Math.abs(l.y - p.y) < (l.height + height) / 2)) continue;

    out.push({
      id,
      x: p.x,
      y: idx === 0 ? p.y - font * 1.05 : p.y,
      left: p.x + font * 1.15 + width > view.x1 - font * 0.5,
      text,
      width,
      height,
      selected,
      delayText: runs ? `Delayed, run ${runs.join(', ')}` : undefined,
    });
  }
  return out;
}

/** The dim backdrop: roads, rivers and the rest of the L. Memoised so zooming only moves the viewBox. */
const Backdrop = memo(function Backdrop({ view, detail }: { view: { x0: number; y0: number; x1: number; y1: number }; detail: boolean }) {
  const show = (cs: Chunk[]) =>
    cs.filter((c) => c.x1 >= view.x0 && c.x0 <= view.x1 && c.y1 >= view.y0 && c.y0 <= view.y1);
  return (
    <g aria-hidden>
      <g className="rd rd-riv">
        {show(ROADS.riv).map((c) => (
          <path key={c.id} d={c.d} />
        ))}
      </g>
      <g className={`rd rd-c3${detail ? ' on' : ''}`}>
        {show(ROADS.c3).map((c) => (
          <path key={c.id} d={c.d} />
        ))}
      </g>
      <g className="rd rd-c2">
        {show(ROADS.c2).map((c) => (
          <path key={c.id} d={c.d} />
        ))}
      </g>
      <g className="rd rd-c1">
        {show(ROADS.c1).map((c) => (
          <path key={c.id} d={c.d} />
        ))}
      </g>
      <path className="net-line" d={networkPath} />
      <path className="net-dots" d={networkDotPath} />
    </g>
  );
});

export function TrackMap({ trains, selectedId, mode, onSelect, delayed }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ W: 0, H: 0 });
  const [free, setFree] = useState<Free>({ l: 0, t: 0, r: 0, b: 0 });
  const [cam, setCam] = useState<Cam | null>(null);
  const camRef = useRef<Cam | null>(null);
  const raf = useRef(0);
  const last = useRef({ selectedId, mode, intro: true });

  // Measure the screen and the strip between the header and the arrivals panel.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const measure = () => {
      const r = svg.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const top = document.querySelector('.top')?.getBoundingClientRect();
      const panel = document.querySelector('.panel')?.getBoundingClientRect();
      let f: Free = { l: 8, t: 8, r: r.width - 8, b: r.height - 8 };
      if (top && panel) {
        if (panel.left > r.width * 0.4) f = { l: top.right - r.left + 14, t: 8, r: panel.left - r.left - 14, b: r.height - 8 };
        else f = { l: 8, t: top.bottom - r.top + 10, r: r.width - 8, b: panel.top - r.top - 10 };
      }
      setSize({ W: r.width, H: r.height });
      setFree((prev) => (prev.l === f.l && prev.t === f.t && prev.r === f.r && prev.b === f.b ? prev : f));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    for (const sel of ['.top', '.panel']) {
      const el = document.querySelector(sel);
      if (el) ro.observe(el);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const selIdx = stationIndex.get(selectedId) ?? 0;
  const sel = stationPoints[selIdx];
  const fw = free.r - free.l;
  const fh = free.b - free.t;

  const overviewCam = useMemo<Cam | null>(
    () => (fw > 0 && fh > 0 ? { s: Math.min(fw / MAP_W, fh / MAP_H), cx: MAP_W / 2, cy: MAP_H / 2 } : null),
    [fw, fh],
  );
  const focusCam = useMemo<Cam | null>(() => {
    if (!overviewCam) return null;
    return { s: Math.max(Math.min(fw, fh) / (FOCUS_KM * UNITS_PER_KM), overviewCam.s), cx: sel.x, cy: sel.y };
  }, [overviewCam, fw, fh, sel.x, sel.y]);
  const target = mode === 'overview' ? overviewCam : focusCam;

  const flyTo = useCallback(
    (to: Cam, base: number) => {
      cancelAnimationFrame(raf.current);
      const from = camRef.current;
      const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!from || reduce || base <= 0) {
        camRef.current = to;
        setCam(to);
        return;
      }
      const dist = Math.hypot(to.cx - from.cx, to.cy - from.cy);
      const lo = Math.log(from.s);
      const hi = Math.log(to.s);
      // Fly: pull back a little over long hops so the move reads as travel, then settle in.
      const arc = Math.min(0.9, Math.log(1 + (dist * Math.min(from.s, to.s)) / Math.max(1, Math.min(fw, fh))) * 0.5);
      const ms = base + arc * 700;
      const t0 = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / ms);
        const e = ease(t);
        const next: Cam = {
          s: Math.exp(lo + (hi - lo) * e - arc * Math.sin(Math.PI * e)),
          cx: from.cx + (to.cx - from.cx) * e,
          cy: from.cy + (to.cy - from.cy) * e,
        };
        camRef.current = next;
        setCam(next);
        if (t < 1) raf.current = requestAnimationFrame(step);
      };
      raf.current = requestAnimationFrame(step);
    },
    [fw, fh],
  );

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // Intro: open on the whole city, then fly into the selected station.
  // After that, a new station or mode gets a full fly; a layout change (panel opening) gets a quick settle.
  useEffect(() => {
    if (!target || !overviewCam) return;
    const l = last.current;
    if (l.intro) {
      l.intro = false;
      camRef.current = overviewCam;
      setCam(overviewCam);
      if (mode === 'focus') {
        const id = window.setTimeout(() => flyTo(target, 1300), 450);
        return () => window.clearTimeout(id);
      }
      return;
    }
    const changed = l.selectedId !== selectedId || l.mode !== mode;
    l.selectedId = selectedId;
    l.mode = mode;
    flyTo(target, changed ? 950 : 380);
  }, [target, overviewCam, selectedId, mode, flyTo]);

  const view = useMemo(() => {
    if (!cam || size.W === 0) return null;
    const fx = (free.l + free.r) / 2;
    const fy = (free.t + free.b) / 2;
    const x0 = cam.cx - fx / cam.s;
    const y0 = cam.cy - fy / cam.s;
    return { x0, y0, x1: x0 + size.W / cam.s, y1: y0 + size.H / cam.s, w: size.W / cam.s, h: size.H / cam.s };
  }, [cam, size, free]);

  const k = cam ? 1 / cam.s : 1;
  const font = LABEL_PX * k;
  const detail = !!cam && cam.s > DETAIL_ZOOM;

  // Backdrop only re-renders when its visible window moves meaningfully.
  const backdropView = useMemo(() => {
    if (!view) return { x0: 0, y0: 0, x1: MAP_W, y1: MAP_H };
    const m = Math.max(view.w, view.h) * 0.15;
    return { x0: view.x0 - m, y0: view.y0 - m, x1: view.x1 + m, y1: view.y1 + m };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view && Math.round(view.x0 / 8), view && Math.round(view.y0 / 8), view && Math.round(view.w / 8), view && Math.round(view.h / 8)]);

  const labels = useMemo(
    () =>
      view
        ? planLabels(selectedId, delayed, font, view, { x: view.x0 + view.w / 2, y: view.y0 + view.h / 2 })
        : [],
    [selectedId, delayed, font, view],
  );

  const placed = useMemo(() => {
    const list = (trains ?? []).map((t) => {
      const q = project(t.lat, t.lon);
      return { train: t, q, south: t.direction === 'south' };
    });
    // Trains running the same way that are close together fan out into extra lanes instead of stacking.
    const s = cam?.s ?? 1;
    return list.map((a, i) => {
      let lane = 0;
      for (let j = 0; j < i; j++) {
        const b = list[j];
        if (b.south === a.south && Math.hypot(a.q.x - b.q.x, a.q.y - b.q.y) * s < 9) lane++;
      }
      const side = a.south ? 1 : -1;
      const dir = a.south ? 1 : -1;
      const off = (LANE_PX + lane * 5) * side;
      return {
        train: a.train,
        x: a.q.x,
        y: a.q.y,
        lx: -a.q.ty * off,
        ly: a.q.tx * off,
        tx: -a.q.tx * dir * TAIL_PX,
        ty: -a.q.ty * dir * TAIL_PX,
      };
    });
  }, [trains, cam?.s]);

  return (
    <svg
      ref={svgRef}
      className="trackmap"
      viewBox={view ? `${view.x0} ${view.y0} ${view.w} ${view.h}` : `0 0 ${MAP_W} ${MAP_H}`}
      preserveAspectRatio="none"
      role="group"
      aria-label={`Red Line map with ${trains?.length ?? 0} trains`}
    >
      <defs>
        <filter id="led" x="-300%" y="-300%" width="700%" height="700%">
          <feGaussianBlur stdDeviation="1.1" result="b1" />
          <feGaussianBlur stdDeviation="2.6" result="b2" />
          <feMerge>
            <feMergeNode in="b2" />
            <feMergeNode in="b1" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="tail" x="-300%" y="-300%" width="700%" height="700%">
          <feGaussianBlur stdDeviation="1" />
        </filter>
      </defs>

      {view && <Backdrop view={backdropView} detail={detail} />}

      {/* The Red Line: a faint wide glow, a mid glow, then a crisp white core. All widths are screen pixels. */}
      <path className="track-glow" d={trackPath} />
      <path className="track-bloom" d={trackPath} />
      <path className="track" d={trackPath} />

      {/* Delay markers sit under the station dots */}
      {[...delayed.keys()].map((id) => {
        const i = stationIndex.get(id);
        if (i == null) return null;
        const p = stationPoints[i];
        return (
          <g key={`d-${id}`} transform={`translate(${p.x} ${p.y}) scale(${k})`}>
            <circle className="delay-pulse" r={9} />
            <circle className="delay-ring" r={7.5} />
          </g>
        );
      })}

      {/* Selected station halo */}
      <g transform={`translate(${sel.x} ${sel.y}) scale(${k})`} className="sel">
        <circle className="sel-halo" r={14} />
        <circle className="sel-ring" r={8} />
      </g>

      {STATIONS.map((s, i) => {
        const p = stationPoints[i];
        const on = s.id === selectedId;
        return (
          <g
            key={s.id}
            className={`stn${on ? ' is-selected' : ''}`}
            transform={`translate(${p.x} ${p.y}) scale(${k})`}
            role="button"
            tabIndex={0}
            aria-label={`${s.name} station`}
            onClick={() => onSelect(s.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(s.id);
              }
            }}
          >
            <circle className="stn-hit" r={14} />
            <circle className="stn-dot" r={on ? 3.8 : 2.8} />
          </g>
        );
      })}

      {labels.map((l) => {
        const dx = (l.left ? -1 : 1) * font * 1.15;
        const anchor = l.left ? 'end' : 'start';
        const pillX = l.left ? l.x - font * 0.75 - l.width : l.x + font * 0.75;
        return (
          <g key={`l-${l.id}`} className={`lbl${l.selected ? ' is-selected' : ''}`} pointerEvents="none">
            {l.selected && (
              <rect
                className="lbl-pill"
                x={pillX}
                y={l.y - font * 0.95}
                width={l.width}
                height={font * 1.9}
                rx={font * 0.15}
              />
            )}
            <text
              className="lbl-text"
              style={{ fontSize: font, strokeWidth: font * 0.3 }}
              x={l.selected ? pillX + l.width / 2 : l.x + dx}
              y={l.y + font * 0.34}
              textAnchor={l.selected ? 'middle' : anchor}
            >
              {l.text.toUpperCase()}
            </text>
            {l.delayText && (
              <text
                className="lbl-delay"
                style={{ fontSize: font * 0.84, strokeWidth: font * 0.3 }}
                x={l.x + dx}
                y={l.y + font * 1.62}
                textAnchor={anchor}
              >
                {l.delayText.toUpperCase()}
              </text>
            )}
          </g>
        );
      })}

      {/* Trains: small LEDs with a short trail. Position glides in map units; size and lane are in pixels. */}
      {placed.map(({ train: t, x, y, lx, ly, tx, ty }) => (
        <g key={t.run} className={`train${t.delayed ? ' is-delayed' : ''}`} style={{ transform: `translate(${x}px, ${y}px)` }}>
          <title>{`Run ${t.run} toward ${t.destination}${t.delayed ? ', delayed' : ''}`}</title>
          <g transform={`scale(${k}) translate(${lx} ${ly})`}>
            <line className="led-tail" x1={0} y1={0} x2={tx} y2={ty} filter="url(#tail)" />
            <circle className="led-halo" r={6.5} />
            <circle className="led-glow" r={3} filter="url(#led)" />
            <circle className="led-core" r={2.3} />
            <circle className="led-hot" r={0.9} />
            {t.delayed && <circle className="led-delay" r={7} />}
          </g>
        </g>
      ))}
    </svg>
  );
}
