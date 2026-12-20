import React, { useEffect, useState } from 'react';
import {
  IdCurveParams,
  RainfallDuration,
  evaluateRainfallTrigger,
  thresholdMmForDuration,
} from './RainfallTriggerPanel';
import { useLanguage } from '../i18n/LanguageContext';

interface IdEventPoint {
  date: string;
  slide_count: number;
  duration_h: number;
  cumulative_mm: number;
  intensity_mm_h: number;
  source: string;
}

export interface IdThresholdPayload {
  formula: string;
  critical_formula?: string;
  alpha: number;
  alpha_critical?: number;
  beta: number;
  recall_at_threshold: number;
  dated_gsi_records: number;
  wet_event_dates: number;
  events: IdEventPoint[];
}

interface IdThresholdPanelProps {
  rainfallMm: number;
  durationH: RainfallDuration;
  curveParams: IdCurveParams;
  showTechnicalNote?: boolean;
  onLoaded?: (payload: IdThresholdPayload) => void;
}

// Clean linear plot in plain units: Duration (24h, 48h, 72h) vs Total Rainfall (0-250 mm)
const W = 312;
const H = 200;
const PAD = { top: 20, right: 16, bottom: 32, left: 42 };
const Y_MAX = 250;
const X_TICKS: RainfallDuration[] = [24, 48, 72];

function xPos(hours: number): number {
  const t = (hours - 24) / (72 - 24);
  return PAD.left + Math.min(1, Math.max(0, t)) * (W - PAD.left - PAD.right);
}

function yPos(mm: number): number {
  const t = Math.min(Y_MAX, Math.max(0, mm)) / Y_MAX;
  return H - PAD.bottom - t * (H - PAD.top - PAD.bottom);
}

export const IdThresholdPanel: React.FC<IdThresholdPanelProps> = ({
  rainfallMm,
  durationH,
  curveParams,
  showTechnicalNote = false,
  onLoaded,
}) => {
  const { t } = useLanguage();
  const [data, setData] = useState<IdThresholdPayload | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/data/id_threshold_curve.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: IdThresholdPayload | null) => {
        if (active && json) {
          setData(json);
          onLoaded?.(json);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [onLoaded]);

  const watchPts = X_TICKS.map((h) => ({
    h,
    mm: thresholdMmForDuration(h, curveParams.alpha, curveParams.beta),
  }));
  const critPts = X_TICKS.map((h) => {
    const w = thresholdMmForDuration(h, curveParams.alpha, curveParams.beta);
    const c = thresholdMmForDuration(h, curveParams.alpha_critical, curveParams.beta);
    return { h, mm: Math.max(c, w * 1.6) };
  });

  const safePoly = [
    `${xPos(24)},${yPos(0)}`,
    ...watchPts.map((p) => `${xPos(p.h)},${yPos(p.mm)}`),
    `${xPos(72)},${yPos(0)}`,
  ].join(' ');

  const watchPoly = [
    ...watchPts.map((p) => `${xPos(p.h)},${yPos(p.mm)}`),
    ...critPts
      .slice()
      .reverse()
      .map((p) => `${xPos(p.h)},${yPos(p.mm)}`),
  ].join(' ');

  const critPoly = [
    ...critPts.map((p) => `${xPos(p.h)},${yPos(p.mm)}`),
    `${xPos(72)},${yPos(Y_MAX)}`,
    `${xPos(24)},${yPos(Y_MAX)}`,
  ].join(' ');

  const watchLine = watchPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xPos(p.h)},${yPos(p.mm)}`).join(' ');
  const critLine = critPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xPos(p.h)},${yPos(p.mm)}`).join(' ');

  // Only plot historical events that match 24h / 48h / 72h and fit cleanly on 0-250 mm
  const cleanEvents = (data?.events ?? []).filter(
    (ev) => (ev.duration_h === 24 || ev.duration_h === 48 || ev.duration_h === 72) && ev.cumulative_mm <= Y_MAX
  );

  const status = evaluateRainfallTrigger(rainfallMm, durationH, curveParams);
  const markerX = xPos(durationH);
  const markerY = yPos(rainfallMm);
  const markerColor =
    status.level === 'CRITICAL' ? '#F43F5E' : status.level === 'WATCH' ? '#FBBF24' : '#2DD4BF';

  return (
    <section className="space-y-2.5" aria-labelledby="id-threshold-heading">
      <div className="flex items-baseline justify-between gap-2">
        <h2
          id="id-threshold-heading"
          className="text-[11px] font-semibold uppercase tracking-wider text-secondary"
        >
          {t.idHeading}
        </h2>
        <span className="font-mono tabular-nums text-[10px] text-tier-low">
          {data ? `${(data.recall_at_threshold * 100).toFixed(0)}% ${t.recall}` : 'loading'}
        </span>
      </div>

      {/* Plain-English chart: rainfall zones */}
      <div className="rounded-md border border-stroke bg-app p-1.5">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block"
          role="img"
          aria-label="Rainfall trigger zones for 24, 48, and 72 hours from 0 to 250 mm"
        >
          {/* Shaded risk zones */}
          <polygon points={critPoly} fill="#F43F5E" fillOpacity="0.16" />
          <polygon points={watchPoly} fill="#FBBF24" fillOpacity="0.16" />
          <polygon points={safePoly} fill="#2DD4BF" fillOpacity="0.12" />

          {/* Zone text labels inside chart */}
          <text x={xPos(48)} y={yPos(195)} fill="#FB7185" fontSize="9.5" fontWeight="600" textAnchor="middle">
            {t.highRiskZone}
          </text>
          <text x={xPos(63)} y={yPos(53)} fill="#FCD34D" fontSize="8.5" fontWeight="600" textAnchor="middle">
            {t.watchZone}
          </text>
          <text x={xPos(48)} y={yPos(11)} fill="#5EEAD4" fontSize="8" fontWeight="600" textAnchor="middle">
            {t.safeZone}
          </text>

          {/* Horizontal Y gridlines */}
          {[0, 50, 100, 150, 200, 250].map((mm) => (
            <g key={mm}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={yPos(mm)}
                y2={yPos(mm)}
                stroke="#2A313D"
                strokeWidth="0.7"
              />
              <text
                x={PAD.left - 6}
                y={yPos(mm) + 3}
                fill="#9CA3AF"
                fontSize="8.5"
                textAnchor="end"
                fontFamily="monospace"
              >
                {mm}
              </text>
            </g>
          ))}

          {/* Vertical X gridlines (24h / 48h / 72h) */}
          {X_TICKS.map((h) => (
            <g key={h}>
              <line
                x1={xPos(h)}
                x2={xPos(h)}
                y1={PAD.top}
                y2={H - PAD.bottom}
                stroke="#2A313D"
                strokeDasharray="2 3"
              />
              <text
                x={xPos(h)}
                y={H - PAD.bottom + 13}
                fill="#D1D5DB"
                fontSize="9.5"
                fontWeight="500"
                textAnchor="middle"
                fontFamily="monospace"
              >
                {h}h
              </text>
            </g>
          ))}

          {/* Threshold lines */}
          <path d={watchLine} fill="none" stroke="#FBBF24" strokeWidth="2" />
          <path d={critLine} fill="none" stroke="#F43F5E" strokeWidth="2" strokeDasharray="5 3" />

          {/* Past Chamoli landslide events (subtle white/orange dots) */}
          {cleanEvents.map((ev, idx) => (
            <circle
              key={`${ev.date}-${ev.duration_h}-${idx}`}
              cx={xPos(ev.duration_h)}
              cy={yPos(ev.cumulative_mm)}
              r={2.8}
              fill="#FB923C"
              fillOpacity={0.65}
              stroke="#0D1117"
              strokeWidth="0.5"
            >
              <title>
                Past landslide: {ev.date} ({ev.cumulative_mm.toFixed(1)} mm in {ev.duration_h}h)
              </title>
            </circle>
          ))}

          {/* Current user selection marker */}
          <line
            x1={markerX}
            x2={markerX}
            y1={yPos(0)}
            y2={markerY}
            stroke={markerColor}
            strokeWidth="1.2"
            strokeDasharray="2 2"
            opacity={0.7}
          />
          <circle
            cx={markerX}
            cy={markerY}
            r={6}
            fill={markerColor}
            stroke="#FFFFFF"
            strokeWidth="2"
          />

          {/* Axes titles */}
          <text
            x={(PAD.left + W - PAD.right) / 2}
            y={H - 4}
            fill="#9CA3AF"
            fontSize="8.5"
            textAnchor="middle"
          >
            {t.rainDuration}
          </text>
          <text
            x={10}
            y={(PAD.top + H - PAD.bottom) / 2}
            fill="#9CA3AF"
            fontSize="8.5"
            textAnchor="middle"
            transform={`rotate(-90 10 ${(PAD.top + H - PAD.bottom) / 2})`}
          >
            {t.rainfallAxis}
          </text>
        </svg>
      </div>

      {/* Plain-English explanation box */}
      <div className="p-2.5 rounded-md border border-stroke bg-app text-[11px] leading-relaxed text-secondary">
        <span className="font-semibold text-primary">{t.howToRead}</span>{' '}
        <span className="font-mono text-primary font-semibold">
          {rainfallMm} mm / {durationH}h
        </span>{' '}
        →{' '}
        <span
          className={`font-semibold ${
            status.level === 'CRITICAL'
              ? 'text-tier-veryHigh'
              : status.level === 'WATCH'
                ? 'text-tier-moderate'
                : 'text-tier-low'
          }`}
        >
          {status.level === 'CRITICAL'
            ? t.highRiskZone
            : status.level === 'WATCH'
              ? t.watchZone
              : t.safeZone}
        </span>
      </div>

      {/* Technical footnote for officers & admins */}
      {showTechnicalNote && data && (
        <p className="text-[10px] text-muted font-mono leading-snug">
          Calibrated curve: {data.formula} · {data.dated_gsi_records} GSI events (2013–2025)
        </p>
      )}
    </section>
  );
};
