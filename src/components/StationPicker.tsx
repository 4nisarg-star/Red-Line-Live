import { useMemo, useState } from 'react';
import { STATIONS, stationById } from '../data/stations';
import { CheckIcon, CloseIcon, SearchIcon, StarIcon } from './Icons';
import { Sheet } from './ui/Sheet';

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
    <Sheet open={open} onClose={onClose} eyebrow="Howard to 95th" title="Choose a station" tall>
      <div className="sheet-field">
        <div className="field">
          <SearchIcon className="field-icon" width={18} height={18} />
          <input
            type="search"
            placeholder="Search Red Line stations"
            aria-label="Search stations"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
          />
          {query && (
            <button className="field-clear" onClick={() => setQuery('')} aria-label="Clear search">
              <CloseIcon width={16} height={16} />
            </button>
          )}
        </div>
      </div>
      <div className="sheet-body">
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
        <div className="list-label">{q ? 'Results' : 'All stations'}</div>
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
    </Sheet>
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
        <CheckIcon className="stn-check" width={18} height={18} aria-hidden />
        <span>{name}</span>
      </button>
      <button
        className="ibtn"
        onClick={() => onFav(id)}
        aria-pressed={fav}
        aria-label={fav ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
      >
        <StarIcon filled={fav} width={20} height={20} />
      </button>
    </li>
  );
}
