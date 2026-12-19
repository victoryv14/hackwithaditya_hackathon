import React from 'react';
import { Mountain } from 'lucide-react';

interface HeaderProps {
  gsiCount: number;
}

export const Header: React.FC<HeaderProps> = ({ gsiCount }) => {
  return (
    <header className="bg-card border-b border-stroke px-6 py-3 flex flex-wrap items-center justify-between gap-4 select-none">
      {/* Brand & Dataset Context */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-elevated border border-stroke flex items-center justify-center text-secondary">
          <Mountain className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-semibold text-primary tracking-tight">
              LRSS Dashboard
            </h1>
            <span className="text-xs px-2 py-0.5 rounded-md bg-elevated border border-stroke text-secondary font-mono">
              Chamoli District
            </span>
          </div>
          <p className="text-xs text-muted">
            Static terrain Random Forest susceptibility · EPSG:32644 (29.02 m grid)
          </p>
        </div>
      </div>

      {/* Verified Model & Dataset Telemetry */}
      <div className="flex items-center gap-2 flex-wrap text-xs font-mono tabular-nums">
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-app border border-stroke">
          <span className="text-muted">Mapped</span>
          <span className="text-primary font-medium">6,998.24 km²</span>
        </div>
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-app border border-stroke">
          <span className="text-muted">GSI slides</span>
          <span className="text-primary font-medium">{gsiCount}</span>
        </div>
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-app border border-stroke">
          <span className="text-muted">Spatial ROC-AUC</span>
          <span className="text-sky-focus font-medium">0.8979</span>
        </div>
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-app border border-stroke">
          <span className="w-2 h-2 rounded-full bg-tier-veryHigh" aria-hidden="true" />
          <span className="text-muted">High + Very High</span>
          <span className="text-primary font-medium">1,065.55 km²</span>
        </div>
      </div>
    </header>
  );
};
