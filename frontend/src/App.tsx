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
  evaluateRainfallTrigger,
} from './components/RainfallTriggerPanel';
import { IdThresholdPanel, IdThresholdPayload } from './components/IdThresholdPanel';
import {
  AuthUser,
  EvacuationPlan,
  Mc3ResponsePanel,
  RoadRiskItem,
} from './components/Mc3ResponsePanel';
import { getRolePolicy } from './config/roleAccess';
import { useLanguage } from './i18n/LanguageContext';
import { OnboardingTour } from './components/OnboardingTour';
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
  const { t } = useLanguage();
  const [gsiFeatures, setGsiFeatures] = useState<GsiFeature[]>([]);
  const [tourOpen, setTourOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('lrss_tour_seen') !== '1';
    } catch {
      return false;
    }
  });
  const [rainfallMm, setRainfallMm] = useState<number>(0);
  const [durationH, setDurationH] = useState<RainfallDuration>(24);
  const [curveParams, setCurveParams] = useState<IdCurveParams>(DEFAULT_CURVE_PARAMS);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const policy = getRolePolicy(currentUser?.role);
  const trigger = evaluateRainfallTrigger(rainfallMm, durationH, curveParams);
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
      } catch {
        setQueryError('Local query API offline');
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

  // Keep loaded road-risk and evacuation route layers dynamically bound to rainfall trigger
  useEffect(() => {
    if (roads.length === 0 && !evacPlan) return;
    let active = true;
    const timer = setTimeout(() => {
      if (roads.length > 0) {
        fetch(`${API_BASE_URL}/api/roads/risk?duration_h=${durationH}&rain_mm=${rainfallMm}`)
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (active && data?.roads) setRoads(data.roads as RoadRiskItem[]);
          })
          .catch(() => {});
      }
      if (evacPlan) {
        const { lat, lng } = evacPlan.origin;
        fetch(
          `${API_BASE_URL}/api/evacuation/route?lat=${lat}&lng=${lng}&duration_h=${durationH}&rain_mm=${rainfallMm}`
        )
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (active && data?.route) setEvacPlan(data as EvacuationPlan);
          })
          .catch(() => {});
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [rainfallMm, durationH, roads.length > 0, Boolean(evacPlan)]);

  const handleSelectGsiLocation = (lat: number, lng: number, label: string) => {
    setFocusRequest((prev) => ({
      lat,
      lng,
      zoom: 12,
      seq: (prev?.seq ?? 0) + 1,
    }));
    void inspectLocation(lat, lng, `GSI Slide · ${label}`);
  };

  const closeTour = () => {
    setTourOpen(false);
    try {
      window.localStorage.setItem('lrss_tour_seen', '1');
    } catch {
      // ignore
    }
  };

  const levelWord =
    trigger.level === 'CRITICAL'
      ? t.highRiskBadge
      : trigger.level === 'WATCH'
        ? t.watchBadge
        : t.safeBadge;
  const ttsSummary = queryResult?.rainfall_trigger
    ? `${t.district}. ${t.rainfallTrigger}: ${rainfallMm} mm, ${durationH} ${t.hours}. ${levelWord}. ${t.rainfallTriggeredRisk}: ${queryResult.rainfall_trigger.dynamic_score.toFixed(2)}.`
    : `${t.district}. ${t.rainfallTrigger}: ${rainfallMm} mm, ${durationH} ${t.hours}. ${levelWord}.`;

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden overflow-x-hidden bg-app text-primary flex flex-col font-sans">
      <Header
        gsiCount={gsiFeatures.length || 674}
        policy={policy}
        railOpen={railOpen}
        ttsSummary={ttsSummary}
        onToggleRail={() => setRailOpen((prev) => !prev)}
        onOpenTour={() => setTourOpen(true)}
      />

      <main className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        <div className="relative flex-1 min-h-[460px] lg:min-h-0 bg-app">
          <ChamoliMap
            gsiFeatures={gsiFeatures}
            clickedPos={clickedPos}
            clickedTier={queryResult?.dynamic_tier ?? queryResult?.tier ?? null}
            focusRequest={focusRequest}
            roads={policy.canViewRoadRisk ? roads : []}
            evacPlan={policy.canPlanEvacuation ? evacPlan : null}
            rainfallMm={rainfallMm}
            durationH={durationH}
            curveParams={curveParams}
            triggerLevel={trigger.level}
            triggerRatio={trigger.ratio}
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
                showTechnicalNote={policy.showTechnicalIdNote}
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
                user={currentUser}
                policy={policy}
                onAuthChange={setCurrentUser}
                onRoadsLoaded={setRoads}
                onEvacLoaded={setEvacPlan}
              />
            </div>

            {policy.showAreaBreakdown && (
              <div className="p-4">
                <AreaDistributionPanel />
              </div>
            )}

            {policy.showGsiSearch && (
              <div className="p-4">
                <GsiSlideSearch
                  gsiFeatures={gsiFeatures}
                  onSelectGsiLocation={handleSelectGsiLocation}
                />
              </div>
            )}

            {policy.showFeatureImportance && (
              <div className="p-4">
                <FeatureImportancePanel />
              </div>
            )}

            <footer className="p-4 text-[11px] text-muted leading-relaxed">
              {policy.showTechnicalTelemetry ? t.techFooter : t.publicFooter}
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
        showModelDetails={policy.showModelDetails}
        onClose={() => setDrawerOpen(false)}
      />

      <OnboardingTour open={tourOpen} onClose={closeTour} />
    </div>
  );
};

export default App;