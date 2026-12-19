import { STATIONS } from '../data/stations';
import { LAST, clampIndex } from './line';

/**
 * The Red Line drawn at its real shape.
 *
 * Station coordinates are projected to kilometres, fitted into a box of a given size and joined
 * with a Catmull-Rom curve that passes through every station. The long axis of the line always runs
 * along the map ('v' is Howard at the top, 'h' is Howard on the left); the sideways bend is the real
 * east-west drift of the track, stretched a little so it reads in a skinny frame.
 */

const KM_PER_DEG_LAT = 110.57;
const KM_PER_DEG_LON = 111.32 * Math.cos((41.87 * Math.PI) / 180);
const PER_SEGMENT = 12;

/** How much the sideways bend is stretched at most. 1 is true scale. */
export const MAX_STRETCH = 1.7;

export interface Pt {
  x: number;
  y: number;
}

export interface Shape {
  axis: 'v' | 'h';
  w: number;
  h: number;
  /** Where each station sits */
  stations: Pt[];
  /** SVG path through all stations */
  d: string;
  /** Point on the track at a fractional station index (0 = Howard) */
  at: (f: number) => Pt;
  /** Share of the track's length (0 to 1) that lies before a fractional station index */
  arc: (f: number) => number;
  /** The station index nearest a point, measured along the line */
  nearest: (x: number, y: number) => number;
  /** Unit direction of the track at a fractional station index, pointing from Howard toward 95th */
  tangent: (f: number) => Pt;
  /** Where a real-world latitude and longitude land on this drawing, for maps drawn behind the track */
  project: (lat: number, lon: number) => Pt;
  /** Pixels per kilometre along the line */
  pxPerKm: number;
  /** Pixels per kilometre across the line, which is the bend and may be stretched or eased */
  bendPerKm: number;
}

export interface ShapeBox {
  /** Space kept clear at the start and end of the line */
  padAlong: number;
  /** Space kept clear at both sides of the bend */
  padAcross: number;
  /** The widest the bend may be, in pixels */
  maxSpread: number;
}

const north = STATIONS[0].lat;
const south = STATIONS[LAST].lat;
const lonMin = Math.min(...STATIONS.map((s) => s.lon));
const lonMax = Math.max(...STATIONS.map((s) => s.lon));
const lonMid = (lonMin + lonMax) / 2;

/** Km along the line (north to south) and km east of the middle of the bend, for each station. */
const km = STATIONS.map((s) => ({ along: (north - s.lat) * KM_PER_DEG_LAT, east: (s.lon - lonMid) * KM_PER_DEG_LON }));
export const LINE_KM = (north - south) * KM_PER_DEG_LAT;
export const BEND_KM = (lonMax - lonMin) * KM_PER_DEG_LON;

/** A smooth curve through the points. It passes through each one exactly. */
function smooth(points: Pt[]): Pt[] {
  const out: Pt[] = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    for (let k = 0; k < PER_SEGMENT; k++) {
      const t = k / PER_SEGMENT;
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

/** Joins the station points with a smooth curve and answers questions about it. */
function assemble(
  axis: 'v' | 'h',
  w: number,
  h: number,
  stations: Pt[],
  project: Shape['project'],
  pxPerKm: number,
  bendPerKm: number,
): Shape {
  const vertical = axis === 'v';
  const curve = smooth(stations);
  const d = 'M' + curve.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L');

  const cum: number[] = [0];
  for (let i = 1; i < curve.length; i++) cum.push(cum[i - 1] + Math.hypot(curve[i].x - curve[i - 1].x, curve[i].y - curve[i - 1].y));
  const total = cum[cum.length - 1] || 1;

  const sample = (f: number) => {
    const s = clampIndex(f) * PER_SEGMENT;
    const i = Math.min(curve.length - 2, Math.floor(s));
    return { i, t: s - i };
  };

  const pointAt = (f: number): Pt => {
    const { i, t } = sample(f);
    const a = curve[i];
    const b = curve[i + 1];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };

  return {
    axis,
    w,
    h,
    stations,
    d,
    at: pointAt,
    arc(f) {
      const { i, t } = sample(f);
      return (cum[i] + (cum[i + 1] - cum[i]) * t) / total;
    },
    tangent(f) {
      // Look a little way either side, so the heading turns smoothly instead of in steps at each curve sample.
      const a = pointAt(clampIndex(f - 0.06));
      const b = pointAt(clampIndex(f + 0.06));
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    },
    project,
    pxPerKm,
    bendPerKm,
    nearest(x, y) {
      const v = vertical ? y : x;
      let best = 0;
      let dist = Infinity;
      for (let i = 0; i < stations.length; i++) {
        const dd = Math.abs((vertical ? stations[i].y : stations[i].x) - v);
        if (dd < dist) {
          dist = dd;
          best = i;
        }
      }
      return best;
    },
  };
}

/** Put a station's kilometre offsets on the screen. East points up on the sideways map, so north stays on the left. */
const place = (axis: 'v' | 'h', acrossLen: number, along: number, across: number): Pt =>
  axis === 'v' ? { x: acrossLen / 2 + across, y: along } : { x: along, y: acrossLen / 2 - across };

/** The whole line fitted into a box. */
export function buildShape(axis: 'v' | 'h', w: number, h: number, box: ShapeBox): Shape {
  const vertical = axis === 'v';
  const alongLen = Math.max(1, (vertical ? h : w) - 2 * box.padAlong);
  const acrossLen = vertical ? w : h;
  const pxPerKm = alongLen / LINE_KM;
  // Stretch the bend so it shows, but never past the room it has.
  const room = Math.max(0, Math.min(box.maxSpread, acrossLen - 2 * box.padAcross));
  const bendPerKm = Math.min(pxPerKm * MAX_STRETCH, room / BEND_KM);

  const stations = km.map((k) => place(axis, acrossLen, box.padAlong + k.along * pxPerKm, k.east * bendPerKm));
  const project = (lat: number, lon: number) =>
    place(axis, acrossLen, box.padAlong + (north - lat) * KM_PER_DEG_LAT * pxPerKm, (lon - lonMid) * KM_PER_DEG_LON * bendPerKm);
  return assemble(axis, w, h, stations, project, pxPerKm, bendPerKm);
}

/** The whole line as the skinny map draws it: tall on wide screens, sideways on tall ones. */
export function buildOverview(axis: 'v' | 'h', w: number, h: number): Shape {
  return axis === 'v'
    ? buildShape('v', w, h, { padAlong: 18, padAcross: 24, maxSpread: Math.min(w * 0.5, 130) })
    : buildShape('h', w, h, { padAlong: 6, padAcross: 8, maxSpread: Math.min(h - 16, 64) });
}

/**
 * A close-up of the track around one station, like looking down from a plane: the station is at the
 * centre, `halfKm` of track shows each way, and the track is at true scale unless its bend would run
 * out of the box, in which case it is eased in to fit.
 */
export function buildWindow(axis: 'v' | 'h', w: number, h: number, center: number, halfKm: number): Shape {
  const vertical = axis === 'v';
  const alongLen = vertical ? h : w;
  const acrossLen = vertical ? w : h;
  const pxPerKm = alongLen / (2 * halfKm);

  const c = km[clampIndex(center)];
  let deviation = 0.3;
  for (const k of km) if (Math.abs(k.along - c.along) <= halfKm) deviation = Math.max(deviation, Math.abs(k.east - c.east));
  const bendPerKm = Math.min(pxPerKm, Math.max(0, acrossLen / 2 - 18) / deviation);

  const stations = km.map((k) => place(axis, acrossLen, alongLen / 2 + (k.along - c.along) * pxPerKm, (k.east - c.east) * bendPerKm));
  const project = (lat: number, lon: number) =>
    place(
      axis,
      acrossLen,
      alongLen / 2 + ((north - lat) * KM_PER_DEG_LAT - c.along) * pxPerKm,
      ((lon - lonMid) * KM_PER_DEG_LON - c.east) * bendPerKm,
    );
  return assemble(axis, w, h, stations, project, pxPerKm, bendPerKm);
}

/** Kilometres along the line (from Howard) of a fractional station index. */
export function kmAtIndex(f: number): number {
  const i = Math.min(LAST - 1, Math.floor(clampIndex(f)));
  const t = clampIndex(f) - i;
  return km[i].along + (km[i + 1].along - km[i].along) * t;
}

/** The fractional station index at a distance along the line, from Howard. */
export function indexAtKm(along: number): number {
  if (along <= km[0].along) return 0;
  if (along >= km[LAST].along) return LAST;
  for (let i = 0; i < LAST; i++) {
    if (along <= km[i + 1].along) return i + (along - km[i].along) / (km[i + 1].along - km[i].along);
  }
  return LAST;
}
