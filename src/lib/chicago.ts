import lakeData from '../data/lake.json';
import roadData from '../data/roads.json';
import type { Pt } from './shape';

/**
 * Chicago itself, for the faint grey map drawn behind the track.
 *
 * Streets come from the City of Chicago street centerlines in tiers (c1 expressways and Lake Shore Dr,
 * c2 arterials, c3 collector streets, riv rivers and canals), see scripts/build-roads.py. The lake is a
 * shoreline from the city's community area boundaries, see scripts/build-lake.py. Both are stored as
 * lat/lon in 1e-5 degrees, delta encoded, so a polyline is [lat0, lon0, dlat1, dlon1, ...].
 */
const Q = 1e5;

/** A polyline as [lat, lon] pairs */
export type Line = [number, number][];

function decode(flat: number[]): Line {
  const out: Line = [];
  let lat = flat[0];
  let lon = flat[1];
  out.push([lat / Q, lon / Q]);
  for (let i = 2; i < flat.length; i += 2) {
    lat += flat[i];
    lon += flat[i + 1];
    out.push([lat / Q, lon / Q]);
  }
  return out;
}

export type Tier = 'c1' | 'c2' | 'c3' | 'riv';

export const CHICAGO: { streets: Record<Tier, Line[]>; shore: Line } = {
  streets: {
    c1: roadData.c1.map(decode),
    c2: roadData.c2.map(decode),
    c3: roadData.c3.map(decode),
    riv: roadData.riv.map(decode),
  },
  shore: decode(lakeData.shore),
};

/** Where the lake is closed off, well east of the shore, so the water fills the far side of any view. */
const LAKE_EAST = -87.2;

export interface BackdropPaths {
  lake: string;
  c1: string;
  c2: string;
  c3: string;
  riv: string;
}

const n1 = (n: number) => (Math.round(n * 10) / 10).toString();

/**
 * Draws Chicago into a box of the given size, using a shape's own projection so the map lines up with
 * the track. Polylines wholly outside the box (plus a margin) are skipped.
 */
export function backdropPaths(project: (lat: number, lon: number) => Pt, w: number, h: number, tiers: Tier[]): BackdropPaths {
  const margin = 12;
  const trace = (line: Line): string => {
    let d = '';
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < line.length; i++) {
      const p = project(line[i][0], line[i][1]);
      d += `${i === 0 ? 'M' : 'L'}${n1(p.x)} ${n1(p.y)}`;
      if (p.x < x0) x0 = p.x;
      if (p.x > x1) x1 = p.x;
      if (p.y < y0) y0 = p.y;
      if (p.y > y1) y1 = p.y;
    }
    // Keep it if its bounding box touches the box. A long straight street may have no point inside.
    return x1 < -margin || x0 > w + margin || y1 < -margin || y0 > h + margin ? '' : d;
  };

  const out: BackdropPaths = { lake: '', c1: '', c2: '', c3: '', riv: '' };
  for (const tier of tiers) out[tier] = CHICAGO.streets[tier].map(trace).join('');

  // The lake: the shoreline, then round the far side and back to where it started.
  const shore = CHICAGO.shore;
  let lake = '';
  for (let i = 0; i < shore.length; i++) {
    const p = project(shore[i][0], shore[i][1]);
    lake += `${i === 0 ? 'M' : 'L'}${n1(p.x)} ${n1(p.y)}`;
  }
  const far = (lat: number) => project(lat, LAKE_EAST);
  const south = far(shore[shore.length - 1][0] - 0.1);
  const north = far(shore[0][0] + 0.1);
  out.lake = `${lake}L${n1(south.x)} ${n1(south.y)}L${n1(north.x)} ${n1(north.y)}Z`;
  return out;
}
