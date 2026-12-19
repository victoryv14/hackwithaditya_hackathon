import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Polyline, Tooltip, GeoJSON, CircleMarker, Popup, useMap, useMapEvents } from 'react-leaflet';
import type { GeoJsonObject } from 'geojson';
import { RoadSegment, RiskTier } from '../types/corridor';

interface TopFactor {
  key: string;
  label: string;
  value: string;
  delta: number;
  direction: 'increases' | 'decreases';
}

interface SusceptibilityQueryResult {
  lat: number;
  lng: number;
  x_32644: number;
  y_32644: number;
  status: 'valid' | 'nodata' | 'outside_bounds';
  score: number | null;
  tier: RiskTier | null;
  tier_label: string | null;
  predictors: {
    elevation_m?: number | null;
    slope_deg?: number | null;
    aspect_deg?: number | null;
    lithology_id?: number | null;
    landcover_code?: number | null;
    drainage_dist_m?: number | null;
  };
  top_factors?: TopFactor[];
  disclaimer: string;
}

interface GsiFeature {
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
  properties: Record<string, string | number | null>;
}

interface GsiGeoJson {
  type: 'FeatureCollection';
  count?: number;
  features: GsiFeature[];
}

const API_BASE_URL = 'http://127.0.0.1:8000';

interface CorridorMapProps {
  segments: RoadSegment[];
  selectedSegment: RoadSegment | null;
  onSelectSegment: (segment: RoadSegment | null) => void;
  activeTierFilter: RiskTier | 'ALL';
}

// Color palette mapping to ensure color-blind safety
export const TIER_COLORS: Record<RiskTier, string> = {
  VERY_LOW: '#38BDF8', // Sky Blue
  LOW: '#2DD4BF',      // Teal
  MODERATE: '#FBBF24', // Amber/Gold
  HIGH: '#FB923C',     // Warm Orange
  VERY_HIGH: '#F43F5E', // Rose/Crimson
};

// Bounds of Chamoli susceptibility raster in EPSG:4326 [south, west], [north, east]
const CHAMOLI_RASTER_BOUNDS: [[number, number], [number, number]] = [
  [29.91351021177557, 79.04641638006066],
  [31.08785660399595, 80.11252048131543],
];
const CHAMOLI_CENTER: [number, number] = [30.50, 79.58];
const NH7_CENTER: [number, number] = [30.165, 78.580];

// Component to handle auto-focusing on selected segment or preset region
const MapFocusController: React.FC<{
  selectedSegment: RoadSegment | null;
  focusTarget: { center: [number, number]; zoom: number; seq: number } | null;
}> = ({ selectedSegment, focusTarget }) => {
  const map = useMap();

  useEffect(() => {
    if (selectedSegment && selectedSegment.geometry.coordinates.length > 0) {
      const midCoord = selectedSegment.geometry.coordinates[Math.floor(selectedSegment.geometry.coordinates.length / 2)];
      // GeoJSON is [lng, lat], Leaflet is [lat, lng]
      map.flyTo([midCoord[1], midCoord[0]], 13, { duration: 0.8 });
    }
  }, [selectedSegment, map]);

  useEffect(() => {
    if (focusTarget) {
      map.flyTo(focusTarget.center, focusTarget.zoom, { duration: 0.8 });
    }
  }, [focusTarget, map]);

  return null;
};

const MapClickHandler: React.FC<{ onMapClick: (lat: number, lng: number) => void }> = ({ onMapClick }) => {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

export const CorridorMap: React.FC<CorridorMapProps> = ({
  segments,
  selectedSegment,
  onSelectSegment,
  activeTierFilter,
}) => {
  // Default to Chamoli District so the susceptibility raster is immediately visible
  const defaultCenter: [number, number] = CHAMOLI_CENTER;
  const defaultZoom = 9;

  // Free basemap layers requiring zero API keys
  const [basemap, setBasemap] = useState<'dark' | 'satellite' | 'street'>('dark');
  const [showSusceptibility, setShowSusceptibility] = useState<boolean>(true);
  const [susceptibilityOpacity, setSusceptibilityOpacity] = useState<number>(0.8);
  const [showGsiInventory, setShowGsiInventory] = useState<boolean>(false);
  const [gsiInventory, setGsiInventory] = useState<GsiGeoJson | null>(null);
  const [chamoliBoundary, setChamoliBoundary] = useState<GeoJsonObject | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ center: [number, number]; zoom: number; seq: number } | null>(null);
  const [clickedPos, setClickedPos] = useState<[number, number] | null>(null);
  const [queryLoading, setQueryLoading] = useState<boolean>(false);
  const [queryResult, setQueryResult] = useState<SusceptibilityQueryResult | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);

  useEffect(() => {
    if (!showGsiInventory || gsiInventory) return;
    let active = true;
    fetch('/data/gsi_inventory_chamoli.geojson')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: GsiGeoJson | null) => {
        if (active && data) {
          setGsiInventory(data);
        }
      })
      .catch(() => {
        // Optional historical inventory layer
      });
    return () => {
      active = false;
    };
  }, [showGsiInventory, gsiInventory]);

  const handleMapClick = async (lat: number, lng: number) => {
    setClickedPos([lat, lng]);
    setQueryLoading(true);
    setQueryError(null);
    setQueryResult(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/susceptibility?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`);
      if (!res.ok) {
        throw new Error(`API returned ${res.status}`);
      }
      const data: SusceptibilityQueryResult = await res.json();
      setQueryResult(data);
    } catch {
      setQueryError('Local query API offline. Start scripts/api/susceptibility_api.py');
    } finally {
      setQueryLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/data/chamoli_boundary.geojson')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setChamoliBoundary(data as GeoJsonObject);
        }
      })
      .catch(() => {
        // Boundary overlay is optional if file is unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const BASEMAP_CONFIGS = {
    dark: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
      label: 'Dark'
    },
    satellite: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri &mdash; Earthstar Geographics',
      label: 'Satellite'
    },
    street: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors',
      label: 'Street'
    }
  };

  // Filter segments based on legend selection
  const filteredSegments = activeTierFilter === 'ALL'
    ? segments
    : segments.filter(s => s.tier === activeTierFilter);

  return (
    <div 
      className="relative w-full h-full min-h-[520px] bg-app rounded-xl overflow-hidden"
      role="application"
      aria-label="Chamoli Susceptibility and NH-7 Corridor Risk Map Viewport"
    >
      {/* Map controls: Region focus, Susceptibility layer, Basemap selector */}
      <div className="absolute top-4 right-4 z-[1000] flex flex-wrap items-center justify-end gap-2 text-xs">
        <div className="flex items-center gap-1 bg-card border border-stroke p-1 rounded-lg shadow-card">
          <button
            onClick={() => setFocusTarget((prev) => ({ center: CHAMOLI_CENTER, zoom: 9, seq: (prev?.seq ?? 0) + 1 }))}
            className="px-2.5 py-1 rounded-md text-secondary hover:text-primary hover:bg-elevated transition-colors"
            title="Center map on Chamoli District"
          >
            Chamoli
          </button>
          <button
            onClick={() => setFocusTarget((prev) => ({ center: NH7_CENTER, zoom: 11, seq: (prev?.seq ?? 0) + 1 }))}
            className="px-2.5 py-1 rounded-md text-secondary hover:text-primary hover:bg-elevated transition-colors"
            title="Center map on NH-7 Corridor"
          >
            NH-7
          </button>
        </div>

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
            <span>GSI inventory</span>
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
        center={defaultCenter}
        zoom={defaultZoom}
        className="w-full h-full"
        style={{ height: '100%', minHeight: '520px', width: '100%' }}
        zoomControl={true}
        attributionControl={true}
      >
        <MapFocusController selectedSegment={selectedSegment} focusTarget={focusTarget} />
        <MapClickHandler onMapClick={handleMapClick} />

        {/* Dynamic Free Basemap TileLayer */}
        <TileLayer
          key={basemap}
          attribution={BASEMAP_CONFIGS[basemap].attribution}
          url={BASEMAP_CONFIGS[basemap].url}
          maxZoom={17}
        />

        {/* Chamoli Landslide Susceptibility XYZ Raster Layer (NoData is transparent) */}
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
            attribution="LRSS · Static Terrain RF Susceptibility (EPSG:32644 → 3857)"
          />
        )}

        {/* Chamoli District Boundary Outline */}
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

        {/* Historical GSI Landslide Inventory Layer */}
        {showGsiInventory &&
          gsiInventory?.features.map((feat, idx) => {
            const [lng, lat] = feat.geometry.coordinates;
            const entries = Object.entries(feat.properties)
              .filter(([k, v]) => v !== null && k !== 'lat' && k !== 'lng')
              .slice(0, 4);
            return (
              <CircleMarker
                key={`gsi-${idx}`}
                center={[lat, lng]}
                radius={3.5}
                pathOptions={{
                  color: '#0D0F12',
                  weight: 1,
                  fillColor: '#FBBF24',
                  fillOpacity: 0.9,
                }}
              >
                <Tooltip direction="top" offset={[0, -4]}>
                  <div className="font-mono text-[11px] space-y-0.5">
                    <div className="font-medium text-primary">
                      GSI historical slide ({lat.toFixed(4)}°N, {lng.toFixed(4)}°E)
                    </div>
                    {entries.map(([k, v]) => (
                      <div key={k} className="text-muted">
                        {k}: <span className="text-secondary">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </Tooltip>
              </CircleMarker>
            );
          })}

        {/* Clicked Location Marker & Susceptibility Readout Popup */}
        {clickedPos && (
          <CircleMarker
            center={clickedPos}
            radius={6}
            pathOptions={{
              color: '#F3F4F6',
              weight: 2,
              fillColor: queryResult?.tier ? TIER_COLORS[queryResult.tier] : '#6B7280',
              fillOpacity: 0.9,
            }}
          >
            <Popup closeButton={true} autoPan={true} minWidth={230}>
              <div className="font-sans text-xs text-primary space-y-2">
                <div className="font-mono tabular-nums text-[11px] text-secondary border-b border-stroke pb-1.5">
                  {clickedPos[0].toFixed(5)}°N, {clickedPos[1].toFixed(5)}°E
                </div>

                {queryLoading && (
                  <div className="text-secondary py-1">Querying raster...</div>
                )}

                {queryError && (
                  <div className="space-y-1">
                    <div className="text-tier-high font-medium">API unavailable</div>
                    <div className="text-[11px] text-muted font-mono break-all">{queryError}</div>
                  </div>
                )}

                {!queryLoading && queryResult && queryResult.status !== 'valid' && (
                  <div className="space-y-1">
                    <div className="font-medium text-secondary">
                      {queryResult.status === 'outside_bounds' ? 'Outside mapped bounds' : 'NoData / unmapped area'}
                    </div>
                    <div className="text-[11px] text-muted leading-snug">
                      {queryResult.disclaimer}
                    </div>
                  </div>
                )}

                {!queryLoading && queryResult && queryResult.status === 'valid' && queryResult.score !== null && queryResult.tier && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted">Susceptibility</span>
                      <span className="font-mono tabular-nums font-semibold text-sm text-primary">
                        {queryResult.score.toFixed(4)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted">Class</span>
                      <span
                        className="flex items-center gap-1.5 font-medium"
                        style={{ color: TIER_COLORS[queryResult.tier] }}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: TIER_COLORS[queryResult.tier] }}
                        />
                        {queryResult.tier_label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2 border-t border-stroke font-mono tabular-nums text-[11px]">
                      <span className="text-muted font-sans">Elevation</span>
                      <span className="text-right text-primary">
                        {queryResult.predictors.elevation_m != null ? `${queryResult.predictors.elevation_m} m` : '—'}
                      </span>
                      <span className="text-muted font-sans">Slope</span>
                      <span className="text-right text-primary">
                        {queryResult.predictors.slope_deg != null ? `${queryResult.predictors.slope_deg}°` : '—'}
                      </span>
                      <span className="text-muted font-sans">Drainage dist.</span>
                      <span className="text-right text-primary">
                        {queryResult.predictors.drainage_dist_m != null ? `${queryResult.predictors.drainage_dist_m} m` : '—'}
                      </span>
                      <span className="text-muted font-sans">Lithology ID</span>
                      <span className="text-right text-primary">
                        {queryResult.predictors.lithology_id ?? '—'}
                      </span>
                      <span className="text-muted font-sans">Land cover</span>
                      <span className="text-right text-primary">
                        {queryResult.predictors.landcover_code ?? '—'}
                      </span>
                    </div>

                    {queryResult.top_factors && queryResult.top_factors.length > 0 && (
                      <div className="pt-2 border-t border-stroke space-y-1">
                        <div className="text-[11px] font-medium text-secondary">
                          Top 3 contributing factors
                        </div>
                        {queryResult.top_factors.map((f) => (
                          <div
                            key={f.key}
                            className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
                          >
                            <span className="text-muted font-sans truncate">
                              {f.label} ({f.value})
                            </span>
                            <span className={f.delta >= 0 ? 'text-tier-high' : 'text-tier-veryLow'}>
                              {f.delta >= 0 ? '+' : ''}
                              {f.delta.toFixed(3)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="text-[10px] text-muted leading-snug pt-1 border-t border-stroke">
                      Static terrain RF score (not calibrated probability).
                    </div>
                  </div>
                )}
              </div>
            </Popup>
          </CircleMarker>
        )}

        {/* Render each segment polyline */}
        {filteredSegments.map((segment) => {
          const isSelected = selectedSegment?.id === segment.id;
          const color = TIER_COLORS[segment.tier];
          
          // Invert GeoJSON [lng, lat] to Leaflet [lat, lng]
          const positions: [number, number][] = segment.geometry.coordinates.map(coord => [coord[1], coord[0]]);

          return (
            <Polyline
              key={segment.id}
              positions={positions}
              pathOptions={{
                color: color,
                weight: isSelected ? 8 : (segment.tier === 'VERY_HIGH' ? 6 : 5),
                opacity: isSelected ? 1.0 : (selectedSegment ? 0.4 : 0.85),
                dashArray: isSelected ? undefined : (segment.tier === 'VERY_HIGH' ? '1, 8' : undefined),
                lineCap: 'round',
                lineJoin: 'round',
              }}
              eventHandlers={{
                click: () => onSelectSegment(segment),
                mouseover: (e) => {
                  const layer = e.target;
                  if (!isSelected) {
                    layer.setStyle({ weight: 7, opacity: 1.0 });
                  }
                },
                mouseout: (e) => {
                  const layer = e.target;
                  if (!isSelected) {
                    layer.setStyle({ 
                      weight: segment.tier === 'VERY_HIGH' ? 6 : 5, 
                      opacity: selectedSegment ? 0.4 : 0.85 
                    });
                  }
                }
              }}
            >
              <Tooltip 
                direction="top" 
                offset={[0, -5]} 
                opacity={0.95} 
                sticky
              >
                <div className="font-mono text-xs">
                  <div className="font-bold text-primary flex items-center justify-between gap-2">
                    <span>Km {segment.chainage_start.toFixed(1)} - {segment.chainage_end.toFixed(1)}</span>
                    <span 
                      className="px-1.5 py-0.2 rounded text-[10px] font-bold"
                      style={{ backgroundColor: color + '33', color: color }}
                    >
                      {segment.tier.replace('_', ' ')}: {segment.score}/100
                    </span>
                  </div>
                  <div className="text-[11px] text-muted mt-0.5 truncate max-w-[200px]">
                    {segment.name}
                  </div>
                  <div className="text-[10px] text-sky-400 mt-1 flex items-center gap-1">
                    <span>Click to inspect &rarr;</span>
                  </div>
                </div>
              </Tooltip>
            </Polyline>
          );
        })}
      </MapContainer>
    </div>
  );
};
