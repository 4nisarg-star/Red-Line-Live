import type { CSSProperties } from 'react';
import type { Station } from '../data/stations';
import { NORTH_TERMINAL, SOUTH_TERMINAL } from '../data/stations';
import { minutesUntil } from '../lib/time';
import type { Arrival, Direction } from '../lib/types';
import { ArrowIcon } from './Icons';

interface PanelProps {
  station: Station;
  arrivals: Arrival[] | null;
  loading: boolean;
  error: string | null;
  now: number;
  open: boolean;
  onToggle: () => void;
}

const MAX_ROWS = 4;

export function ArrivalPanel({ station, arrivals, loading, error, now, open, onToggle }: PanelProps) {
  // Drop trains that left more than a minute ago while waiting on the next refresh.
  const live = (arrivals ?? []).filter((a) => a.etaMs > now - 60000);
  const pending = loading && !arrivals;
  const failed = !arrivals ? error : null;

  return (
    <section className="panel" data-open={open} aria-label="Arrivals">
      <div className="hl-card reveal" style={{ '--d': '90ms' } as CSSProperties}>
        <div className="cols">
          {(['north', 'south'] as const).map((d) => (
            <Column
              key={d}
              direction={d}
              station={station}
              arrivals={live.filter((a) => a.direction === d)}
              loading={pending}
              error={failed}
              now={now}
            />
          ))}
        </div>
        <button className="more" onClick={onToggle} aria-expanded={open}>
          {open ? '\u2212 Fewer trains' : '+ More trains'}
        </button>
      </div>
    </section>
  );
}

interface ColumnProps {
  direction: Direction;
  station: Station;
  arrivals: Arrival[];
  loading: boolean;
  error: string | null;
  now: number;
}

function Column({ direction, station, arrivals, loading, error, now }: ColumnProps) {
  const north = direction === 'north';
  // Northbound service has nowhere to go from Howard, and southbound has nowhere to go from 95th.
  const deadEnd = station.id === (north ? NORTH_TERMINAL.id : SOUTH_TERMINAL.id);
  const dead = deadEnd && arrivals.length === 0;

  return (
    <div className="col" aria-label={north ? 'Trains toward Howard' : 'Trains toward 95th/Dan Ryan'}>
      <div className="eyebrow col-head">
        <ArrowIcon dir={north ? 'up' : 'down'} width={13} height={13} />
        <span className="col-title">{north ? 'Howard' : '95th/Dan Ryan'}</span>
      </div>

      {loading ? (
        <div className="t t-first" aria-busy="true">
          <span className="sk sk-big" />
          <span className="sk sk-line" />
        </div>
      ) : error ? (
        <div className="note">
          <div>Can't load trains</div>
          <small>{error}</small>
        </div>
      ) : dead ? (
        <div className="note">
          <div>Terminal station</div>
          <small>Trains here only leave toward {north ? SOUTH_TERMINAL.name : NORTH_TERMINAL.name}.</small>
        </div>
      ) : arrivals.length === 0 ? (
        <div className="note">
          <div>No trains soon</div>
          <small>Nothing predicted in the next half hour.</small>
        </div>
      ) : (
        arrivals.slice(0, MAX_ROWS).map((a, i) => <Row key={a.id} arrival={a} first={i === 0} now={now} />)
      )}
    </div>
  );
}

function Row({ arrival: a, first, now }: { arrival: Arrival; first: boolean; now: number }) {
  const mins = minutesUntil(a.etaMs, now);
  const due = mins <= 1;
  const flags = (
    <>
      {a.approaching && <span className="tag tag-amber">Approaching</span>}
      {a.delayed && <span className="tag tag-delay">Delayed</span>}
      {a.scheduled && <span className="tag">Scheduled</span>}
      {a.fault && <span className="tag tag-delay">Fault</span>}
    </>
  );

  if (first) {
    return (
      <div className="t t-first">
        <div className={`t-num${due ? ' due' : ''}`} aria-label={due ? 'Due now' : `${mins} minutes`}>
          {due ? 'Due' : mins}
          {!due && <span className="t-unit">min</span>}
        </div>
        <div className="t-meta">
          <span>Run {a.run}</span>
          {flags}
        </div>
      </div>
    );
  }

  return (
    <div className="t t-next">
      <span className="t-n">
        {due ? 'Due' : mins}
        {!due && <small>min</small>}
      </span>
      <span className="t-meta">
        <span>Run {a.run}</span>
        {flags}
      </span>
    </div>
  );
}
