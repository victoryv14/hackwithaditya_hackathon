import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, MapPin, Terminal, Volume2, X } from 'lucide-react';
import { RiskTier } from '../types/corridor';
import { TIER_COLORS } from './ChamoliMap';
import { speakText, useLanguage } from '../i18n/LanguageContext';

export interface TopFactor {
  key: string;
  label: string;
  value: string;
  delta: number;
  direction: 'increases' | 'decreases';
}

export interface RainfallTriggerInfo {
  date: string | null;
  duration_h: number;
  rain_mm: number;
  intensity_mm_h: number;
  threshold_mm: number;
  rain_1d_mm: number;
  rain_3d_mm: number;
  rain_7d_mm: number;
  max_ratio: number;
  trigger_level: 'NONE' | 'WATCH' | 'CRITICAL';
  boost: number;
  dynamic_score: number;
  dynamic_tier: RiskTier;
  dynamic_tier_label: string;
  tier_escalated: boolean;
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
  dynamic_score?: number | null;
  dynamic_tier?: RiskTier | null;
  dynamic_tier_label?: string | null;
  rainfall_trigger?: RainfallTriggerInfo;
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
  showModelDetails?: boolean;
  onClose: () => void;
}

const SCALE_SEGMENTS = [
  { color: '#38BDF8', label: 'Very Low' },
  { color: '#2DD4BF', label: 'Low' },
  { color: '#FBBF24', label: 'Moderate' },
  { color: '#FB923C', label: 'High' },
  { color: '#F43F5E', label: 'Very High' },
];

const API_CMD = 'npm run api';

export const LocationInspectorDrawer: React.FC<LocationInspectorDrawerProps> = ({
  isOpen,
  clickedLabel,
  clickedPos,
  loading,
  error,
  result,
  showModelDetails = false,
  onClose,
}) => {
  const { t, bcp47 } = useLanguage();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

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

  const tierColor = result?.tier ? TIER_COLORS[result.tier] : '#6E7787';
  const coordsText = `${clickedPos[0].toFixed(5)}, ${clickedPos[1].toFixed(5)}`;

  const handleCopy = async (text: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const maxDelta = result?.top_factors?.length
    ? Math.max(...result.top_factors.map((f) => Math.abs(f.delta)), 0.05)
    : 0.05;

  return (
    <>
      <div
        className="fixed inset-0 bg-black/55 z-[1050] lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="fixed top-[52px] right-0 bottom-0 w-full sm:w-[376px] max-w-full bg-card border-l border-stroke-strong z-[1100] shadow-drawer flex flex-col font-sans text-primary overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-inspector-title"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-stroke bg-app flex items-start justify-between gap-3 flex-shrink-0">
          <div className="min-w-0 space-y-1">
            <h2
              id="location-inspector-title"
              className="text-sm font-semibold text-primary truncate"
            >
              {clickedLabel || t.selectedPixel}
            </h2>
            <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-secondary">
              <MapPin className="w-3 h-3 text-muted flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {clickedPos[0].toFixed(5)}°N, {clickedPos[1].toFixed(5)}°E
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(coordsText, setCopiedCoords)}
                className="p-0.5 rounded text-muted hover:text-primary focus:outline-none focus:ring-1 focus:ring-sky-focus"
                title="Copy coordinates"
                aria-label="Copy coordinates"
              >
                {copiedCoords ? (
                  <Check className="w-3 h-3 text-tier-low" strokeWidth={2} />
                ) : (
                  <Copy className="w-3 h-3" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            {result?.status === 'valid' && result.score !== null && (
              <button
                type="button"
                onClick={() => {
                  const dyn = result.rainfall_trigger;
                  const msg = dyn
                    ? `${clickedLabel || t.selectedPixel}. ${t.rfSusceptibility} ${result.score?.toFixed(2)}, ${result.tier_label}. ${t.rainfallTriggeredRisk} ${dyn.dynamic_score.toFixed(2)}, ${dyn.dynamic_tier_label}.`
                    : `${clickedLabel || t.selectedPixel}. ${t.rfSusceptibility} ${result.score?.toFixed(2)}, ${result.tier_label}.`;
                  speakText(msg, bcp47);
                }}
                className="p-1.5 rounded-md text-muted hover:text-sky-focus hover:bg-elevated border border-transparent hover:border-stroke transition-colors focus:outline-none focus:ring-2 focus:ring-sky-focus"
                aria-label={t.readAloud}
                title={t.readAloud}
              >
                <Volume2 className="w-4 h-4" strokeWidth={1.75} />
              </button>
            )}
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-muted hover:text-primary hover:bg-elevated border border-transparent hover:border-stroke transition-colors focus:outline-none focus:ring-2 focus:ring-sky-focus"
              aria-label={t.closeInspector}
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-stroke text-xs">
          {loading && (
            <div className="p-4 space-y-4" aria-busy="true" aria-label="Querying raster values">
              <div className="space-y-2">
                <div className="h-3 w-28 bg-elevated rounded animate-pulse" />
                <div className="h-8 w-36 bg-elevated rounded animate-pulse" />
                <div className="h-2 w-full bg-elevated rounded animate-pulse" />
              </div>
              <div className="space-y-2 pt-2">
                <div className="h-3 w-40 bg-elevated rounded animate-pulse" />
                <div className="h-10 w-full bg-elevated rounded animate-pulse" />
                <div className="h-10 w-full bg-elevated rounded animate-pulse" />
                <div className="h-10 w-full bg-elevated rounded animate-pulse" />
              </div>
            </div>
          )}

          {error && (
            <div className="p-4 space-y-3">
              <div className="flex items-center gap-2 text-tier-high font-medium">
                <Terminal className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Local query API is offline</span>
              </div>
              <p className="text-secondary leading-relaxed">
                Start the Python raster server to inspect pixel scores and top-3 contributing factors:
              </p>
              <div className="flex items-center gap-2 p-2.5 rounded-md bg-app border border-stroke">
                <code className="flex-1 font-mono text-[11px] text-primary break-all">
                  {API_CMD}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopy(API_CMD, setCopiedCmd)}
                  className="p-1 rounded text-muted hover:text-primary hover:bg-elevated focus:outline-none focus:ring-1 focus:ring-sky-focus flex-shrink-0"
                  aria-label="Copy start command"
                  title="Copy command"
                >
                  {copiedCmd ? (
                    <Check className="w-3.5 h-3.5 text-tier-low" strokeWidth={2} />
                  ) : (
                    <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>
          )}

          {!loading && result && result.status !== 'valid' && (
            <div className="p-4 space-y-2.5">
              <div className="font-semibold text-primary text-sm">
                {result.status === 'outside_bounds'
                  ? 'Outside Chamoli raster bounds'
                  : 'NoData / unmapped pixel'}
              </div>
              <p className="text-secondary leading-relaxed">{result.disclaimer}</p>
              <div className="pt-2 font-mono tabular-nums text-[11px] text-muted">
                UTM 44N: {result.x_32644.toFixed(0)} E, {result.y_32644.toFixed(0)} N
              </div>
            </div>
          )}

          {!loading && result && result.status === 'valid' && result.score !== null && result.tier && (
            <>
              {/* Score readout + 5-tier scale */}
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                    {t.rfSusceptibility}
                  </span>
                  <span
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border font-medium text-[11px]"
                    style={{
                      color: tierColor,
                      borderColor: `${tierColor}4D`,
                      backgroundColor: `${tierColor}14`,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: tierColor }}
                      aria-hidden="true"
                    />
                    {result.tier_label}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-mono tabular-nums text-3xl font-semibold tracking-tight text-primary">
                    {result.score.toFixed(4)}
                  </div>
                  {showModelDetails && (
                    <div className="font-mono tabular-nums text-[11px] text-muted text-right">
                      <div>E {result.x_32644.toFixed(0)}</div>
                      <div>N {result.y_32644.toFixed(0)}</div>
                    </div>
                  )}
                </div>

                {/* Segmented 5-tier scale with position marker */}
                <div className="space-y-1">
                  <div className="relative h-2 flex gap-0.5 rounded-full overflow-hidden">
                    {SCALE_SEGMENTS.map((seg) => (
                      <div
                        key={seg.label}
                        className="flex-1 h-full opacity-80"
                        style={{ backgroundColor: seg.color }}
                      />
                    ))}
                    <div
                      className="absolute top-0 bottom-0 w-1 bg-white shadow-[0_0_6px_rgba(0,0,0,0.9)] rounded-full -translate-x-1/2"
                      style={{ left: `${Math.min(99, Math.max(1, result.score * 100))}%` }}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="flex justify-between font-mono tabular-nums text-[10px] text-muted">
                    <span>0.0</span>
                    <span>0.2</span>
                    <span>0.4</span>
                    <span>0.6</span>
                    <span>0.8</span>
                    <span>1.0</span>
                  </div>
                </div>
              </div>

                            {/* Dynamic rainfall-triggered risk escalation */}
              {result.rainfall_trigger && (
                <div className="p-4 space-y-2.5 bg-app/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      {t.rainfallTriggeredRisk}
                    </span>
                    <span
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border font-medium text-[11px]"
                      style={{
                        color: TIER_COLORS[result.rainfall_trigger.dynamic_tier],
                        borderColor: `${TIER_COLORS[result.rainfall_trigger.dynamic_tier]}4D`,
                        backgroundColor: `${TIER_COLORS[result.rainfall_trigger.dynamic_tier]}14`,
                      }}
                    >
                      {result.rainfall_trigger.dynamic_tier_label}
                      {result.rainfall_trigger.tier_escalated ? ' ↑' : ''}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-mono tabular-nums text-2xl font-semibold text-primary">
                      {result.rainfall_trigger.dynamic_score.toFixed(4)}
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-muted text-right">
                      <div>
                        {result.rainfall_trigger.rain_mm.toFixed(0)} mm / {result.rainfall_trigger.duration_h}h · {result.rainfall_trigger.trigger_level}
                      </div>
                      <div>
                        +{result.rainfall_trigger.boost.toFixed(3)} boost ({result.rainfall_trigger.max_ratio.toFixed(2)}× limit)
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums text-[10px] text-secondary">
                    <div className="px-2 py-1 rounded bg-card border border-stroke">
                      Input: {result.rainfall_trigger.rain_mm.toFixed(0)} mm
                    </div>
                    <div className="px-2 py-1 rounded bg-card border border-stroke">
                      Rate: {result.rainfall_trigger.intensity_mm_h.toFixed(2)} mm/h
                    </div>
                    <div className="px-2 py-1 rounded bg-card border border-stroke">
                      Limit: {result.rainfall_trigger.threshold_mm.toFixed(0)} mm
                    </div>
                  </div>
                </div>
              )}

              {/* Top 3 contributing factors */}
              {showModelDetails && result.top_factors && result.top_factors.length > 0 && (
                <div className="p-4 space-y-3">
                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      Top 3 contributing factors
                    </h3>
                    <p className="text-[11px] text-muted mt-0.5">
                      Leave-one-out delta vs. Chamoli median/mode.
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    {result.top_factors.map((f, idx) => {
                      const isUp = f.delta >= 0;
                      const pct = Math.min(100, (Math.abs(f.delta) / maxDelta) * 100);
                      return (
                        <div key={f.key} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="min-w-0 flex items-baseline gap-1.5">
                              <span className="font-mono text-[10px] text-muted">{idx + 1}.</span>
                              <span className="text-primary font-medium truncate">{f.label}</span>
                              <span className="font-mono tabular-nums text-[10px] text-muted truncate">
                                ({f.value})
                              </span>
                            </div>
                            <span
                              className={`font-mono tabular-nums text-[11px] font-medium flex-shrink-0 ${
                                isUp ? 'text-tier-high' : 'text-tier-veryLow'
                              }`}
                            >
                              {isUp ? '+' : ''}
                              {f.delta.toFixed(3)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-app overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isUp ? 'bg-tier-high' : 'bg-tier-veryLow'
                              }`}
                              style={{ width: `${Math.max(4, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* All 6 aligned terrain predictors */}
              {showModelDetails && (
                <div className="p-4 space-y-2.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  Aligned predictors (29.02 m)
                </h3>
                <dl className="divide-y divide-stroke border-t border-b border-stroke">
                  <div className="flex items-center justify-between py-1.5">
                    <dt className="text-secondary">Elevation</dt>
                    <dd className="font-mono tabular-nums text-primary font-medium">
                      {result.predictors.elevation_m != null ? `${result.predictors.elevation_m} m` : '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <dt className="text-secondary">Slope angle</dt>
                    <dd className="font-mono tabular-nums text-primary font-medium">
                      {result.predictors.slope_deg != null ? `${result.predictors.slope_deg}°` : '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <dt className="text-secondary">Slope aspect</dt>
                    <dd className="font-mono tabular-nums text-primary font-medium">
                      {result.predictors.aspect_deg != null ? `${result.predictors.aspect_deg}°` : '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <dt className="text-secondary">Distance to drainage</dt>
                    <dd className="font-mono tabular-nums text-primary font-medium">
                      {result.predictors.drainage_dist_m != null ? `${result.predictors.drainage_dist_m} m` : '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <dt className="text-secondary">Lithology ID</dt>
                    <dd className="font-mono tabular-nums text-primary font-medium">
                      {result.predictors.lithology_id ?? '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <dt className="text-secondary">Land cover code</dt>
                    <dd className="font-mono tabular-nums text-primary font-medium">
                      {result.predictors.landcover_code ?? '—'}
                    </dd>
                  </div>
                </dl>
                </div>
              )}

              <div className="p-4 text-[11px] text-muted leading-relaxed">
                {result.disclaimer} Background samples (673) are not verified landslide-free points; 89 lithology polygons remain unmapped.
              </div>
            </>
          )}
        </div>
      </aside>
    </>
  );
};
