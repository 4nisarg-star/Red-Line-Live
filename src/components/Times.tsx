import type { Station } from '../data/stations';
import { NORTH_TERMINAL, SOUTH_TERMINAL } from '../data/stations';
import { laneTimes } from '../lib/line';
import type { Arrival, Direction } from '../lib/types';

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
  return (
    <div className="times" data-layout={layout}>
      {(['north', 'south'] as const).map((d) => (
        <Lane key={d} layout={layout} direction={d} station={station} arrivals={arrivals} loading={loading} error={error} now={now} />
      ))}
    </div>
  );
}

interface LaneProps extends Omit<Props, 'layout'> {
  layout: 'cols' | 'rows';
  direction: Direction;
}

function Lane({ layout, direction, station, arrivals, loading, error, now }: LaneProps) {
  const north = direction === 'north';
  const t = laneTimes(arrivals ?? [], direction, now);
  const pending = loading && !arrivals;
  const failed = !arrivals ? error : null;
  // Northbound service has nowhere to go from Howard, and southbound has nowhere to go from 95th.
  const deadEnd = station.id === (north ? NORTH_TERMINAL.id : SOUTH_TERMINAL.id) && !t.first;

  const head = (
    <div className="lbl">
      {north ? 'North' : 'South'} <b>/ {north ? 'Howard' : '95th'}</b>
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
      <>
        <span className="num" data-due={t.due} aria-label={t.due ? 'Due now' : `${t.minutes} minutes`}>
          {t.due ? 'Due' : t.minutes}
        </span>
        {!t.due && <span className="unit">min</span>}
      </>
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
