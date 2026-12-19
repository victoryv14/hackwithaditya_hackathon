import React, { useEffect, useRef } from 'react';
import { X, MapPin, Mountain, Layers, Compass, Droplets } from 'lucide-react';
import { RiskTier } from '../types/corridor';
import { TIER_COLORS } from './ChamoliMap';

export interface TopFactor {
  key: string;
  label: string;
  value: string;
  delta: number;
  direction: 'increases' | 'decreases';
}

export interface SusceptibilityQueryResult {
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

interface LocationInspectorDrawerProps {
  isOpen: boolean;
  clickedLabel: string | null;
  clickedPos: [number, number] | null;
  loading: boolean;
  error: string | null;
  result: SusceptibilityQueryResult | null;
  onClose: () => void;
}

export const LocationInspectorDrawer: React.FC<LocationInspectorDrawerProps> = ({
  isOpen,
  clickedLabel,
  clickedPos,
  loading,
  error,
  result,
  onClose,
}) => {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    closeButtonRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !clickedPos) return null;

  const tierColor = result?.tier ? TIER_COLORS[result.tier] : '#6B7280';

  return (
    <>
      <div
        className="fixed inset-0 bg-black/50 z-[1050] lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="fixed top-0 right-0 bottom-0 w-full sm:w-[400px] max-w-full bg-card border-l border-stroke z-[1100] shadow-drawer flex flex-col font-sans text-primary overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-inspector-title"
      >
        {/* Header */}
        <div className="p-4 border-b border-stroke bg-app flex items-start justify-between gap-3 flex-shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-secondary">
              <MapPin className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>
                {clickedPos[0].toFixed(5)}°N, {clickedPos[1].toFixed(5)}°E
              </span>
            </div>
            <h2 id="location-inspector-title" className="text-sm font-semibold text-primary">
              {clickedLabel || 'Selected Chamoli location'}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-elevated border border-transparent hover:border-stroke transition-colors focus:outline-none focus:ring-2 focus:ring-sky-focus"
            aria-label="Close location inspector"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {loading && (
            <div className="p-4 rounded-xl bg-app border border-stroke text-secondary">
              Querying Chamoli susceptibility &amp; terrain rasters...
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-app border border-stroke space-y-1.5">
              <div className="font-medium text-tier-high">Local query API offline</div>
              <p className="text-muted leading-relaxed">
                Start the raster query server in your terminal to inspect exact pixel values:
              </p>
              <code className="block p-2 rounded-md bg-card border border-stroke font-mono text-[11px] text-secondary break-all">
                python scripts/api/susceptibility_api.py
              </code>
            </div>
          )}

          {!loading && result && result.status !== 'valid' && (
            <div className="p-4 rounded-xl bg-app border border-stroke space-y-2">
              <div className="font-medium text-primary">
                {result.status === 'outside_bounds' ? 'Outside mapped district bounds' : 'NoData / unmapped area'}
              </div>
              <p className="text-muted leading-relaxed">{result.disclaimer}</p>
              <div className="pt-2 border-t border-stroke font-mono tabular-nums text-[11px] text-muted">
                UTM 44N: {result.x_32644.toFixed(1)} E, {result.y_32644.toFixed(1)} N
              </div>
            </div>
          )}

          {!loading && result && result.status === 'valid' && result.score !== null && result.tier && (
            <>
              {/* Susceptibility Score Card */}
              <div className="p-4 rounded-xl bg-app border border-stroke space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-secondary">Static RF susceptibility</span>
                  <span
                    className="flex items-center gap-1.5 font-medium"
                    style={{ color: tierColor }}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tierColor }} />
                    {result.tier_label}
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="font-mono tabular-nums text-2xl font-semibold text-primary">
                    {result.score.toFixed(4)}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-muted">
                    UTM 44N: {result.x_32644.toFixed(0)}, {result.y_32644.toFixed(0)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-elevated overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, Math.max(2, result.score * 100))}%`,
                      backgroundColor: tierColor,
                    }}
                  />
                </div>
              </div>

              {/* Top 3 Contributing Factors */}
              {result.top_factors && result.top_factors.length > 0 && (
                <div className="p-4 rounded-xl bg-app border border-stroke space-y-2.5">
                  <div className="font-medium text-primary">Top 3 contributing factors</div>
                  <p className="text-[11px] text-muted leading-snug">
                    Leave-one-out Random Forest sensitivity relative to Chamoli background median/mode.
                  </p>
                  <div className="space-y-2 pt-1">
                    {result.top_factors.map((f, idx) => (
                      <div
                        key={f.key}
                        className="flex items-center justify-between gap-2 py-1.5 border-t border-stroke first:border-t-0"
                      >
                        <div className="min-w-0">
                          <div className="text-primary font-medium truncate">
                            {idx + 1}. {f.label}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-muted">
                            {f.value}
                          </div>
                        </div>
                        <span
                          className={`font-mono tabular-nums font-medium ${
                            f.delta >= 0 ? 'text-tier-high' : 'text-tier-veryLow'
                          }`}
                        >
                          {f.delta >= 0 ? '+' : ''}
                          {f.delta.toFixed(3)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* All 6 Aligned Terrain Predictors */}
              <div className="p-4 rounded-xl bg-app border border-stroke space-y-2.5">
                <div className="font-medium text-primary">Aligned terrain predictors (29.02 m grid)</div>
                <div className="grid grid-cols-2 gap-2 pt-1 font-mono tabular-nums text-[11px]">
                  <div className="p-2 rounded-lg bg-card border border-stroke">
                    <div className="text-muted font-sans flex items-center gap-1">
                      <Mountain className="w-3 h-3" strokeWidth={1.5} /> Elevation
                    </div>
                    <div className="text-primary font-medium mt-0.5">
                      {result.predictors.elevation_m != null ? `${result.predictors.elevation_m} m` : '—'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-card border border-stroke">
                    <div className="text-muted font-sans flex items-center gap-1">
                      <Compass className="w-3 h-3" strokeWidth={1.5} /> Slope / Aspect
                    </div>
                    <div className="text-primary font-medium mt-0.5">
                      {result.predictors.slope_deg != null ? `${result.predictors.slope_deg}°` : '—'} /{' '}
                      {result.predictors.aspect_deg != null ? `${result.predictors.aspect_deg}°` : '—'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-card border border-stroke">
                    <div className="text-muted font-sans flex items-center gap-1">
                      <Droplets className="w-3 h-3" strokeWidth={1.5} /> Drainage dist.
                    </div>
                    <div className="text-primary font-medium mt-0.5">
                      {result.predictors.drainage_dist_m != null ? `${result.predictors.drainage_dist_m} m` : '—'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-card border border-stroke">
                    <div className="text-muted font-sans flex items-center gap-1">
                      <Layers className="w-3 h-3" strokeWidth={1.5} /> Lithology / LC
                    </div>
                    <div className="text-primary font-medium mt-0.5">
                      ID {result.predictors.lithology_id ?? '—'} · LC {result.predictors.landcover_code ?? '—'}
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-muted leading-relaxed">
                {result.disclaimer} Background samples are not verified landslide-free locations; 89 lithology polygons remain unmapped.
              </p>
            </>
          )}
        </div>
      </aside>
    </>
  );
};
