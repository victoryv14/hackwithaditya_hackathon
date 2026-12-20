import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Layers } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export const MapLegend: React.FC = () => {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(true);

  const classes = [
    { name: t.veryLow, range: '0.0–0.2', color: '#38BDF8' },
    { name: t.low, range: '0.2–0.4', color: '#2DD4BF' },
    { name: t.moderate, range: '0.4–0.6', color: '#FBBF24' },
    { name: t.high, range: '0.6–0.8', color: '#FB923C' },
    { name: t.veryHigh, range: '0.8–1.0', color: '#F43F5E' },
  ];

  return (
    <div
      className="absolute bottom-3 left-3 z-[1000] bg-card/92 backdrop-blur-md border border-stroke-strong rounded-lg shadow-overlay text-xs select-none w-[200px]"
      role="region"
      aria-label={t.susceptibilityLegend}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-primary hover:bg-elevated/60 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-sky-focus"
        aria-expanded={expanded}
      >
        <span className="flex items-center gap-1.5 font-medium text-[11px]">
          <Layers className="w-3.5 h-3.5 text-secondary" strokeWidth={1.75} aria-hidden="true" />
          {t.susceptibilityLegend}
        </span>
        {expanded ? (
          <ChevronDown className="w-3.5 h-3.5 text-muted" strokeWidth={1.75} />
        ) : (
          <ChevronUp className="w-3.5 h-3.5 text-muted" strokeWidth={1.75} />
        )}
      </button>

      {expanded && (
        <div className="px-3 pb-2.5 pt-1 border-t border-stroke space-y-1">
          {classes.map(({ name, range, color }) => (
            <div key={range} className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-2 text-primary">
                <span
                  className="w-2.5 h-2.5 rounded-[2px] flex-shrink-0"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                {name}
              </span>
              <span className="font-mono tabular-nums text-muted">{range}</span>
            </div>
          ))}
          <div className="pt-1.5 mt-1 border-t border-stroke flex items-center gap-2 text-[10px] text-muted">
            <span className="w-2 h-2 rounded-full bg-tier-moderate flex-shrink-0" aria-hidden="true" />
            <span>{t.gsiSlideRecord}</span>
          </div>
        </div>
      )}
    </div>
  );
};
