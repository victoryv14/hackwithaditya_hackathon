import React, { useEffect, useState } from 'react';
import { Compass } from 'lucide-react';
import { Header } from './components/Header';
import { ChamoliMap } from './components/ChamoliMap';
import { MapLegend } from './components/MapLegend';
import { DatasetSummaryBar, GsiFeature } from './components/DatasetSummaryBar';
import {
  LocationInspectorDrawer,
  SusceptibilityQueryResult,
} from './components/LocationInspectorDrawer';
import { FeatureImportancePanel } from './components/FeatureImportancePanel';

const API_BASE_URL = 'http://127.0.0.1:8000';

export const App: React.FC = () => {
  const [gsiFeatures, setGsiFeatures] = useState<GsiFeature[]>([]);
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
    } catch {
      setQueryError('Local query API offline');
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
    <div className="min-h-screen bg-app text-primary flex flex-col font-sans">
      <Header gsiCount={gsiFeatures.length || 674} />

      <main className="flex-1 p-4 sm:p-6 flex flex-col gap-4 overflow-hidden">
        <DatasetSummaryBar
          gsiFeatures={gsiFeatures}
          onSelectGsiLocation={handleSelectGsiLocation}
        />

        <div
          className="bg-card border border-stroke rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs select-none"
          role="status"
        >
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-secondary flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span className="text-muted">Dataset</span>
            <span className="font-medium text-primary">
              Chamoli District (3,470 × 4,442 · 8,308,476 valid pixels · 674 GSI records)
            </span>
          </div>
          <span className="text-muted">
            Click anywhere on the map or a GSI slide to inspect score and top-3 factors
          </span>
        </div>

        {/* Map Viewport */}
        <div className="relative flex-1 min-h-[520px] w-full rounded-xl overflow-hidden border border-stroke">
          <ChamoliMap
            gsiFeatures={gsiFeatures}
            clickedPos={clickedPos}
            clickedTier={queryResult?.tier ?? null}
            focusRequest={focusRequest}
            onMapClick={inspectLocation}
          />
          <MapLegend />
        </div>

        <FeatureImportancePanel />

        <LocationInspectorDrawer
          isOpen={drawerOpen}
          clickedLabel={clickedLabel}
          clickedPos={clickedPos}
          loading={queryLoading}
          error={queryError}
          result={queryResult}
          onClose={() => setDrawerOpen(false)}
        />

        <footer className="text-center text-xs text-muted py-1 select-none">
          LRSS · Chamoli District static terrain RF susceptibility (EPSG:32644) · Spatial test ROC-AUC 0.8979
        </footer>
      </main>
    </div>
  );
};

export default App;
