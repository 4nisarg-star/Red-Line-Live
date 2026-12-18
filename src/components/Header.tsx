import type { ReactNode } from 'react';
import { GlassButton, GlassCard } from '@zakisheriff/liquid-glass';
import type { Station } from '../data/stations';
import { stationById } from '../data/stations';
import type { MapMode } from './TrackMap';
import { ExpandIcon, GearIcon, SearchIcon, StarIcon, TargetIcon } from './Icons';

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

const RED = '#ff2d55';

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
      <GlassCard padding="0.8rem 0.9rem 0.8rem 1.2rem" radius="30px" intensity={6}>
        <div className="topbar-inner">
          <div className="tb-id">
            <div className="eyebrow">Red Line</div>
            <h1 className="station-name">{station.name}</h1>
            <div className="tb-status">{status}</div>
          </div>
          <div className="tb-actions">
            <GlassButton
              variant={isFavorite ? 'tinted-filled' : 'glass'}
              tint={RED}
              icon={<StarIcon filled={isFavorite} />}
              onClick={onToggleFavorite}
              aria-pressed={isFavorite}
              aria-label={isFavorite ? `Remove ${station.name} from favorites` : `Add ${station.name} to favorites`}
            />
            <GlassButton icon={<SearchIcon />} onClick={onOpenPicker} aria-label="Choose station" />
            <GlassButton icon={<GearIcon />} onClick={onOpenSettings} aria-label="Settings" />
          </div>
        </div>
      </GlassCard>

      <div className="chiprow">
        <nav className="chips" aria-label="Favorite stations">
          {favorites.map((id) => {
            const s = stationById.get(id);
            if (!s) return null;
            const on = id === station.id;
            return (
              <GlassButton
                key={id}
                size="sm"
                variant={on ? 'filled' : 'glass'}
                tint={RED}
                aria-current={on ? 'true' : undefined}
                onClick={() => onSelect(id)}
              >
                {s.name}
              </GlassButton>
            );
          })}
        </nav>
        <GlassButton
          size="sm"
          icon={mode === 'focus' ? <ExpandIcon width={18} height={18} /> : <TargetIcon width={18} height={18} />}
          onClick={onToggleMode}
          aria-label={mode === 'focus' ? 'Show the whole city' : `Zoom to ${station.name}`}
        />
      </div>
    </div>
  );
}
