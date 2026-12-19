import React, { useEffect, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Tooltip,
  GeoJSON,
  CircleMarker,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import type { GeoJsonObject } from 'geojson';
import { RiskTier } from '../types/corridor';
import type { GsiFeature } from './DatasetSummaryBar';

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
  onMapClick: (lat: number, lng: number, label?: string) => void;
}

const MapFocusController: React.FC<{
  focusRequest: { lat: number; lng: number; zoom: number; seq: number } | null;
}> = ({ focusRequest }) => {
  const map = useMap();

  useEffect(() => {
    if (focusRequest) {
      map.flyTo([focusRequest.lat, focusRequest.lng], focusRequest.zoom, { duration: 0.7 });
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
  onMapClick,
}) => {
  const [basemap, setBasemap] = useState<'dark' | 'satellite' | 'street'>('dark');
  const [showSusceptibility, setShowSusceptibility] = useState<boolean>(true);
  const [susceptibilityOpacity, setSusceptibilityOpacity] = useState<number>(0.8);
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
      attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
      label: 'Dark',
    },
    satellite: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri &mdash; Earthstar Geographics',
      label: 'Satellite',
    },
    street: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors',
      label: 'Street',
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

  return (
    <div
      className="relative w-full h-full min-h-[520px] bg-app rounded-xl overflow-hidden"
      role="application"
      aria-label="Chamoli District Landslide Susceptibility Map"
    >
      {/* Map controls */}
      <div className="absolute top-4 right-4 z-[1000] flex flex-wrap items-center justify-end gap-2 text-xs">
        <button
          onClick={() =>
            setResetTarget((prev) => ({
              lat: CHAMOLI_CENTER[0],
              lng: CHAMOLI_CENTER[1],
              zoom: 9,
              seq: (prev?.seq ?? 0) + 1,
            }))
          }
          className="px-2.5 py-1.5 rounded-lg bg-card border border-stroke text-secondary hover:text-primary hover:bg-elevated transition-colors shadow-card"
          title="Reset view to Chamoli District"
        >
          Reset view
        </button>

        <div className="flex items-center gap-3 bg-card border border-stroke px-2.5 py-1.5 rounded-lg shadow-card">
          <label className="flex items-center gap-2 cursor-pointer text-primary">
            <input
              type="checkbox"
              checked={showSusceptibility}
              onChange={(e) => setShowSusceptibility(e.target.checked)}
              className="accent-sky-focus"
            />
            <span>RF susceptibility</span>
          </label>
          {showSusceptibility && (
            <input
              type="range"
              min={0.2}
              max={1}
              step={0.05}
              value={susceptibilityOpacity}
              onChange={(e) => setSusceptibilityOpacity(parseFloat(e.target.value))}
              aria-label="Susceptibility layer opacity"
              className="w-16 accent-sky-focus cursor-pointer"
            />
          )}
          <label className="flex items-center gap-2 cursor-pointer text-primary pl-2 border-l border-stroke">
            <input
              type="checkbox"
              checked={showGsiInventory}
              onChange={(e) => setShowGsiInventory(e.target.checked)}
              className="accent-sky-focus"
            />
            <span>GSI slides ({gsiFeatures.length})</span>
          </label>
        </div>

        <div className="flex items-center gap-1 bg-card border border-stroke p-1 rounded-lg shadow-card">
          {(['dark', 'satellite', 'street'] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => setBasemap(mode)}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                basemap === mode
                  ? 'bg-elevated text-sky-focus font-medium'
                  : 'text-secondary hover:text-primary hover:bg-elevated'
              }`}
            >
              {BASEMAP_CONFIGS[mode].label}
            </button>
          ))}
        </div>
      </div>

      <MapContainer
        center={CHAMOLI_CENTER}
        zoom={9}
        className="w-full h-full"
        style={{ height: '100%', minHeight: '520px', width: '100%' }}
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
          <TileLayer
            url="/tiles/susceptibility/{z}/{x}/{y}.png"
            bounds={CHAMOLI_RASTER_BOUNDS}
            minZoom={7}
            maxZoom={17}
            minNativeZoom={8}
            maxNativeZoom={13}
            opacity={susceptibilityOpacity}
            zIndex={400}
            attribution="LRSS · Chamoli RF Susceptibility (EPSG:32644 → 3857)"
          />
        )}

        {chamoliBoundary && (
          <GeoJSON
            data={chamoliBoundary}
            style={{
              color: '#38BDF8',
              weight: 1.5,
              opacity: 0.75,
              fillOpacity: 0,
              dashArray: '4, 4',
            }}
          />
        )}

        {showGsiInventory &&
          gsiFeatures.map((feat, idx) => {
            const [lng, lat] = feat.geometry.coordinates;
            const slideName = String(feat.properties['SLIDE NAME'] ?? '').trim();
            const road = String(feat.properties['NH/SH LOCATION'] ?? '').trim();
            const material = String(feat.properties['MATERIAL INVOLVED'] ?? '').trim();
            const label = slideName || String(feat.properties['SLIDE NO'] ?? `GSI Slide ${idx + 1}`);

            return (
              <CircleMarker
                key={`gsi-${idx}`}
                center={[lat, lng]}
                radius={3.5}
                pathOptions={{
                  color: '#0D0F12',
                  weight: 1,
                  fillColor: '#FBBF24',
                  fillOpacity: 0.88,
                }}
                eventHandlers={{
                  click: (e) => {
                    e.originalEvent.stopPropagation();
                    onMapClick(lat, lng, `GSI Slide · ${label}`);
                  },
                }}
              >
                <Tooltip direction="top" offset={[0, -4]}>
                  <div className="font-mono text-[11px] space-y-0.5">
                    <div className="font-medium text-primary">{label}</div>
                    {road && <div className="text-muted">Road: {road}</div>}
                    {material && <div className="text-muted">Material: {material}</div>}
                    <div className="text-sky-focus">Click to inspect raster score</div>
                  </div>
                </Tooltip>
              </CircleMarker>
            );
          })}

        {clickedPos && (
          <CircleMarker
            center={clickedPos}
            radius={7}
            pathOptions={{
              color: '#F3F4F6',
              weight: 2,
              fillColor: clickedTier ? TIER_COLORS[clickedTier] : '#6B7280',
              fillOpacity: 0.95,
            }}
          />
        )}
      </MapContainer>
    </div>
  );
};
