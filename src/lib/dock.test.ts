import { describe, expect, it } from 'vitest';
import { STATIONS } from '../data/stations';
import { DOCK_KM_PER_MIN, dockDots } from './dock';
import { kmAtIndex } from './shape';
import type { Arrival } from './types';

const NOW = 1_000_000_000;
const arr = (id: string, direction: 'north' | 'south', minutes: number, over: Partial<Arrival> = {}): Arrival => ({
  id,
  run: id,
  destination: '',
  direction,
  etaMs: NOW + minutes * 60000,
  approaching: false,
  delayed: false,
  scheduled: false,
  fault: false,
  ...over,
});

const SEL = 14;
const HALF = 8;

describe('dockDots', () => {
  it('shows nothing without arrivals', () => {
    expect(dockDots(null, SEL, NOW, HALF)).toEqual([]);
    expect(dockDots([], SEL, NOW, HALF)).toEqual([]);
  });

  it('shows at most two trains each way', () => {
    const list = [arr('a', 'north', 2), arr('b', 'north', 6), arr('c', 'north', 9), arr('d', 'south', 3), arr('e', 'south', 7), arr('f', 'south', 11)];
    const dots = dockDots(list, SEL, NOW, HALF);
    expect(dots.filter((d) => d.direction === 'north')).toHaveLength(2);
    expect(dots.filter((d) => d.direction === 'south')).toHaveLength(2);
  });

  it('puts a train that is due right at the station', () => {
    const [d] = dockDots([arr('a', 'north', 0)], SEL, NOW, HALF);
    expect(d.at).toBeCloseTo(SEL, 6);
    expect(d.opacity).toBe(1);
  });

  it('puts northbound trains south of the station and southbound ones north of it, by travel time', () => {
    const dots = dockDots([arr('n', 'north', 4), arr('s', 'south', 4)], SEL, NOW, HALF);
    const n = dots.find((d) => d.id === 'n')!;
    const s = dots.find((d) => d.id === 's')!;
    expect(n.at).toBeGreaterThan(SEL);
    expect(s.at).toBeLessThan(SEL);
    expect(kmAtIndex(n.at) - kmAtIndex(SEL)).toBeCloseTo(4 * DOCK_KM_PER_MIN, 4);
    expect(kmAtIndex(SEL) - kmAtIndex(s.at)).toBeCloseTo(4 * DOCK_KM_PER_MIN, 4);
  });

  it('moves a dot closer as the minutes drop', () => {
    const far = dockDots([arr('a', 'north', 6)], SEL, NOW, HALF)[0];
    const near = dockDots([arr('a', 'north', 3)], SEL, NOW, HALF)[0];
    expect(near.at).toBeLessThan(far.at);
  });

  it('carries a train through the station and fades it out soon after', () => {
    const past = dockDots([arr('a', 'north', -0.25)], SEL, NOW, HALF)[0];
    expect(past.at).toBeLessThan(SEL);
    expect(past.opacity).toBeCloseTo(0.5, 6);
    expect(dockDots([arr('a', 'north', -0.6)], SEL, NOW, HALF)[0].opacity).toBe(0);
  });

  it('fades dots in at the edge of the map and hides them beyond it', () => {
    const edgeMin = HALF / DOCK_KM_PER_MIN;
    expect(dockDots([arr('a', 'north', edgeMin * 0.5)], SEL, NOW, HALF)[0].opacity).toBe(1);
    const nearEdge = dockDots([arr('a', 'north', edgeMin * 0.9)], SEL, NOW, HALF)[0].opacity;
    expect(nearEdge).toBeGreaterThan(0);
    expect(nearEdge).toBeLessThan(1);
    expect(dockDots([arr('a', 'north', edgeMin * 1.2)], SEL, NOW, HALF)[0].opacity).toBe(0);
  });

  it('keeps delayed trains marked, and stays on the line near the terminals', () => {
    const d = dockDots([arr('a', 'north', 30, { delayed: true })], STATIONS.length - 1, NOW, HALF)[0];
    expect(d.delayed).toBe(true);
    expect(d.at).toBeLessThanOrEqual(STATIONS.length - 1);
    expect(d.at).toBeGreaterThanOrEqual(0);
  });
});
