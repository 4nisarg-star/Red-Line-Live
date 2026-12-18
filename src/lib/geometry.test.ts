import { describe, expect, it } from 'vitest';
import { STATIONS } from '../data/stations';
import { MAP_H, MAP_W, project, stationPoints, track } from './geometry';
import { mockPositions } from './mock';

describe('track geometry', () => {
  it('passes through every station', () => {
    STATIONS.forEach((s, i) => {
      const q = project(s.lat, s.lon);
      expect(Math.hypot(q.x - stationPoints[i].x, q.y - stationPoints[i].y)).toBeLessThan(0.5);
    });
  });

  it('runs north to south and fits inside the map bounds', () => {
    expect(track[0]).toEqual(stationPoints[0]);
    expect(track[track.length - 1]).toEqual(stationPoints[STATIONS.length - 1]);
    for (const p of track) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(MAP_W);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(MAP_H);
    }
    for (let i = 1; i < track.length; i++) expect(track[i].y).toBeGreaterThanOrEqual(track[i - 1].y - 1);
  });

  it('reports a southward unit tangent', () => {
    const mid = STATIONS[10];
    const q = project(mid.lat, mid.lon);
    expect(Math.hypot(q.tx, q.ty)).toBeCloseTo(1, 5);
    expect(q.ty).toBeGreaterThan(0);
  });

  it('keeps simulated trains on the drawn line', () => {
    for (const t of [0, 7, 19, 33, 52, 71].map((m) => Date.UTC(2026, 11, 17, 18, m))) {
      for (const train of mockPositions(t)) {
        expect(project(train.lat, train.lon).dist).toBeLessThan(6);
      }
    }
  });

  it('tells each simulated train which station is next', () => {
    for (const train of mockPositions(Date.UTC(2026, 11, 17, 18, 30))) {
      expect(train.nextStationId).toMatch(/^4\d{4}$/);
    }
  });
});
