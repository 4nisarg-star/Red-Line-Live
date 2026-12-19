/** north = toward Howard, south = toward 95th/Dan Ryan */
export type Direction = 'north' | 'south';

export interface Arrival {
  id: string;
  run: string;
  destination: string;
  direction: Direction;
  /** Predicted arrival as epoch milliseconds */
  etaMs: number;
  approaching: boolean;
  delayed: boolean;
  /** Schedule-based prediction rather than live tracking */
  scheduled: boolean;
  fault: boolean;
}

export interface Train {
  run: string;
  destination: string;
  direction: Direction;
  lat: number;
  lon: number;
  nextStation: string;
  /** CTA station id (mapid) of the next stop, empty when unknown */
  nextStationId: string;
  approaching: boolean;
  delayed: boolean;
}

export type TextSize = 'small' | 'medium' | 'large';

/** Follow the device's light or dark setting, or stay light or dark whatever it says. */
export type Appearance = 'system' | 'light' | 'dark';

export interface Settings {
  size: TextSize;
  appearance: Appearance;
  keepAwake: boolean;
  demo: boolean;
  /** Screen brightness, 0.2 (dimmest) to 1 (full) */
  brightness: number;
  /** How far whites are shifted toward amber, 0 (neutral) to 1 (warmest) */
  warmth: number;
}
