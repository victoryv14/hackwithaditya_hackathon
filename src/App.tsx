import React, { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { ChamoliMap } from './components/ChamoliMap';
import { MapLegend } from './components/MapLegend';
import { AreaDistributionPanel } from './components/AreaDistributionPanel';
import { GsiSlideSearch, GsiFeature } from './components/GsiSlideSearch';
import { FeatureImportancePanel } from './components/FeatureImportancePanel';
import {
  LocationInspectorDrawer,
  SusceptibilityQueryResult,
} from './components/LocationInspectorDrawer';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export const App: React.FC = () => {
  const [gsiFeatures, setGsiFeatures] = useState<GsiFeature[]>([]);
  const [apiStatus, setApiStatus] = useState<'unknown' | 'online' | 'offline'>('unknown');
  const [railOpen, setRailOpen] = useState<boolean>(true);
  const [clickedPos, setClickedPos] = useState<[number, number] | null>(null);
  const [clickedLabel, setClickedLabel] = useState<string | null>(null);
  const [queryLoading, setQueryLoading] = useState<boolean>(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [queryResult, setQueryResult] = useState<SusceptibilityQueryResult | null>(null);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [focusRequest, setFocusRequest] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    seq: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const checkHealth = async (attempt: number) => {
      try {
        const res = await fetch(`${API_BASE_URL}/health`);
        if (!active) return;
        if (res.ok) {
          setApiStatus('online');
          return;
        }
        setApiStatus('offline');
      } catch {
        if (!active) return;
        // Keep polling: cold-starting Python + rasterio + sklearn can take ~12-15s on Windows.
        // After warm-up, continue checking every 10s so the badge recovers automatically.
        const isWarmingUp = attempt < 15;
        if (!isWarmingUp) {
          setApiStatus('offline');
        }
        timer = setTimeout(() => void checkHealth(attempt + 1), isWarmingUp ? 1500 : 10000);
      }
    };

    void checkHealth(0);
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/data/gsi_inventory_chamoli.geojson')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.features) {
          setGsiFeatures(data.features as GsiFeature[]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const inspectLocation = async (lat: number, lng: number, label?: string) => {
    setClickedPos([lat, lng]);
    setClickedLabel(label ?? null);
    setDrawerOpen(true);
    setQueryLoading(true);
    setQueryError(null);
    setQueryResult(null);

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/susceptibility?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
      );
      if (!res.ok) throw new Error(`API returned ${res.status}`);
      const data: SusceptibilityQueryResult = await res.json();
      setQueryResult(data);
      setApiStatus('online');
    } catch {
      setQueryError('Local query API offline');
      setApiStatus('offline');
    } finally {
      setQueryLoading(false);
    }
  };

  const handleSelectGsiLocation = (lat: number, lng: number, label: string) => {
    setFocusRequest((prev) => ({
      lat,
      lng,
      zoom: 12,
      seq: (prev?.seq ?? 0) + 1,
    }));
    void inspectLocation(lat, lng, `GSI Slide · ${label}`);
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-app text-primary flex flex-col font-sans">
      <Header
        gsiCount={gsiFeatures.length || 674}
        apiStatus={apiStatus}
        railOpen={railOpen}
        onToggleRail={() => setRailOpen((prev) => !prev)}
      />

      <main className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Primary Map Stage */}
        <div className="relative flex-1 min-h-[460px] lg:min-h-0 bg-app">
          <ChamoliMap
            gsiFeatures={gsiFeatures}
            clickedPos={clickedPos}
            clickedTier={queryResult?.tier ?? null}
            focusRequest={focusRequest}
            onMapClick={inspectLocation}
          />
          <MapLegend />
        </div>

        {/* Side Intelligence Rail */}
        {railOpen && (
          <aside
            className="w-full lg:w-[360px] flex-shrink-0 bg-card border-t lg:border-t-0 lg:border-l border-stroke overflow-y-auto divide-y divide-stroke"
            aria-label="Chamoli susceptibility summary and tools"
          >
            <div className="p-4">
              <AreaDistributionPanel />
            </div>

            <div className="p-4">
              <GsiSlideSearch
                gsiFeatures={gsiFeatures}
                onSelectGsiLocation={handleSelectGsiLocation}
              />
            </div>

            <div className="p-4">
              <FeatureImportancePanel />
            </div>

            <footer className="p-4 text-[11px] text-muted leading-relaxed">
              Static terrain susceptibility (0–1), not calibrated landslide probability. Rainfall
              thresholds are not yet calibrated. 89 lithology polygons remain unmapped (shown
              transparent).
            </footer>
          </aside>
        )}
      </main>

      <LocationInspectorDrawer
        isOpen={drawerOpen}
        clickedLabel={clickedLabel}
        clickedPos={clickedPos}
        loading={queryLoading}
        error={queryError}
        result={queryResult}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
};

export default App;
