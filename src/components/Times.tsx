import type { CSSProperties } from 'react';
import type { Station } from '../data/stations';
import { NORTH_TERMINAL, SOUTH_TERMINAL } from '../data/stations';
import { laneTimes, type LaneTimes } from '../lib/line';
import type { Arrival, Direction } from '../lib/types';
import { ArrowIcon } from './Icons';

interface Props {
  /** 'cols' puts north and south side by side, 'rows' stacks them */
  layout: 'cols' | 'rows';
  station: Station;
  /** Arrivals already filtered to trains that have not left yet */
  arrivals: Arrival[] | null;
  loading: boolean;
  error: string | null;
  now: number;
}

/** The big numbers: minutes to the next train each way, and the two after it in small type. */
export function Times({ layout, station, arrivals, loading, error, now }: Props) {
  const lanes = {
    north: laneTimes(arrivals ?? [], 'north', now),
    south: laneTimes(arrivals ?? [], 'south', now),
  };
  // The numerals are sized to fill their room, so they need to know how many digits they must fit.
  // Both lanes share it, so the two numbers always come out the same size.
  const digits = Math.min(
    3,
    Math.max(1, ...Object.values(lanes).map((t) => (t.first && t.minutes != null && !t.due ? String(t.minutes).length : 1))),
  );
  return (
    <div className="times" data-layout={layout} style={{ '--dg': digits } as CSSProperties}>
      {(['north', 'south'] as const).map((d) => (
        <Lane key={d} layout={layout} direction={d} t={lanes[d]} station={station} arrivals={arrivals} loading={loading} error={error} />
      ))}
    </div>
  );
}

interface LaneProps extends Omit<Props, 'layout' | 'now'> {
  layout: 'cols' | 'rows';
  direction: Direction;
  t: LaneTimes;
}

function Lane({ layout, direction, t, station, arrivals, loading, error }: LaneProps) {
  const north = direction === 'north';
  const pending = loading && !arrivals;
  const failed = !arrivals ? error : null;
  // Northbound service has nowhere to go from Howard, and southbound has nowhere to go from 95th.
  const deadEnd = station.id === (north ? NORTH_TERMINAL.id : SOUTH_TERMINAL.id) && !t.first;

  const head = (
    <div className="lbl">
      <span className="dir" aria-hidden>
        <ArrowIcon dir={north ? 'up' : 'down'} width={14} height={14} strokeWidth={2.4} />
      </span>
      <span>
        {north ? 'North' : 'South'} <b>to {north ? 'Howard' : '95th'}</b>
      </span>
    </div>
  );

  let figure;
  let showThen = false;
  if (pending) {
    figure = <span className="sk sk-num" aria-busy="true" />;
  } else if (failed) {
    figure = (
      <div className="note">
        <div>Can't load trains</div>
        <small>{failed}</small>
      </div>
    );
  } else if (deadEnd) {
    figure = (
      <div className="note">
        <div>Terminal station</div>
        <small>Trains here only leave toward {north ? SOUTH_TERMINAL.name : NORTH_TERMINAL.name}.</small>
      </div>
    );
  } else if (!t.first || t.minutes == null) {
    figure = (
      <div className="note">
        <div>No trains soon</div>
        <small>Nothing predicted in the next half hour.</small>
      </div>
    );
  } else {
    showThen = true;
    figure = (
      <span className="fig">
        {/* Keyed by what it says, so each change slides in instead of swapping. */}
        <span key={t.due ? 'due' : t.minutes} className="num" data-due={t.due} aria-label={t.due ? 'Due now' : `${t.minutes} minutes`}>
          {t.due ? 'Due' : t.minutes}
        </span>
        {!t.due && <span className="unit">min</span>}
      </span>
    );
  }

  const flags = t.first && showThen && (
    <span className="flags">
      {t.first.approaching && <span className="tag tag-amber">Approaching</span>}
      {t.first.delayed && <span className="tag tag-delay">Delayed</span>}
      {t.first.scheduled && <span className="tag">Scheduled</span>}
      {t.first.fault && <span className="tag tag-delay">Fault</span>}
    </span>
  );

  const then = showThen && t.then.length > 0 && (
    <div className="nexts">
      {t.then.map((m, i) => (
        <span key={i}>{m <= 1 ? 'Due' : `${m} min`}</span>
      ))}
    </div>
  );

  const label = north ? 'Trains toward Howard' : 'Trains toward 95th/Dan Ryan';

  if (layout === 'rows') {
    return (
      <div className="lane" data-dir={direction} role="group" aria-label={label}>
        <div className="big">{figure}</div>
        <div className="side">
          {head}
          {then}
          {flags}
        </div>
      </div>
    );
  }

  return (
    <div className="lane" data-dir={direction} role="group" aria-label={label}>
      <div className="lane-head">
        {head}
        {flags}
      </div>
      <div className="big">{figure}</div>
      {then}
    </div>
  );
}
