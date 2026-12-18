import type { CSSProperties, ReactNode } from 'react';
import type { Station } from '../data/stations';
import { lanePosition } from '../lib/line';
import type { Arrival, Direction } from '../lib/types';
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
 * Dock mode, in the spirit of an always-on display: a black screen that keeps only a dim version of the
 * approaching trains, the two numbers, north and south, and the station with its update time. The whole
 * layer drifts a few pixels over minutes so a screen left on overnight doesn't burn in.
 */
export function Dock({ layout, station, arrivals, loading, error, now, status, onExit }: Props) {
  return (
    <div className="dock" data-layout={layout}>
      <div className="aod">
        <div className="dock-lanes" aria-hidden="true">
          <span className="dock-station" />
          <span className="dock-letter" data-dir="north">N</span>
          <span className="dock-letter" data-dir="south">S</span>
          <div className="dock-track">
            <span className="dock-rail" data-dir="north" />
            <span className="dock-rail" data-dir="south" />
            {(['north', 'south'] as const).map((d) => (
              <Dots key={d} direction={d} arrivals={arrivals} now={now} />
            ))}
          </div>
        </div>

        <div className="dock-times">
          <Times layout={layout} station={station} arrivals={arrivals} loading={loading} error={error} now={now} />
        </div>

        <div className="dock-foot">
          <div className="dock-name">{station.name}</div>
          {status}
        </div>
      </div>

      <button className="btn dock-exit" onClick={onExit} aria-label="Exit dock mode">
        Exit
      </button>
    </div>
  );
}

function Dots({ direction, arrivals, now }: { direction: Direction; arrivals: Arrival[] | null; now: number }) {
  return (
    <>
      {(arrivals ?? [])
        .filter((a) => a.direction === direction)
        .slice(0, 4)
        .map((a) => (
          <span
            key={a.id}
            className="dock-dot"
            data-dir={direction}
            data-delayed={a.delayed}
            style={{ '--p': `${(lanePosition(a.etaMs, now) * 100).toFixed(2)}%` } as CSSProperties}
          />
        ))}
    </>
  );
}
