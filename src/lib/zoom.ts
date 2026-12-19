import type { Pt, Shape } from './shape';

/**
 * The camera move between the map of the whole line and the dock's close-up.
 *
 * Both are the same track drawn from the same kilometre figures, only fitted to different boxes. Each one
 * is a plain stretch of the other (one factor along the line, one across it) about the selected station,
 * and the smoothing curve through the stations keeps that true for the whole track. So one drawing can
 * stand in for both: draw it at the close-up's size and scale it down about the station to look like the
 * whole line. Scaling it back up is then a zoom that lands exactly on the dock's own map.
 */
export interface ZoomRig {
  /** How much bigger the close-up is than the whole-line map, across the screen's x axis and its y axis */
  rx: number;
  ry: number;
  /** The selected station on the whole-line map, and on the close-up */
  so: Pt;
  sd: Pt;
}

const ratio = (a: number, b: number) => (b > 1e-6 && a > 1e-6 ? a / b : 1);

export function zoomRig(overview: Shape, close: Shape, sel: number): ZoomRig {
  const along = ratio(close.pxPerKm, overview.pxPerKm);
  const across = ratio(close.bendPerKm, overview.bendPerKm);
  const upright = overview.axis === 'v';
  return {
    rx: upright ? across : along,
    ry: upright ? along : across,
    so: overview.stations[sel],
    sd: close.stations[sel],
  };
}

/** Where a point of the whole-line map lands on the close-up. */
export function toClose(rig: ZoomRig, p: Pt): Pt {
  return { x: rig.sd.x + (p.x - rig.so.x) * rig.rx, y: rig.sd.y + (p.y - rig.so.y) * rig.ry };
}

/**
 * The scale of the close-up drawing at progress q, where 0 looks like the whole line and 1 is the close-up
 * itself. It is stepped in a constant ratio rather than a constant amount, so the zoom feels even: the
 * line doesn't seem to race at the end the way it does when a scale is simply added to.
 */
export const zoomScale = (ratioToClose: number, q: number) => Math.pow(1 / ratioToClose, 1 - q);

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 below `a`, 1 above `b`, and an S-curve between. */
export function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** CSS's cubic-bezier(x1, y1, x2, y2) as a function of time, so a timeline can use the same curves as the stylesheet. */
export function bezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const X = (s: number) => ((ax * s + bx) * s + cx) * s;
  const Y = (s: number) => ((ay * s + by) * s + cy) * s;
  const dX = (s: number) => (3 * ax * s + 2 * bx) * s + cx;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 8; i++) {
      const err = X(s) - t;
      if (Math.abs(err) < 1e-6) return Y(s);
      const d = dX(s);
      if (Math.abs(d) < 1e-6) break;
      s -= err / d;
    }
    let lo = 0;
    let hi = 1;
    s = t;
    while (hi - lo > 1e-6) {
      if (X(s) < t) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
    return Y(s);
  };
}
