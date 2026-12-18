import { useMemo, useState } from 'react';
import { GlassButton, GlassInput, GlassSheet } from '@zakisheriff/liquid-glass';
import { STATIONS, stationById } from '../data/stations';
import { StarIcon } from './Icons';

interface Props {
  open: boolean;
  selectedId: string;
  favorites: string[];
  onSelect: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onClose: () => void;
}

export function StationPicker({ open, selectedId, favorites, onSelect, onToggleFavorite, onClose }: Props) {
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const filtered = useMemo(() => (q ? STATIONS.filter((s) => s.name.toLowerCase().includes(q)) : STATIONS), [q]);
  const favs = q ? [] : favorites.map((id) => stationById.get(id)).filter((s) => s != null);

  const pick = (id: string) => {
    onSelect(id);
    setQuery('');
    onClose();
  };

  return (
    <GlassSheet open={open} onClose={onClose} detents={['medium', 'large']} aria-label="Choose a station">
      <div className="sheet-pad">
        <GlassInput
          type="search"
          placeholder="Search Red Line stations"
          aria-label="Search stations"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery('')}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <div className="stn-scroll">
          {favs.length > 0 && (
            <>
              <div className="list-label">Favorites</div>
              <ul className="stn-list">
                {favs.map((s) => (
                  <Item key={`f-${s.id}`} id={s.id} name={s.name} selected={s.id === selectedId} fav onPick={pick} onFav={onToggleFavorite} />
                ))}
              </ul>
            </>
          )}
          <div className="list-label">{q ? 'Results' : 'All stations, Howard to 95th'}</div>
          {filtered.length === 0 ? (
            <div className="empty-sub">No station matches "{query}".</div>
          ) : (
            <ul className="stn-list">
              {filtered.map((s) => (
                <Item
                  key={s.id}
                  id={s.id}
                  name={s.name}
                  selected={s.id === selectedId}
                  fav={favorites.includes(s.id)}
                  onPick={pick}
                  onFav={onToggleFavorite}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </GlassSheet>
  );
}

interface ItemProps {
  id: string;
  name: string;
  selected: boolean;
  fav: boolean;
  onPick: (id: string) => void;
  onFav: (id: string) => void;
}

function Item({ id, name, selected, fav, onPick, onFav }: ItemProps) {
  return (
    <li className={`stn-item${selected ? ' is-selected' : ''}`}>
      <button className="stn-pick" onClick={() => onPick(id)}>
        <span className="stn-pip" />
        <span>{name}</span>
      </button>
      <GlassButton
        size="sm"
        variant={fav ? 'tinted-filled' : 'clear'}
        tint="#ff2d55"
        icon={<StarIcon filled={fav} width={18} height={18} />}
        onClick={() => onFav(id)}
        aria-pressed={fav}
        aria-label={fav ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
      />
    </li>
  );
}
