import { describe, expect, it } from 'vitest';
import { STATIONS } from '../data/stations';
import { bezier, smooth, toClose, zoomRig, zoomScale } from './zoom';
import { buildOverview, buildWindow } from './shape';

const HALF_KM = 12;

describe('zoomRig', () => {
  // The whole-line map and the close-up are different boxes of the same track. If the close-up really is
  // a stretch of the whole-line map about the station, every station lands where the close-up puts it.
  const cases: Array<['v' | 'h', number, number, number, number]> = [
    ['v', 214, 640, 262, 740],
    ['v', 190, 900, 300, 1000],
    ['h', 520, 70, 600, 150],
    ['h', 340, 70, 340, 120],
  ];

  for (const [axis, ow, oh, dw, dh] of cases) {
    for (const sel of [0, 7, 19, STATIONS.length - 1]) {
      it(`maps the whole line onto the close-up (${axis}, ${ow}x${oh} to ${dw}x${dh}, station ${sel})`, () => {
        const overview = buildOverview(axis, ow, oh);
        const close = buildWindow(axis, dw, dh, sel, HALF_KM);
        const rig = zoomRig(overview, close, sel);
        overview.stations.forEach((p, i) => {
          const q = toClose(rig, p);
          expect(q.x).toBeCloseTo(close.stations[i].x, 4);
          expect(q.y).toBeCloseTo(close.stations[i].y, 4);
        });
      });
    }
  }

  it('also maps the curve between stations, so the drawn track lines up', () => {
    const overview = buildOverview('v', 214, 640);
    const close = buildWindow('v', 262, 740, 12, HALF_KM);
    const rig = zoomRig(overview, close, 12);
    for (const f of [0.3, 5.5, 12.25, 20.8, 30.1]) {
      const q = toClose(rig, overview.at(f));
      expect(q.x).toBeCloseTo(close.at(f).x, 3);
      expect(q.y).toBeCloseTo(close.at(f).y, 3);
    }
  });
});

describe('zoomScale', () => {
  it('starts as the whole line and ends at the close-up', () => {
    expect(zoomScale(2, 0)).toBeCloseTo(0.5, 9);
    expect(zoomScale(2, 1)).toBe(1);
  });
  it('moves in equal ratios', () => {
    const a = zoomScale(4, 0.25) / zoomScale(4, 0);
    const b = zoomScale(4, 0.5) / zoomScale(4, 0.25);
    expect(a).toBeCloseTo(b, 9);
  });
});

describe('bezier and smooth', () => {
  it('matches the CSS curve at its ends and stays in order', () => {
    const ease = bezier(0.5, 0, 0.1, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    let prev = 0;
    for (let t = 0.01; t <= 1; t += 0.01) {
      const y = ease(t);
      expect(y).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = y;
    }
  });
  it('is a straight line for the linear curve', () => {
    const lin = bezier(0, 0, 1, 1);
    expect(lin(0.3)).toBeCloseTo(0.3, 4);
  });
  it('smooth clamps either side of its range', () => {
    expect(smooth(0.2, 0.6, 0.1)).toBe(0);
    expect(smooth(0.2, 0.6, 0.9)).toBe(1);
    expect(smooth(0.2, 0.6, 0.4)).toBeCloseTo(0.5, 9);
  });
});
