import type { CSSProperties, ReactNode } from 'react';
import { useCallback, useMemo } from 'react';
import type { Station } from '../data/stations';
import { STATIONS, stationIndex } from '../data/stations';
import { useBrowse } from '../hooks/useBrowse';
import { useFleet } from '../hooks/useFleet';
import { useMediaQuery } from '../hooks/useMedia';
import { liveArrivals } from '../lib/line';
import type { Arrival, Train } from '../lib/types';
import { Dock } from './Dock';
import { ChevronDownIcon, GearIcon, StarIcon } from './Icons';
import { LineMap } from './LineMap';
import { Times } from './Times';
import { ZoomList } from './ZoomList';

interface Props {
  station: Station;
  isFavorite: boolean;
  arrivals: Arrival[] | null;
  loading: boolean;
  error: string | null;
  trains: Train[] | null;
  now: number;
  dock: boolean;
  status: ReactNode;
  onSelect: (id: string) => void;
  onToggleFavorite: () => void;
  onOpenPicker: () => void;
  onOpenSettings: () => void;
  onEnterDock: () => void;
  onExitDock: () => void;
}

/**
 * The whole screen. Wide screens put the skinny map on the left, the pop-up zoom beside it and the numbers
 * on the right. Tall screens stack the numbers on top and run the map along the bottom, with the zoom
 * opening between them. Dock mode replaces all of it with the dimmed display.
 */
export function Board({
  station,
  isFavorite,
  arrivals,
  loading,
  error,
  trains,
  now,
  dock,
  status,
  onSelect,
  onToggleFavorite,
  onOpenPicker,
  onOpenSettings,
  onEnterDock,
  onExitDock,
}: Props) {
  const portrait = useMediaQuery('(orientation: portrait)');
  const sel = stationIndex.get(station.id) ?? 0;
  const commitStation = useCallback((i: number) => onSelect(STATIONS[i].id), [onSelect]);
  const browse = useBrowse(sel, commitStation);
  const fleet = useFleet(trains);
  const live = useMemo(() => (arrivals ? liveArrivals(arrivals, now) : null), [arrivals, now]);
  const layout = portrait ? 'rows' : 'cols';

  if (dock) {
    return (
      <Dock
        layout={layout}
        station={station}
        arrivals={live}
        loading={loading}
        error={error}
        now={now}
        status={status}
        onExit={onExitDock}
      />
    );
  }

  const enterDock = () => {
    browse.close();
    onEnterDock();
  };

  const header = (
    <div className="hdr">
      <div className="eyebrow">{portrait ? 'Red Line' : 'Station'}</div>
      <div className="hdr-actions">
        <div className="tb-group">
          <button
            className="tb-btn"
            onClick={onToggleFavorite}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? `Remove ${station.name} from favorites` : `Add ${station.name} to favorites`}
          >
            <StarIcon filled={isFavorite} width={21} height={21} />
          </button>
          <button className="tb-btn" onClick={onOpenSettings} aria-label="Settings">
            <GearIcon width={21} height={21} />
          </button>
        </div>
        <button className="tb-pill dock-btn" onClick={enterDock} aria-label="Dock mode: keep the screen on">
          Dock
        </button>
      </div>
      <h1 className="name" style={{ '--len': station.name.length } as CSSProperties}>
        {/* With the search button gone, the name is how you reach the full list and your favorites. */}
        <button className="name-btn" onClick={onOpenPicker} aria-label={`${station.name}. Choose another station.`}>
          {station.name}
          <ChevronDownIcon className="name-chev" aria-hidden />
        </button>
      </h1>
    </div>
  );

  const zoom = (
    <ZoomList
      key={portrait ? 'h' : 'v'}
      axis={portrait ? 'h' : 'v'}
      open={browse.open}
      focus={browse.focus}
      sel={sel}
      fleet={fleet}
      onPick={browse.commit}
      onBrowse={browse.browseTo}
      onActivity={browse.touch}
    />
  );

  const map = (
    <LineMap
      key={portrait ? 'h' : 'v'}
      axis={portrait ? 'h' : 'v'}
      sel={sel}
      focus={browse.focus}
      open={browse.open}
      fleet={fleet}
      onOpenAt={browse.openAt}
      onMove={browse.move}
    />
  );

  const times = <Times layout={layout} station={station} arrivals={live} loading={loading} error={error} now={now} />;

  if (!portrait) {
    return (
      <div className="board" data-layout="land" data-open={browse.open}>
        <section className="rail" aria-label="Red Line map">
          <div className="eyebrow rail-eyebrow">Red Line</div>
          {map}
        </section>
        <section className="zoom" inert={!browse.open} aria-label="Browse stations">
          <div className="zoom-in">
            {zoom}
            <div className="zoom-hint">Scroll to browse · Tap to show</div>
          </div>
        </section>
        <section className="stage">
          {header}
          {times}
          <footer className="foot">{status}</footer>
        </section>
      </div>
    );
  }

  return (
    <div className="board" data-layout="port" data-open={browse.open}>
      {header}
      {times}
      <section className="pzoom" inert={!browse.open} aria-label="Browse stations">
        <div className="pzoom-in">
          <div className="zoom-hint">Swipe to browse · Tap to show</div>
          {zoom}
        </div>
      </section>
      <section className="pfoot" aria-label="Red Line map">
        {map}
        <div className="foot">{status}</div>
      </section>
    </div>
  );
}
