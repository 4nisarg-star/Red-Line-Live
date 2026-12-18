import { useCallback, useEffect, useMemo, useState } from 'react';
import { Board } from './components/Board';
import { SettingsSheet } from './components/SettingsSheet';
import { StationPicker } from './components/StationPicker';
import { StatusPill } from './components/StatusPill';
import { Tint } from './components/Tint';
import { DEFAULT_STATION_ID, stationById } from './data/stations';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useNow } from './hooks/useNow';
import { usePolling } from './hooks/usePolling';
import { useWakeLock } from './hooks/useWakeLock';
import { getArrivals, getPositions } from './lib/api';
import type { Settings } from './lib/types';

const DEFAULT_SETTINGS: Settings = {
  size: 'medium',
  keepAwake: false,
  demo: import.meta.env.VITE_DEFAULT_DEMO === '1',
  brightness: 1,
  warmth: 0,
};

export default function App() {
  const [stationId, setStationId] = useLocalStorage('rl:station', DEFAULT_STATION_ID);
  const [favorites, setFavorites] = useLocalStorage<string[]>('rl:favorites', [DEFAULT_STATION_ID]);
  const [stored, setSettings] = useLocalStorage<Settings>('rl:settings', DEFAULT_SETTINGS);
  // Settings saved before a option existed don't have it, so fill the gaps from the defaults.
  const settings = useMemo<Settings>(() => ({ ...DEFAULT_SETTINGS, ...stored }), [stored]);
  const [dock, setDock] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const station = stationById.get(stationId) ?? stationById.get(DEFAULT_STATION_ID)!;
  const now = useNow(1000);

  const arrivals = usePolling((s) => getArrivals(station.id, settings.demo, s), 20000, `arr:${station.id}:${settings.demo}`);
  const positions = usePolling((s) => getPositions(settings.demo, s), 12000, `pos:${settings.demo}`);

  // Dock mode always keeps the screen on, whatever the setting says.
  useWakeLock(settings.keepAwake || dock);

  useEffect(() => {
    document.documentElement.dataset.size = settings.size;
    document.documentElement.dataset.theme = 'ink';
  }, [settings.size]);

  const delayedCount = (positions.data ?? []).filter((t) => t.delayed).length;

  const isFavorite = favorites.includes(station.id);
  const toggleFavorite = useCallback(
    (id: string) => setFavorites((prev) => (prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id])),
    [setFavorites],
  );
  const selectStation = useCallback((id: string) => setStationId(id), [setStationId]);
  const closePicker = useCallback(() => setPickerOpen(false), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const enterDock = useCallback(() => setDock(true), []);
  const exitDock = useCallback(() => setDock(false), []);

  return (
    <div className="app">
      <Tint brightness={settings.brightness} warmth={settings.warmth} />
      <Board
        station={station}
        isFavorite={isFavorite}
        arrivals={arrivals.data}
        loading={arrivals.loading}
        error={arrivals.error}
        trains={positions.data}
        now={now}
        dock={dock}
        status={
          <StatusPill
            demo={settings.demo}
            loading={arrivals.loading}
            error={arrivals.error}
            hasData={arrivals.data != null}
            updatedAt={arrivals.updatedAt}
            trains={positions.data ? positions.data.length : null}
            delayed={delayedCount}
            onRetry={arrivals.refresh}
          />
        }
        onSelect={selectStation}
        onToggleFavorite={() => toggleFavorite(station.id)}
        onOpenPicker={() => setPickerOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onEnterDock={enterDock}
        onExitDock={exitDock}
      />

      <StationPicker
        open={pickerOpen}
        selectedId={station.id}
        favorites={favorites}
        onSelect={selectStation}
        onToggleFavorite={toggleFavorite}
        onClose={closePicker}
      />
      <SettingsSheet open={settingsOpen} settings={settings} onChange={setSettings} onClose={closeSettings} />
    </div>
  );
}
