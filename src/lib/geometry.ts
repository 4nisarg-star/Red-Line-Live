import { NETWORK_SEGMENTS, NETWORK_STATIONS } from '../data/network';
import { STATIONS } from '../data/stations';

/**
 * Map geometry for the thin-line Red Line drawing.
 *
 * Stations are projected from lat/lon onto a flat plane in true proportion, then joined
 * with a smooth Catmull-Rom curve. The frame fits the whole L network so the rest of
 * the system can sit behind the Red Line as a dim backdrop.
 */
export const EXAGGERATION = 1;
export const UNITS_PER_KM = 20;
const KM_PER_DEG_LAT = 110.57;
const KM_PER_DEG_LON = 111.32 * Math.cos((41.87 * Math.PI) / 180);

export const PAD = { top: 30, bottom: 30, left: 24, right: 84 };

export interface Pt {
  x: number;
  y: number;
}

export interface Projection extends Pt {
  /** Unit tangent of the track at this point, pointing north to south */
  tx: number;
  ty: number;
  /** Distance from the input position to the track, in map units */
  dist: number;
}

const ALL: Array<[number, number]> = [...STATIONS.map((s): [number, number] => [s.lat, s.lon]), ...NETWORK_STATIONS];
const LAT_MAX = Math.max(...ALL.map((p) => p[0]));
const LAT_MIN = Math.min(...ALL.map((p) => p[0]));
const LON_MIN = Math.min(...ALL.map((p) => p[1]));
const LON_MAX = Math.max(...ALL.map((p) => p[1]));

export function toMap(lat: number, lon: number): Pt {
  return {
    x: PAD.left + (lon - LON_MIN) * KM_PER_DEG_LON * EXAGGERATION * UNITS_PER_KM,
    y: PAD.top + (LAT_MAX - lat) * KM_PER_DEG_LAT * UNITS_PER_KM,
  };
}

export const stationPoints: Pt[] = STATIONS.map((s) => toMap(s.lat, s.lon));

export const MAP_W = toMap(LAT_MAX, LON_MAX).x + PAD.right;
export const MAP_H = toMap(LAT_MIN, LON_MIN).y + PAD.bottom;

/** The other L lines as one path, drawn dim behind the Red Line. */
export const networkPath = NETWORK_SEGMENTS.map(([a, b]) => {
  const p = toMap(a[0], a[1]);
  const q = toMap(b[0], b[1]);
  return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
}).join('');
/** Station dots for the other lines as zero-length round-capped marks, so they stay a fixed pixel size at any zoom. */
export const networkDotPath = NETWORK_STATIONS.map(([lat, lon]) => {
  const p = toMap(lat, lon);
  return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}h0`;
}).join('');

/** Sample a Catmull-Rom spline through the points. It passes through every station exactly. */
function smooth(points: Pt[], perSegment = 14): Pt[] {
  const out: Pt[] = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment;
      const u = 1 - t;
      out.push({
        x: u * u * u * p1.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p2.x,
        y: u * u * u * p1.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p2.y,
      });
    }
  }
  out.push(points[n - 1]);
  return out;
}

export const track: Pt[] = smooth(stationPoints);

export const trackPath = 'M' + track.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L');

/** Snap a real-world position onto the drawn track and report the local direction of travel. */
export function project(lat: number, lon: number): Projection {
  const p = toMap(lat, lon);
  let best: Projection = { x: track[0].x, y: track[0].y, tx: 0, ty: 1, dist: Infinity };

  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i];
    const b = track[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const len2 = abx * abx + aby * aby;
    if (len2 === 0) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2));
    const qx = a.x + t * abx;
    const qy = a.y + t * aby;
    const dist = Math.hypot(p.x - qx, p.y - qy);
    if (dist < best.dist) {
      const len = Math.sqrt(len2);
      best = { x: qx, y: qy, tx: abx / len, ty: aby / len, dist };
    }
  }
  return best;
}
