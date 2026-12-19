import type { CSSProperties } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import { backdropPaths, type BackdropPaths } from '../lib/chicago';
import { buildOverview, buildWindow } from '../lib/shape';
import { bezier, lerp, smooth, zoomRig, zoomScale, type ZoomRig } from '../lib/zoom';
import { HALF_KM } from './DockMap';

interface Props {
  axis: 'v' | 'h';
  /** The committed station: the one the camera flies to */
  sel: number;
  /** 'in' goes from the whole-line board to the dock, 'out' is the same move backwards */
  direction: 'in' | 'out';
  onDone: () => void;
}

/** How long the move takes. Leaving is a touch quicker than arriving. */
const DURATION = { in: 1250, out: 1000 };
/** Arriving: a gentle start, then a long glide that lands softly on the station. */
const EASE_IN = bezier(0.5, 0, 0.15, 1);
/** Leaving: lets go promptly, so the Exit tap is answered at once. */
const EASE_OUT = bezier(0.3, 0, 0.2, 1);

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Geo {
  from: Rect;
  to: Rect;
  rig: ZoomRig;
  /** The close-up's size, which is the drawing's own size */
  w: number;
  h: number;
  d: string;
  ticks: string;
  /** The streets and water over the whole stretch the camera can see, and the small streets over the close-up only */
  base: BackdropPaths;
  small: BackdropPaths;
  baseBox: Rect;
  smallBox: Rect;
}

const TICK = 4;
/** Small streets only need to cover what the camera sees once it is most of the way in. */
const SMALL_REACH = 0.6;

const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/** Everything the camera needs, measured from the two maps as they stand. Null when either is missing. */
function measure(axis: 'v' | 'h', sel: number): Geo | null {
  const strip = document.querySelector<HTMLElement>('.board .strip');
  const box = document.querySelector<HTMLElement>('.dock-mapbox');
  if (!strip || !box) return null;
  const w = Math.round(box.clientWidth);
  const h = Math.round(box.clientHeight);
  const ow = Math.round(strip.clientWidth);
  const oh = Math.round(strip.clientHeight);
  if (!w || !h || !ow || !oh) return null;

  const overview = buildOverview(axis, ow, oh);
  const close = buildWindow(axis, w, h, sel, HALF_KM);
  const rig = zoomRig(overview, close, sel);

  // The whole-line map, seen from the close-up's side: the box the camera can look at, in close-up pixels.
  const corner = (x: number, y: number) => ({ x: rig.sd.x + (x - rig.so.x) * rig.rx, y: rig.sd.y + (y - rig.so.y) * rig.ry });
  const a = corner(0, 0);
  const b = corner(ow, oh);
  const pad = 24;
  const baseBox: Rect = {
    left: Math.floor(Math.min(0, a.x, b.x) - pad),
    top: Math.floor(Math.min(0, a.y, b.y) - pad),
    width: 0,
    height: 0,
  };
  baseBox.width = Math.ceil(Math.max(w, a.x, b.x) + pad) - baseBox.left;
  baseBox.height = Math.ceil(Math.max(h, a.y, b.y) + pad) - baseBox.top;

  const mx = w * SMALL_REACH;
  const my = h * SMALL_REACH;
  const smallBox: Rect = { left: -mx, top: -my, width: w + mx * 2, height: h + my * 2 };

  const placed = (box: Rect) => (lat: number, lon: number) => {
    const p = close.project(lat, lon);
    return { x: p.x - box.left, y: p.y - box.top };
  };
  const base = backdropPaths(placed(baseBox), baseBox.width, baseBox.height, ['c1', 'c2', 'riv']);
  const small = backdropPaths(placed(smallBox), smallBox.width, smallBox.height, ['c3']);

  const vertical = axis === 'v';
  const ticks = close.stations
    .map((p, i) => {
      if (i === sel) return '';
      const x = Math.round(p.x) + 0.5;
      const y = Math.round(p.y) + 0.5;
      return vertical ? `M${x - TICK} ${y}h${TICK * 2}` : `M${x} ${y - TICK}v${TICK * 2}`;
    })
    .join('');

  return { from: rectOf(strip), to: rectOf(box), rig, w, h, d: close.d, ticks, base, small, baseBox, smallBox };
}

/**
 * The camera move between the board and the dock.
 *
 * It draws the close-up's track and streets once, then scales and slides that drawing so it first looks like
 * the whole-line map on the board and finishes as the dock's own map (lib/zoom explains why those line up).
 * One timeline drives every layer, and it runs backwards for leaving:
 *
 *   board fades out, black comes up, the camera pushes in on the station, the close-up's small streets
 *   appear, then the dock's map and numbers fade up as the camera hands over.
 *
 * Positions and opacities are written straight to the elements each frame, never through React.
 */
export function DockZoom({ axis, sel, direction, onDone }: Props) {
  const [geo, setGeo] = useState<Geo | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const cam = useRef<HTMLDivElement>(null);
  const small = useRef<SVGSVGElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useLayoutEffect(() => {
    const g = measure(axis, sel);
    if (!g) done.current();
    else setGeo(g);
  }, [axis, sel]);

  useLayoutEffect(() => {
    if (!geo) return;
    const board = document.querySelector<HTMLElement>('.board');
    const dock = document.querySelector<HTMLElement>('.dock');
    const parts = dock
      ? {
          main: dock.querySelector<HTMLElement>('.dock-main'),
          exit: dock.querySelector<HTMLElement>('.dock-exit'),
          map: dock.querySelector<HTMLElement>('.dock-mapbox'),
        }
      : null;
    const go = direction === 'in' ? 1 : -1;
    const { from, to, rig } = geo;

    // The station's place on screen at the start (on the board's map) and at the end (on the dock's map).
    const g0 = { x: from.left + rig.so.x, y: from.top + rig.so.y };
    const g1 = { x: to.left + rig.sd.x, y: to.top + rig.sd.y };

    /**
     * `q` is where the camera is (0 whole line, 1 close-up) and `u` how far along the move is in plain time
     * (0 board, 1 dock). The camera has its own easing, but the fades follow the clock, so they stay brisk
     * at the ends where the camera is slow. The hero only hands over to the dock's own map in the last
     * stretch of u, by which time the camera has all but landed, so the two never show as a ghost pair.
     */
    const apply = (q: number, u: number) => {
      const sx = zoomScale(rig.rx, q);
      const sy = zoomScale(rig.ry, q);
      const gx = lerp(g0.x, g1.x, q);
      const gy = lerp(g0.y, g1.y, q);
      const vl = lerp(from.left, to.left, q);
      const vt = lerp(from.top, to.top, q);
      const vw = lerp(from.width, to.width, q);
      const vh = lerp(from.height, to.height, q);

      if (view.current) {
        view.current.style.transform = `translate3d(${vl}px, ${vt}px, 0)`;
        view.current.style.width = `${vw}px`;
        view.current.style.height = `${vh}px`;
      }
      // The drawing's own origin is where its station sits on screen, less the station's offset in it.
      if (cam.current) cam.current.style.transform = `matrix(${sx}, 0, 0, ${sy}, ${gx - sx * rig.sd.x - vl}, ${gy - sy * rig.sd.y - vt})`;
      if (mark.current) mark.current.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;
      if (layer.current) layer.current.style.opacity = String(smooth(0, 0.1, u) * (1 - smooth(0.88, 0.98, u)));
      if (small.current) small.current.style.opacity = String(smooth(0.3, 0.85, u));

      if (board) board.style.opacity = String(1 - smooth(0.02, 0.36, u));
      if (dock) dock.style.background = `rgba(0, 0, 0, ${smooth(0.04, 0.5, u)})`;
      if (parts?.main) parts.main.style.opacity = String(smooth(0.24, 0.72, u));
      if (parts?.exit) parts.exit.style.opacity = String(smooth(0.3, 0.75, u));
      if (parts?.map) parts.map.style.opacity = String(smooth(0.88, 0.98, u));
    };

    const driven = [board, dock, parts?.main, parts?.exit, parts?.map];
    const clear = () => {
      for (const el of driven) {
        if (!el) continue;
        el.style.opacity = '';
        el.style.background = '';
        el.style.pointerEvents = '';
        el.style.transition = '';
      }
    };

    // The timeline owns these while it runs, so a stylesheet transition must not lag behind it. Nothing is
    // tappable either: the board and the dock both sit there at once.
    for (const el of driven) if (el) el.style.transition = 'none';
    if (board) board.style.pointerEvents = 'none';
    if (dock) dock.style.pointerEvents = 'none';

    const total = DURATION[direction];
    const t0 = performance.now();
    apply(go > 0 ? 0 : 1, go > 0 ? 0 : 1);
    let raf = 0;
    let finished = false;
    const tick = () => {
      const t = Math.min(1, (performance.now() - t0) / total);
      if (go > 0) apply(EASE_IN(t), t);
      else apply(1 - EASE_OUT(t), 1 - t);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
        return;
      }
      finished = true;
      clear();
      done.current();
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      if (!finished) clear();
    };
  }, [geo, direction]);

  if (!geo) return null;
  const { baseBox, smallBox, base, small: smallPaths } = geo;
  const at = (box: Rect): CSSProperties => ({ left: box.left, top: box.top });

  return (
    <div ref={layer} className="hero" data-axis={axis} aria-hidden="true" style={{ opacity: 0 }}>
      <div ref={view} className="hero-view">
        <div ref={cam} className="hero-cam" style={{ width: geo.w, height: geo.h }}>
          <svg className="hero-svg" style={at(baseBox)} width={baseBox.width} height={baseBox.height}>
            <path className="bd-lake" d={base.lake} />
            <path className="bd-c2" d={base.c2} />
            <path className="bd-riv" d={base.riv} />
            <path className="bd-c1" d={base.c1} />
          </svg>
          <svg ref={small} className="hero-svg" style={{ ...at(smallBox), opacity: 0 }} width={smallBox.width} height={smallBox.height}>
            <path className="bd-c3" d={smallPaths.c3} />
          </svg>
          <svg className="hero-svg hero-track" width={geo.w} height={geo.h} viewBox={`0 0 ${geo.w} ${geo.h}`}>
            <path className="trk" d={geo.d} />
            <path className="trk-ticks" d={geo.ticks} />
          </svg>
        </div>
      </div>
      <span ref={mark} className="hero-mark" />
    </div>
  );
}
