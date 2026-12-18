import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrivalPanel } from './components/ArrivalBoard';
import { Header } from './components/Header';
import { SettingsSheet } from './components/SettingsSheet';
import { StationPicker } from './components/StationPicker';
import { StatusPill } from './components/StatusPill';
import { TrackMap, type MapMode } from './components/TrackMap';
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
};

export default function App() {
  const [stationId, setStationId] = useLocalStorage('rl:station', DEFAULT_STATION_ID);
  const [favorites, setFavorites] = useLocalStorage<string[]>('rl:favorites', [DEFAULT_STATION_ID]);
  const [settings, setSettings] = useLocalStorage<Settings>('rl:settings', DEFAULT_SETTINGS);
  const [panelOpen, setPanelOpen] = useState(false);
  const [mode, setMode] = useState<MapMode>('focus');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const station = stationById.get(stationId) ?? stationById.get(DEFAULT_STATION_ID)!;
  const now = useNow(1000);

  const arrivals = usePolling((s) => getArrivals(station.id, settings.demo, s), 20000, `arr:${station.id}:${settings.demo}`);
  const positions = usePolling((s) => getPositions(settings.demo, s), 12000, `pos:${settings.demo}`);

  useWakeLock(settings.keepAwake);

  useEffect(() => {
    document.documentElement.dataset.size = settings.size;
    document.documentElement.dataset.theme = 'dark';
  }, [settings.size]);

  // Stations a delayed train is heading into, so the map can flag them.
  const delayed = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const t of positions.data ?? []) {
      if (!t.delayed || !t.nextStationId) continue;
      map.set(t.nextStationId, [...(map.get(t.nextStationId) ?? []), t.run]);
    }
    return map;
  }, [positions.data]);
  const delayedCount = (positions.data ?? []).filter((t) => t.delayed).length;

  const isFavorite = favorites.includes(station.id);
  const toggleFavorite = useCallback(
    (id: string) => setFavorites((prev) => (prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id])),
    [setFavorites],
  );
  const selectStation = useCallback(
    (id: string) => {
      setStationId(id);
      setMode('focus');
    },
    [setStationId],
  );
  const toggleMode = useCallback(() => setMode((m) => (m === 'focus' ? 'overview' : 'focus')), []);
  const closePicker = useCallback(() => setPickerOpen(false), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  return (
    <div className="app">
      <div className="bg" aria-hidden />

      <div className="maplayer">
        <TrackMap trains={positions.data} selectedId={station.id} mode={mode} onSelect={selectStation} delayed={delayed} />
      </div>

      <Header
        station={station}
        favorites={favorites}
        isFavorite={isFavorite}
        mode={mode}
        onToggleMode={toggleMode}
        onSelect={selectStation}
        onToggleFavorite={() => toggleFavorite(station.id)}
        onOpenPicker={() => setPickerOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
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
      />

      <ArrivalPanel
        station={station}
        arrivals={arrivals.data}
        loading={arrivals.loading}
        error={arrivals.error}
        now={now}
        open={panelOpen}
        onToggle={() => setPanelOpen((v) => !v)}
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
