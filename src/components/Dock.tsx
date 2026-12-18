import type { ReactNode } from 'react';
import type { Station } from '../data/stations';
import { stationIndex } from '../data/stations';
import type { Arrival } from '../lib/types';
import { DockMap } from './DockMap';
import { Times } from './Times';

interface Props {
  layout: 'cols' | 'rows';
  station: Station;
  arrivals: Arrival[] | null;
  loading: boolean;
  error: string | null;
  now: number;
  status: ReactNode;
  onExit: () => void;
}

/**
 * Dock mode, in the spirit of an always-on display: a black screen that keeps only a dim close-up of the
 * track around the station with the next trains drifting in, the two numbers, north and south, and the
 * station with its update time. The whole layer drifts a few pixels over minutes so a screen left on
 * overnight doesn't burn in.
 */
export function Dock({ layout, station, arrivals, loading, error, now, status, onExit }: Props) {
  const sel = stationIndex.get(station.id) ?? 0;
  return (
    <div className="dock" data-layout={layout}>
      <div className="aod">
        <div className="dock-mapbox">
          <DockMap axis={layout === 'cols' ? 'v' : 'h'} sel={sel} arrivals={arrivals} now={now} />
        </div>

        <div className="dock-main">
          <div className="dock-times">
            <Times layout={layout} station={station} arrivals={arrivals} loading={loading} error={error} now={now} />
          </div>

          <div className="dock-foot">
            <div className="dock-name">{station.name}</div>
            {status}
          </div>
        </div>
      </div>

      <button className="btn dock-exit" onClick={onExit} aria-label="Exit dock mode">
        Exit
      </button>
    </div>
  );
}
