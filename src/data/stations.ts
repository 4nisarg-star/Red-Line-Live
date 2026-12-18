export interface Station {
  /** CTA parent station id (mapid) */
  id: string;
  name: string;
  lat: number;
  lon: number;
}

/** Red Line stations ordered north (Howard) to south (95th/Dan Ryan). Source: City of Chicago L stops dataset. */
export const STATIONS: Station[] = [
  { id: '40900', name: 'Howard', lat: 42.019063, lon: -87.672892 },
  { id: '41190', name: 'Jarvis', lat: 42.015876, lon: -87.669092 },
  { id: '40100', name: 'Morse', lat: 42.008362, lon: -87.665909 },
  { id: '41300', name: 'Loyola', lat: 42.001073, lon: -87.661061 },
  { id: '40760', name: 'Granville', lat: 41.993664, lon: -87.659202 },
  { id: '40880', name: 'Thorndale', lat: 41.990259, lon: -87.659076 },
  { id: '41380', name: 'Bryn Mawr', lat: 41.983504, lon: -87.65884 },
  { id: '40340', name: 'Berwyn', lat: 41.977984, lon: -87.658668 },
  { id: '41200', name: 'Argyle', lat: 41.973453, lon: -87.65853 },
  { id: '40770', name: 'Lawrence', lat: 41.969139, lon: -87.658493 },
  { id: '40540', name: 'Wilson', lat: 41.964273, lon: -87.657588 },
  { id: '40080', name: 'Sheridan', lat: 41.953775, lon: -87.654929 },
  { id: '41420', name: 'Addison', lat: 41.947428, lon: -87.653626 },
  { id: '41320', name: 'Belmont', lat: 41.939751, lon: -87.65338 },
  { id: '41220', name: 'Fullerton', lat: 41.925051, lon: -87.652866 },
  { id: '40650', name: 'North/Clybourn', lat: 41.910655, lon: -87.649177 },
  { id: '40630', name: 'Clark/Division', lat: 41.90392, lon: -87.631412 },
  { id: '41450', name: 'Chicago', lat: 41.896671, lon: -87.628176 },
  { id: '40330', name: 'Grand', lat: 41.891665, lon: -87.628021 },
  { id: '41660', name: 'Lake', lat: 41.884809, lon: -87.627813 },
  { id: '41090', name: 'Monroe', lat: 41.880745, lon: -87.627696 },
  { id: '40560', name: 'Jackson', lat: 41.878153, lon: -87.627596 },
  { id: '41490', name: 'Harrison', lat: 41.874039, lon: -87.627479 },
  { id: '41400', name: 'Roosevelt', lat: 41.867368, lon: -87.627402 },
  { id: '41000', name: 'Cermak-Chinatown', lat: 41.853206, lon: -87.630968 },
  { id: '40190', name: 'Sox-35th', lat: 41.831191, lon: -87.630636 },
  { id: '41230', name: '47th', lat: 41.810318, lon: -87.63094 },
  { id: '41170', name: 'Garfield', lat: 41.79542, lon: -87.631157 },
  { id: '40910', name: '63rd', lat: 41.780536, lon: -87.630952 },
  { id: '40990', name: '69th', lat: 41.768367, lon: -87.625724 },
  { id: '40240', name: '79th', lat: 41.750419, lon: -87.625112 },
  { id: '41430', name: '87th', lat: 41.735372, lon: -87.624717 },
  { id: '40450', name: '95th/Dan Ryan', lat: 41.722377, lon: -87.624342 },
];

export const stationById = new Map(STATIONS.map((s) => [s.id, s]));
export const stationIndex = new Map(STATIONS.map((s, i) => [s.id, i]));

export const DEFAULT_STATION_ID = '40340'; // Berwyn
export const NORTH_TERMINAL = STATIONS[0];
export const SOUTH_TERMINAL = STATIONS[STATIONS.length - 1];

/** Point on the line at a given latitude, interpolating longitude between neighbouring stations. */
export function pointAtLat(lat: number): { lat: number; lon: number } {
  const first = STATIONS[0];
  const last = STATIONS[STATIONS.length - 1];
  if (lat >= first.lat) return { lat: first.lat, lon: first.lon };
  if (lat <= last.lat) return { lat: last.lat, lon: last.lon };
  for (let i = 0; i < STATIONS.length - 1; i++) {
    const a = STATIONS[i];
    const b = STATIONS[i + 1];
    if (lat <= a.lat && lat >= b.lat) {
      const t = (a.lat - lat) / (a.lat - b.lat);
      return { lat, lon: a.lon + t * (b.lon - a.lon) };
    }
  }
  return { lat: first.lat, lon: first.lon };
}

/** The next station a train will reach, given where it is and which way it is heading. */
export function nextStationFor(lat: number, direction: 'north' | 'south'): Station {
  if (direction === 'south') return STATIONS.find((s) => s.lat < lat) ?? STATIONS[STATIONS.length - 1];
  return [...STATIONS].reverse().find((s) => s.lat > lat) ?? STATIONS[0];
}
