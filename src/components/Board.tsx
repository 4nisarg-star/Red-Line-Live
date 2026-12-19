import type { CSSProperties, ReactNode } from 'react';
import { useMotionValue, useReducedMotion } from 'motion/react';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { Station } from '../data/stations';
import { STATIONS, stationIndex } from '../data/stations';
import { useBrowse } from '../hooks/useBrowse';
import { useFleet } from '../hooks/useFleet';
import { useMediaQuery } from '../hooks/useMedia';
import { liveArrivals } from '../lib/line';
import type { Arrival, Train } from '../lib/types';
import { Dock } from './Dock';
import { DockZoom } from './DockZoom';
import { ChevronDownIcon, GearIcon, StarIcon } from './Icons';
import { LineMap } from './LineMap';
import { Times } from './Times';
import { ZoomList } from './ZoomList';

/** Where the screen is between the board and the dock: settled on one, or the camera moving to or from the other. */
type Phase = 'board' | 'enter' | 'dock' | 'leave';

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
  // Where the station list is centred, as a fractional index: the list moves it, the map's ball and lit stretch follow.
  const reelPos = useMotionValue(sel);
  const live = useMemo(() => (arrivals ? liveArrivals(arrivals, now) : null), [arrivals, now]);
  const layout = portrait ? 'rows' : 'cols';

  // Dock mode isn't a swap. The board stays up while the camera flies from the whole-line map into the
  // station (and back out on exit), so there is a moving phase between each settled one.
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<Phase>(dock ? 'dock' : 'board');
  const wantDock = useRef(dock);
  wantDock.current = dock;
  if (reduced) {
    const settled: Phase = dock ? 'dock' : 'board';
    if (phase !== settled) setPhase(settled);
  } else {
    if (dock && phase === 'board') setPhase('enter');
    if (!dock && phase === 'dock') setPhase('leave');
  }
  const moved = useCallback(
    () =>
      setPhase((p) => {
        // If the person changed their mind mid-move, carry straight on into the other one.
        if (p === 'enter') return wantDock.current ? 'dock' : 'leave';
        return wantDock.current ? 'enter' : 'board';
      }),
    [],
  );

  const dockView = (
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
      pos={reelPos}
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
      pos={reelPos}
      onOpenAt={browse.openAt}
      onMove={browse.move}
    />
  );

  const times = <Times layout={layout} station={station} arrivals={live} loading={loading} error={error} now={now} />;

  const boardView = !portrait ? (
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
  ) : (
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

  return (
    <>
      {phase !== 'dock' && boardView}
      {phase !== 'board' && dockView}
      {(phase === 'enter' || phase === 'leave') && (
        <DockZoom key={phase} axis={portrait ? 'h' : 'v'} sel={sel} direction={phase === 'enter' ? 'in' : 'out'} onDone={moved} />
      )}
    </>
  );
}
