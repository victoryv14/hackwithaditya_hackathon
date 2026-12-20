import React from 'react';
import { useLanguage } from '../i18n/LanguageContext';

const AREA_CLASSES = [
  { label: 'Very Low', range: '0.0–0.2', area: 4591.63, pct: 65.61, color: '#38BDF8' },
  { label: 'Low', range: '0.2–0.4', area: 1055.83, pct: 15.09, color: '#2DD4BF' },
  { label: 'Moderate', range: '0.4–0.6', area: 285.23, pct: 4.08, color: '#FBBF24' },
  { label: 'High', range: '0.6–0.8', area: 703.18, pct: 10.05, color: '#FB923C' },
  { label: 'Very High', range: '0.8–1.0', area: 362.37, pct: 5.18, color: '#F43F5E' },
];

export const AreaDistributionPanel: React.FC = () => {
  const { t } = useLanguage();
  return (
    <section className="space-y-3" aria-labelledby="area-dist-heading">
      <div className="flex items-baseline justify-between gap-2">
        <h2
          id="area-dist-heading"
          className="text-[11px] font-semibold uppercase tracking-wider text-secondary"
        >
          {t.areaBreakdown}
        </h2>
        <span className="font-mono tabular-nums text-[11px] text-muted">6,998.24 km²</span>
      </div>

      {/* Proportional stacked bar */}
      <div
        className="flex h-2.5 w-full overflow-hidden rounded-[4px] bg-app border border-stroke"
        role="img"
        aria-label="Proportional breakdown of Chamoli District susceptibility area: 65.6% Very Low, 15.1% Low, 4.1% Moderate, 10.1% High, 5.2% Very High"
      >
        {AREA_CLASSES.map((c) => (
          <div
            key={c.label}
            style={{ width: `${c.pct}%`, backgroundColor: c.color }}
            title={`${c.label} (${c.range}): ${c.area.toFixed(1)} km² (${c.pct.toFixed(1)}%)`}
          />
        ))}
      </div>

      {/* Compact tabular breakdown */}
      <div className="divide-y divide-stroke border-t border-b border-stroke">
        {AREA_CLASSES.map((c) => (
          <div
            key={c.label}
            className="flex items-center justify-between py-1.5 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2 h-2 rounded-[2px] flex-shrink-0"
                style={{ backgroundColor: c.color }}
                aria-hidden="true"
              />
              <span className="text-primary font-medium">{c.label}</span>
              <span className="font-mono tabular-nums text-[11px] text-muted">{c.range}</span>
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
              <span className="text-secondary">{c.area.toLocaleString('en-US', { maximumFractionDigits: 1 })} km²</span>
              <span className="text-primary font-medium w-11 text-right">{c.pct.toFixed(1)}%</span>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted">{t.highVeryHighCombined}</span>
        <span className="font-mono tabular-nums font-medium text-tier-high">
          1,065.55 km² (15.2%)
        </span>
      </div>
    </section>
  );
};
