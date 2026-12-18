import roadData from '../data/roads.json';
import { toMap } from './geometry';

/**
 * Chicago's major roads, drawn dim behind the L. Source: City of Chicago street centerlines
 * (see scripts/build-roads.py). Lines are cut into grid cells so the map can skip whatever is
 * off screen while it zooms.
 */
const Q = 1e5;
const CELL = 40; // map units, about 2 km

export interface Chunk {
  id: string;
  d: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function build(lines: number[][]): Chunk[] {
  const cells = new Map<string, Chunk>();
  const flush = (key: string, str: string, x0: number, y0: number, x1: number, y1: number) => {
    const c = cells.get(key);
    if (!c) cells.set(key, { id: key, d: str, x0, y0, x1, y1 });
    else {
      c.d += str;
      c.x0 = Math.min(c.x0, x0);
      c.y0 = Math.min(c.y0, y0);
      c.x1 = Math.max(c.x1, x1);
      c.y1 = Math.max(c.y1, y1);
    }
  };

  for (const f of lines) {
    let lat = f[0];
    let lon = f[1];
    let prev = toMap(lat / Q, lon / Q);
    let key = `${Math.floor(prev.x / CELL)}:${Math.floor(prev.y / CELL)}`;
    let str = `M${prev.x.toFixed(1)} ${prev.y.toFixed(1)}`;
    let x0 = prev.x;
    let y0 = prev.y;
    let x1 = prev.x;
    let y1 = prev.y;

    for (let i = 2; i < f.length; i += 2) {
      lat += f[i];
      lon += f[i + 1];
      const p = toMap(lat / Q, lon / Q);
      const k = `${Math.floor(p.x / CELL)}:${Math.floor(p.y / CELL)}`;
      if (k !== key) {
        // Close the piece in the old cell at this point, then start a new one that picks up from it.
        str += `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
        flush(key, str, x0, y0, x1, y1);
        key = k;
        str = `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        x0 = x1 = p.x;
        y0 = y1 = p.y;
      } else {
        str += `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
      prev = p;
    }
    flush(key, str, x0, y0, x1, y1);
  }
  return [...cells.values()];
}

export const ROADS = {
  c1: build(roadData.c1),
  c2: build(roadData.c2),
  c3: build(roadData.c3),
  riv: build(roadData.riv),
};
