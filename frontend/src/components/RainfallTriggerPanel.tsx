import React from 'react';
import { CloudRain } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export type RainfallDuration = 24 | 48 | 72;

export interface IdCurveParams {
  alpha: number;
  alpha_critical: number;
  beta: number;
}

interface RainfallTriggerPanelProps {
  rainfallMm: number;
  durationH: RainfallDuration;
  curveParams: IdCurveParams;
  onChangeRainfall: (mm: number) => void;
  onChangeDuration: (hours: RainfallDuration) => void;
}

const DURATIONS: RainfallDuration[] = [24, 48, 72];
const PRESETS = [
  { label: 'Dry', mm: 0 },
  { label: 'Light', mm: 15 },
  { label: 'Heavy', mm: 45 },
  { label: 'Storm', mm: 100 },
  { label: 'Extreme', mm: 200 },
];

export function thresholdMmForDuration(
  hours: RainfallDuration,
  alpha: number,
  beta: number
): number {
  return alpha * Math.pow(hours, 1 - beta);
}

export function evaluateRainfallTrigger(
  rainfallMm: number,
  durationH: RainfallDuration,
  curveParams: IdCurveParams
): {
  level: 'SAFE' | 'WATCH' | 'CRITICAL';
  intensity: number;
  watchMm: number;
  criticalMm: number;
  ratio: number;
} {
  const watchMm = thresholdMmForDuration(durationH, curveParams.alpha, curveParams.beta);
  const criticalMm = Math.max(
    thresholdMmForDuration(durationH, curveParams.alpha_critical, curveParams.beta),
    watchMm * 1.6
  );
  const intensity = rainfallMm / durationH;
  const ratio = rainfallMm / Math.max(watchMm, 0.1);
  const level = rainfallMm >= criticalMm ? 'CRITICAL' : rainfallMm >= watchMm ? 'WATCH' : 'SAFE';
  return { level, intensity, watchMm, criticalMm, ratio };
}

export const RainfallTriggerPanel: React.FC<RainfallTriggerPanelProps> = ({
  rainfallMm,
  durationH,
  curveParams,
  onChangeRainfall,
  onChangeDuration,
}) => {
  const { t } = useLanguage();
  const { level, intensity, watchMm, criticalMm, ratio } = evaluateRainfallTrigger(
    rainfallMm,
    durationH,
    curveParams
  );

  const badgeStyle =
    level === 'CRITICAL'
      ? 'text-tier-veryHigh border-tier-veryHigh/45 bg-tier-veryHigh/15'
      : level === 'WATCH'
        ? 'text-tier-moderate border-tier-moderate/45 bg-tier-moderate/15'
        : 'text-tier-low border-tier-low/45 bg-tier-low/10';

  const badgeLabel =
    level === 'CRITICAL'
      ? t.highRiskBadge
      : level === 'WATCH'
        ? t.watchBadge
        : t.safeBadge;

  const presetLabel = (key: string) =>
    key === 'Dry'
      ? t.presetDry
      : key === 'Light'
        ? t.presetLight
        : key === 'Heavy'
          ? t.presetHeavy
          : key === 'Storm'
            ? t.presetStorm
            : t.presetExtreme;

  return (
    <section className="space-y-3" aria-labelledby="rainfall-trigger-heading">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="rainfall-trigger-heading"
          className="text-[11px] font-semibold uppercase tracking-wider text-secondary flex items-center gap-1.5"
        >
          <CloudRain className="w-3.5 h-3.5 text-sky-focus" strokeWidth={1.75} aria-hidden="true" />
          {t.rainfallTrigger}
        </h2>
        <span
          className={`px-2 py-0.5 rounded-[4px] border text-[10px] font-mono font-semibold ${badgeStyle}`}
        >
          {badgeLabel}
        </span>
      </div>

      {/* Timeline selector: 24h / 48h / 72h */}
      <div className="space-y-1">
        <div className="text-[11px] text-secondary">{t.timeWindow}</div>
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-md bg-app border border-stroke"
          role="group"
          aria-label="Rainfall time window"
        >
          {DURATIONS.map((h) => {
            const active = durationH === h;
            return (
              <button
                key={h}
                type="button"
                onClick={() => onChangeDuration(h)}
                aria-pressed={active}
                className={`py-1.5 rounded text-xs font-mono font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-sky-focus ${
                  active
                    ? 'bg-sky-focus/20 text-primary border border-sky-focus/60'
                    : 'text-secondary hover:text-primary border border-transparent'
                }`}
              >
                {h} {t.hours}
              </button>
            );
          })}
        </div>
      </div>

      {/* Rainfall slider: 0 to 250 mm */}
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="rainfall-mm-slider" className="text-[11px] text-secondary">
            {t.totalRainfall}
          </label>
          <span className="font-mono tabular-nums text-lg font-semibold text-primary">
            {rainfallMm} <span className="text-xs font-normal text-muted">mm</span>
          </span>
        </div>
        <input
          id="rainfall-mm-slider"
          type="range"
          min={0}
          max={250}
          step={1}
          value={rainfallMm}
          onChange={(e) => onChangeRainfall(Number(e.target.value))}
          className="w-full accent-sky-400 cursor-pointer"
        />
        <div className="flex justify-between font-mono tabular-nums text-[10px] text-muted">
          <span>0 mm</span>
          <span>125 mm</span>
          <span>250 mm</span>
        </div>
      </div>

      {/* Quick scenario buttons */}
      <div className="flex flex-wrap gap-1" role="group" aria-label="Quick rainfall presets">
        {PRESETS.map((p) => {
          const active = rainfallMm === p.mm;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => onChangeRainfall(p.mm)}
              className={`px-2 py-1 rounded text-[10.5px] font-medium border transition-colors focus:outline-none focus:ring-1 focus:ring-sky-focus ${
                active
                  ? 'bg-sky-focus/20 border-sky-focus text-primary'
                  : 'bg-app border-stroke text-secondary hover:text-primary'
              }`}
            >
              {presetLabel(p.label)}
            </button>
          );
        })}
      </div>

      {/* Simple readout card */}
      <div className="grid grid-cols-3 gap-1.5 pt-0.5 font-mono tabular-nums">
        <div className="p-2 rounded-md border border-stroke bg-app">
          <div className="text-[9.5px] uppercase text-muted font-sans">{t.rate}</div>
          <div className="text-xs font-semibold text-primary">{intensity.toFixed(2)}</div>
          <div className="text-[9.5px] text-muted">mm / hr</div>
        </div>
        <div className="p-2 rounded-md border border-tier-moderate/35 bg-app">
          <div className="text-[9.5px] uppercase text-muted font-sans">{t.watch}</div>
          <div className="text-xs font-semibold text-tier-moderate">{watchMm.toFixed(0)}</div>
          <div className="text-[9.5px] text-muted">mm limit</div>
        </div>
        <div className="p-2 rounded-md border border-tier-veryHigh/35 bg-app">
          <div className="text-[9.5px] uppercase text-muted font-sans">{t.critical}</div>
          <div className="text-xs font-semibold text-tier-veryHigh">{criticalMm.toFixed(0)}</div>
          <div className="text-[9.5px] text-muted">mm limit</div>
        </div>
      </div>

      <p className="text-[11px] text-muted leading-snug">
        {rainfallMm === 0
          ? t.dryHint
          : `${rainfallMm} mm / ${durationH}h (${ratio.toFixed(2)}×)`}
      </p>
    </section>
  );
};
