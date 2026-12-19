import React from 'react';
import { Layers } from 'lucide-react';

const CLASSES = [
  { name: 'Very Low', range: '0.0–0.2', pct: '65.6%', color: '#38BDF8' },
  { name: 'Low', range: '0.2–0.4', pct: '15.1%', color: '#2DD4BF' },
  { name: 'Moderate', range: '0.4–0.6', pct: '4.1%', color: '#FBBF24' },
  { name: 'High', range: '0.6–0.8', pct: '10.1%', color: '#FB923C' },
  { name: 'Very High', range: '0.8–1.0', pct: '5.2%', color: '#F43F5E' },
];

export const MapLegend: React.FC = () => {
  return (
    <div
      className="absolute bottom-4 left-4 z-[1000] bg-card border border-stroke rounded-xl p-4 w-64 shadow-card text-xs select-none"
      role="region"
      aria-label="Susceptibility Class Legend"
    >
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-stroke">
        <div className="flex items-center gap-2 font-medium text-primary">
          <Layers className="w-4 h-4 text-secondary" strokeWidth={1.5} aria-hidden="true" />
          <span>Susceptibility classes</span>
        </div>
        <span className="font-mono text-[11px] text-muted">0–1</span>
      </div>

      <div className="space-y-1.5" role="list">
        {CLASSES.map(({ name, range, pct, color }) => (
          <div
            key={name}
            className="flex items-center justify-between px-1 py-0.5"
            role="listitem"
          >
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-sm flex-shrink-0"
                style={{ backgroundColor: color }}
                aria-hidden="true"
              />
              <span className="text-primary">{name}</span>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-muted">
              <span>{range}</span>
              <span className="text-secondary w-10 text-right">{pct}</span>
            </div>
          </div>
        ))}
      </div>

      <p className="mt-3 pt-2 border-t border-stroke text-[11px] text-muted leading-snug">
        Static RF scores (not calibrated probabilities). NoData and unmapped areas remain transparent.
      </p>
    </div>
  );
};
