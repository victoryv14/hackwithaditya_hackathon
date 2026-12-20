import React, { useEffect, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Tooltip,
  GeoJSON,
  CircleMarker,
  Polyline,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import type { GeoJsonObject } from 'geojson';
import { CloudRain, Crosshair, RotateCcw } from 'lucide-react';
import { RiskTier } from '../types/corridor';
import type { GsiFeature } from './GsiSlideSearch';
import type { EvacuationPlan, RoadRiskItem } from './Mc3ResponsePanel';
import type { IdCurveParams, RainfallDuration } from './RainfallTriggerPanel';
import { DynamicSusceptibilityLayer } from './DynamicSusceptibilityLayer';
import { useLanguage } from '../i18n/LanguageContext';

export const TIER_COLORS: Record<RiskTier, string> = {
  VERY_LOW: '#38BDF8',
  LOW: '#2DD4BF',
  MODERATE: '#FBBF24',
  HIGH: '#FB923C',
  VERY_HIGH: '#F43F5E',
};

const CHAMOLI_RASTER_BOUNDS: [[number, number], [number, number]] = [
  [29.91351021177557, 79.04641638006066],
  [31.08785660399595, 80.11252048131543],
];
const CHAMOLI_CENTER: [number, number] = [30.50, 79.58];

interface ChamoliMapProps {
  gsiFeatures: GsiFeature[];
  clickedPos: [number, number] | null;
  clickedTier: RiskTier | null;
  focusRequest: { lat: number; lng: number; zoom: number; seq: number } | null;
  roads?: RoadRiskItem[];
  evacPlan?: EvacuationPlan | null;
  rainfallMm?: number;
  durationH?: RainfallDuration;
  curveParams: IdCurveParams;
  triggerLevel?: 'SAFE' | 'WATCH' | 'CRITICAL';
  triggerRatio?: number;
  onMapClick: (lat: number, lng: number, label?: string) => void;
}

const MapFocusController: React.FC<{
  focusRequest: { lat: number; lng: number; zoom: number; seq: number } | null;
}> = ({ focusRequest }) => {
  const map = useMap();

  useEffect(() => {
    if (focusRequest) {
      map.flyTo([focusRequest.lat, focusRequest.lng], focusRequest.zoom, { duration: 0.65 });
    }
  }, [focusRequest, map]);

  return null;
};

const MapClickHandler: React.FC<{ onMapClick: (lat: number, lng: number) => void }> = ({
  onMapClick,
}) => {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

export const ChamoliMap: React.FC<ChamoliMapProps> = ({
  gsiFeatures,
  clickedPos,
  clickedTier,
  focusRequest,
  roads = [],
  evacPlan = null,
  rainfallMm = 0,
  durationH = 24,
  curveParams,
  triggerLevel = 'SAFE',
  triggerRatio = 0,
  onMapClick,
}) => {
  const { t } = useLanguage();
  const [basemap, setBasemap] = useState<'dark' | 'satellite' | 'street'>('dark');
  const [showSusceptibility, setShowSusceptibility] = useState<boolean>(true);
  const [showGsiInventory, setShowGsiInventory] = useState<boolean>(true);
  const [chamoliBoundary, setChamoliBoundary] = useState<GeoJsonObject | null>(null);
  const [resetTarget, setResetTarget] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    seq: number;
  } | null>(null);

  const BASEMAP_CONFIGS = {
    dark: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri',
      label: t.basemapDark,
    },
    satellite: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri',
      label: t.basemapSatellite,
    },
    street: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap',
      label: t.basemapStreet,
    },
  };

  useEffect(() => {
    let active = true;
    fetch('/data/chamoli_boundary.geojson')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setChamoliBoundary(data as GeoJsonObject);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const activeFocus = focusRequest ?? resetTarget;

  // Subtle Chamoli boundary accent reflecting rainfall trigger level
  const rainFactor = Math.min(1, Math.max(0, rainfallMm / 200));
  const boundaryColor =
    triggerLevel === 'CRITICAL'
      ? '#F43F5E'
      : triggerLevel === 'WATCH'
        ? '#FBBF24'
        : '#38BDF8';
  const boundaryFillOpacity =
    rainfallMm === 0
      ? 0
      : triggerLevel === 'CRITICAL'
        ? Math.min(0.14, 0.06 + rainFactor * 0.08)
        : triggerLevel === 'WATCH'
          ? 0.05
          : 0.02;
  const badgeClasses =
    triggerLevel === 'CRITICAL'
      ? 'border-tier-veryHigh/60 bg-tier-veryHigh/15 text-tier-veryHigh'
      : triggerLevel === 'WATCH'
        ? 'border-tier-moderate/60 bg-tier-moderate/15 text-tier-moderate'
        : 'border-stroke-strong bg-card/92 text-secondary';

  return (
    <div
      className="relative w-full h-full min-h-[420px] bg-app overflow-hidden"
      role="application"
      aria-label="Chamoli District Landslide Susceptibility Map"
    >
      {/* Floating top-right toolbar */}
      <div className="absolute top-3 right-3 z-[1000] flex flex-wrap items-center justify-end gap-2 text-xs max-w-[calc(100%-64px)]">
        {/* Layer toggles */}
        <div className="flex items-center gap-3 bg-card/92 backdrop-blur-md border border-stroke-strong px-2.5 h-8 rounded-md shadow-overlay">
          <label className="flex items-center gap-1.5 cursor-pointer text-primary text-[11px] font-medium select-none">
            <input
              type="checkbox"
              checked={showSusceptibility}
              onChange={(e) => setShowSusceptibility(e.target.checked)}
              className="accent-sky-focus rounded"
            />
            <span>{t.rfLayer}</span>
          </label>
          <span className="h-3.5 w-px bg-stroke" aria-hidden="true" />
          <label className="flex items-center gap-1.5 cursor-pointer text-primary text-[11px] font-medium select-none">
            <input
              type="checkbox"
              checked={showGsiInventory}
              onChange={(e) => setShowGsiInventory(e.target.checked)}
              className="accent-sky-focus rounded"
            />
            <span>
              GSI <span className="hidden sm:inline text-muted font-mono">({gsiFeatures.length})</span>
            </span>
          </label>
        </div>

        {/* Basemap segmented control */}
        <div
          className="flex items-center bg-card/92 backdrop-blur-md border border-stroke-strong p-0.5 h-8 rounded-md shadow-overlay"
          role="group"
          aria-label="Basemap style"
        >
          {(['dark', 'satellite', 'street'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setBasemap(mode)}
              className={`px-2 h-full rounded-[4px] text-[11px] font-medium transition-colors focus:outline-none focus:ring-1 focus:ring-sky-focus ${
                basemap === mode
                  ? 'bg-elevated text-primary border border-stroke-strong'
                  : 'text-secondary hover:text-primary border border-transparent'
              }`}
            >
              {BASEMAP_CONFIGS[mode].label}
            </button>
          ))}
        </div>

        {/* Reset view */}
        <button
          type="button"
          onClick={() =>
            setResetTarget((prev) => ({
              lat: CHAMOLI_CENTER[0],
              lng: CHAMOLI_CENTER[1],
              zoom: 9,
              seq: (prev?.seq ?? 0) + 1,
            }))
          }
          className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md bg-card/92 backdrop-blur-md border border-stroke-strong text-[11px] font-medium text-secondary hover:text-primary hover:bg-elevated transition-colors shadow-overlay focus:outline-none focus:ring-2 focus:ring-sky-focus"
          title="Reset view to Chamoli District"
          aria-label="Reset map view"
        >
          <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span className="hidden sm:inline">{t.resetView}</span>
        </button>
      </div>

      {/* Live rainfall-trigger binding badge */}
      <div
        className={`pointer-events-none absolute top-3 left-14 z-[1000] hidden sm:inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md backdrop-blur-md border shadow-overlay text-[11px] font-mono ${badgeClasses}`}
        role="status"
        aria-live="polite"
      >
        <CloudRain className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>
          {rainfallMm === 0
            ? t.staticTerrainLabel
            : `${triggerLevel === 'CRITICAL' ? t.highRiskBadge : triggerLevel === 'WATCH' ? t.watchBadge : t.safeBadge} · ${rainfallMm} mm / ${durationH}h (${triggerRatio.toFixed(1)}×)`}
        </span>
      </div>

      {/* Subtle click hint (disappears after first selection) */}
      {!clickedPos && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-[999] hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-card/90 backdrop-blur-md border border-stroke text-[11px] text-secondary shadow-overlay">
          <Crosshair className="w-3.5 h-3.5 text-sky-focus" strokeWidth={1.75} aria-hidden="true" />
          <span>{t.clickMapHint}</span>
        </div>
      )}

      <MapContainer
        center={CHAMOLI_CENTER}
        zoom={9}
        className="w-full h-full"
        zoomControl={true}
        attributionControl={true}
      >
        <MapFocusController focusRequest={activeFocus} />
        <MapClickHandler onMapClick={(lat, lng) => onMapClick(lat, lng)} />

        <TileLayer
          key={basemap}
          attribution={BASEMAP_CONFIGS[basemap].attribution}
          url={BASEMAP_CONFIGS[basemap].url}
          maxZoom={17}
        />

        {showSusceptibility && (
          <DynamicSusceptibilityLayer
            urlTemplate="/tiles/susceptibility/{z}/{x}/{y}.png"
            bounds={CHAMOLI_RASTER_BOUNDS}
            rainfallMm={rainfallMm}
            durationH={durationH}
            curveParams={curveParams}
            opacity={0.82}
          />
        )}

        {chamoliBoundary && (
          <GeoJSON
            key={`boundary-${triggerLevel}-${Math.round(boundaryFillOpacity * 100)}`}
            data={chamoliBoundary}
            style={{
              color: boundaryColor,
              weight: triggerLevel === 'CRITICAL' ? 2.2 : 1.5,
              opacity: triggerLevel === 'SAFE' ? 0.8 : 0.95,
              fillColor: boundaryColor,
              fillOpacity: boundaryFillOpacity,
              dashArray: triggerLevel === 'SAFE' ? '4, 4' : undefined,
            }}
          />
        )}

        {showGsiInventory &&
          gsiFeatures.map((feat, idx) => {
            const [lng, lat] = feat.geometry.coordinates;
            const slideName = String(feat.properties['SLIDE NAME'] ?? '').trim();
            const road = String(feat.properties['NH/SH LOCATION'] ?? '').trim();
            const material = String(feat.properties['MATERIAL INVOLVED'] ?? '').trim();
            const label =
              slideName || String(feat.properties['SLIDE NO'] ?? `GSI Slide ${idx + 1}`);

            return (
              <CircleMarker
                key={`gsi-${idx}`}
                center={[lat, lng]}
                radius={3.5}
                pathOptions={{
                  color: '#090B0E',
                  weight: 1,
                  fillColor: '#FBBF24',
                  fillOpacity: 0.9,
                }}
                eventHandlers={{
                  click: (e) => {
                    e.originalEvent.stopPropagation();
                    onMapClick(lat, lng, `GSI Slide · ${label}`);
                  },
                }}
              >
                <Tooltip direction="top" offset={[0, -4]}>
                  <div className="space-y-0.5">
                    <div className="font-sans font-semibold text-primary text-[11px]">{label}</div>
                    {road && <div className="text-secondary text-[10px]">{road}</div>}
                    {material && <div className="text-muted text-[10px]">{material}</div>}
                  </div>
                </Tooltip>
              </CircleMarker>
            );
          })}

        {roads.map((road) => (
          <Polyline
            key={road.id}
            positions={road.coords}
            pathOptions={{
              color:
                road.status === 'CLOSE'
                  ? '#F43F5E'
                  : road.status === 'CAUTION'
                    ? '#FBBF24'
                    : '#2DD4BF',
              weight: 4,
              opacity: 0.9,
            }}
          >
            <Tooltip sticky>
              <div className="text-[11px] font-sans">
                <strong>{road.name}</strong> — {road.status} (max {road.max_risk.toFixed(2)})
              </div>
            </Tooltip>
          </Polyline>
        ))}

        {evacPlan && (
          <>
            <Polyline
              positions={evacPlan.route.coords}
              pathOptions={{ color: '#38BDF8', weight: 4.5, dashArray: '8, 6', opacity: 0.95 }}
            />
            <CircleMarker
              center={[evacPlan.shelter.lat, evacPlan.shelter.lng]}
              radius={8}
              pathOptions={{ color: '#FFFFFF', weight: 2, fillColor: '#2DD4BF', fillOpacity: 1 }}
            >
              <Tooltip permanent direction="top" offset={[0, -8]}>
                <span className="text-[10px] font-sans font-semibold">
                  Shelter: {evacPlan.shelter.name}
                </span>
              </Tooltip>
            </CircleMarker>
          </>
        )}

        {clickedPos && (
          <CircleMarker
            center={clickedPos}
            radius={7}
            pathOptions={{
              color: '#F3F4F6',
              weight: 2.5,
              fillColor: clickedTier ? TIER_COLORS[clickedTier] : '#6E7787',
              fillOpacity: 1,
            }}
          />
        )}
      </MapContainer>
    </div>
  );
};
