import React, { useCallback, useEffect, useState } from 'react';
import { Header } from './components/Header';
import { ChamoliMap } from './components/ChamoliMap';
import { MapLegend } from './components/MapLegend';
import { AreaDistributionPanel } from './components/AreaDistributionPanel';
import { GsiSlideSearch, GsiFeature } from './components/GsiSlideSearch';
import { FeatureImportancePanel } from './components/FeatureImportancePanel';
import {
  IdCurveParams,
  RainfallDuration,
  RainfallTriggerPanel,
} from './components/RainfallTriggerPanel';
import { IdThresholdPanel, IdThresholdPayload } from './components/IdThresholdPanel';
import {
  EvacuationPlan,
  Mc3ResponsePanel,
  RoadRiskItem,
} from './components/Mc3ResponsePanel';
import {
  LocationInspectorDrawer,
  SusceptibilityQueryResult,
} from './components/LocationInspectorDrawer';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

const DEFAULT_CURVE_PARAMS: IdCurveParams = {
  alpha: 2.034,
  alpha_critical: 3.271,
  beta: 0.303,
};

export const App: React.FC = () => {
  const [gsiFeatures, setGsiFeatures] = useState<GsiFeature[]>([]);
  const [rainfallMm, setRainfallMm] = useState<number>(0);
  const [durationH, setDurationH] = useState<RainfallDuration>(24);
  const [curveParams, setCurveParams] = useState<IdCurveParams>(DEFAULT_CURVE_PARAMS);
  const [apiStatus, setApiStatus] = useState<'unknown' | 'online' | 'offline'>('unknown');
  const [railOpen, setRailOpen] = useState<boolean>(true);
  const [clickedPos, setClickedPos] = useState<[number, number] | null>(null);
  const [roads, setRoads] = useState<RoadRiskItem[]>([]);
  const [evacPlan, setEvacPlan] = useState<EvacuationPlan | null>(null);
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
        setApiStatus(res.ok ? 'online' : 'offline');
        if (res.ok) return;
      } catch {
        if (!active) return;
        const isWarmingUp = attempt < 15;
        if (!isWarmingUp) setApiStatus('offline');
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
        if (active && data?.features) setGsiFeatures(data.features as GsiFeature[]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleIdLoaded = useCallback((payload: IdThresholdPayload) => {
    setCurveParams({
      alpha: payload.alpha,
      alpha_critical: payload.alpha_critical ?? payload.alpha * 1.6,
      beta: payload.beta,
    });
  }, []);

  const inspectLocation = useCallback(
    async (
      lat: number,
      lng: number,
      label?: string,
      mmOverride?: number,
      durOverride?: RainfallDuration
    ) => {
      setClickedPos([lat, lng]);
      if (label !== undefined) setClickedLabel(label);
      setDrawerOpen(true);
      setQueryLoading(true);
      setQueryError(null);
      setQueryResult(null);

      const useMm = mmOverride !== undefined ? mmOverride : rainfallMm;
      const useDur = durOverride !== undefined ? durOverride : durationH;
      const rainParams = `&duration_h=${useDur}&rain_mm=${encodeURIComponent(useMm)}`;

      try {
        const res = await fetch(
          `${API_BASE_URL}/api/susceptibility?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}${rainParams}`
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
    },
    [rainfallMm, durationH]
  );

  const handleChangeRainfall = (mm: number) => {
    setRainfallMm(mm);
    if (clickedPos && drawerOpen) {
      void inspectLocation(clickedPos[0], clickedPos[1], clickedLabel ?? undefined, mm, durationH);
    }
  };

  const handleChangeDuration = (hours: RainfallDuration) => {
    setDurationH(hours);
    if (clickedPos && drawerOpen) {
      void inspectLocation(clickedPos[0], clickedPos[1], clickedLabel ?? undefined, rainfallMm, hours);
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
        <div className="relative flex-1 min-h-[460px] lg:min-h-0 bg-app">
          <ChamoliMap
            gsiFeatures={gsiFeatures}
            clickedPos={clickedPos}
            clickedTier={queryResult?.dynamic_tier ?? queryResult?.tier ?? null}
            focusRequest={focusRequest}
            roads={roads}
            evacPlan={evacPlan}
            onMapClick={(lat, lng) => void inspectLocation(lat, lng, '')}
          />
          <MapLegend />
        </div>

        {railOpen && (
          <aside
            className="w-full lg:w-[360px] flex-shrink-0 bg-card border-t lg:border-t-0 lg:border-l border-stroke overflow-y-auto divide-y divide-stroke"
            aria-label="Chamoli susceptibility summary and tools"
          >
            <div className="p-4">
              <RainfallTriggerPanel
                rainfallMm={rainfallMm}
                durationH={durationH}
                curveParams={curveParams}
                onChangeRainfall={handleChangeRainfall}
                onChangeDuration={handleChangeDuration}
              />
            </div>

            <div className="p-4">
              <IdThresholdPanel
                rainfallMm={rainfallMm}
                durationH={durationH}
                curveParams={curveParams}
                onLoaded={handleIdLoaded}
              />
            </div>

            <div className="p-4">
              <Mc3ResponsePanel
                apiBaseUrl={API_BASE_URL}
                rainfallMm={rainfallMm}
                durationH={durationH}
                clickedPos={clickedPos}
                roads={roads}
                evacPlan={evacPlan}
                onRoadsLoaded={setRoads}
                onEvacLoaded={setEvacPlan}
              />
            </div>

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
              LRSS Phase-2 (Chamoli). Static terrain susceptibility (0–1) plus empirical I–D
              rainfall trigger scaling (2013–2025 dated GSI records). 89 lithology polygons remain
              unmapped (shown transparent).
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