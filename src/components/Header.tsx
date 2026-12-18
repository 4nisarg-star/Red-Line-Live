import type { CSSProperties, ReactNode } from 'react';
import type { Station } from '../data/stations';
import { stationById } from '../data/stations';
import type { MapMode } from './TrackMap';
import { ExpandIcon, GearIcon, SearchIcon, StarIcon, TargetIcon } from './Icons';
import { RollText } from './ui/RollText';

interface Props {
  station: Station;
  favorites: string[];
  isFavorite: boolean;
  status: ReactNode;
  mode: MapMode;
  onToggleMode: () => void;
  onSelect: (id: string) => void;
  onToggleFavorite: () => void;
  onOpenPicker: () => void;
  onOpenSettings: () => void;
}

export function Header({
  station,
  favorites,
  isFavorite,
  status,
  mode,
  onToggleMode,
  onSelect,
  onToggleFavorite,
  onOpenPicker,
  onOpenSettings,
}: Props) {
  return (
    <div className="top">
      <div className="hl-card reveal" style={{ '--d': '0ms' } as CSSProperties}>
        <div className="hdr-row">
          <div className="eyebrow">Red Line</div>
          <div className="hdr-actions">
            <button
              className="ibtn"
              onClick={onToggleFavorite}
              aria-pressed={isFavorite}
              aria-label={isFavorite ? `Remove ${station.name} from favorites` : `Add ${station.name} to favorites`}
            >
              <StarIcon filled={isFavorite} width={18} height={18} />
            </button>
            <button className="ibtn" onClick={onOpenPicker} aria-label="Choose station">
              <SearchIcon width={18} height={18} />
            </button>
            <button className="ibtn" onClick={onOpenSettings} aria-label="Settings">
              <GearIcon width={18} height={18} />
            </button>
          </div>
        </div>

        <h1 className="station-name" aria-label={station.name}>
          <RollText key={station.id} text={station.name} />
        </h1>
        <div className="hdr-status">{status}</div>

        <div className="hdr-foot">
          <nav className="chips" aria-label="Favorite stations">
            {favorites.length === 0 && <span className="status-dim chip-empty">Star a station to pin it here</span>}
            {favorites.map((id) => {
              const s = stationById.get(id);
              if (!s) return null;
              const on = id === station.id;
              return (
                <button key={id} className="chip" aria-current={on ? 'true' : undefined} onClick={() => onSelect(id)}>
                  {s.name}
                </button>
              );
            })}
          </nav>
          <button
            className="mode-btn"
            onClick={onToggleMode}
            aria-label={mode === 'focus' ? 'Show the whole city' : `Zoom to ${station.name}`}
          >
            {mode === 'focus' ? <ExpandIcon width={18} height={18} /> : <TargetIcon width={18} height={18} />}
          </button>
        </div>
      </div>
    </div>
  );
}
