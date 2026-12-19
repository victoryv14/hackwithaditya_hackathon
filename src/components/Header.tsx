import React from 'react';
import { Mountain, PanelRightClose, PanelRightOpen } from 'lucide-react';

interface HeaderProps {
  gsiCount: number;
  apiStatus: 'unknown' | 'online' | 'offline';
  railOpen: boolean;
  onToggleRail: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  gsiCount,
  apiStatus,
  railOpen,
  onToggleRail,
}) => {
  const statusDot =
    apiStatus === 'online'
      ? 'bg-tier-low'
      : apiStatus === 'offline'
      ? 'bg-tier-high'
      : 'bg-tier-moderate animate-pulse';
  const statusText =
    apiStatus === 'online'
      ? 'API online'
      : apiStatus === 'offline'
      ? 'API offline'
      : 'API starting';

  return (
    <header className="h-[52px] flex-shrink-0 bg-card border-b border-stroke px-3 sm:px-4 flex items-center justify-between gap-3 select-none z-[1020]">
      {/* Brand */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded-md bg-elevated border border-stroke-strong flex items-center justify-center text-sky-focus flex-shrink-0">
          <Mountain className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-[13px] sm:text-sm font-semibold text-primary tracking-tight truncate">
            LRSS
          </h1>
          <span className="text-muted text-xs hidden sm:inline">/</span>
          <span className="text-xs font-medium text-secondary truncate hidden sm:inline">
            Chamoli District
          </span>
          <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-elevated border border-stroke font-mono text-[10px] text-muted">
            EPSG:32644 · 29 m
          </span>
        </div>
      </div>

      {/* Telemetry & Rail Toggle */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <div className="hidden lg:flex items-center divide-x divide-stroke rounded-md bg-app border border-stroke text-[11px] font-mono tabular-nums">
          <div className="px-2.5 py-1 flex items-center gap-1.5">
            <span className="text-muted font-sans">Mapped</span>
            <span className="text-primary font-medium">6,998 km²</span>
          </div>
          <div className="px-2.5 py-1 flex items-center gap-1.5">
            <span className="text-muted font-sans">GSI</span>
            <span className="text-primary font-medium">{gsiCount}</span>
          </div>
          <div className="px-2.5 py-1 flex items-center gap-1.5">
            <span className="text-muted font-sans">ROC-AUC</span>
            <span className="text-sky-focus font-medium">0.8979</span>
          </div>
        </div>

        <div
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-app border border-stroke text-[11px] font-mono"
          title="Local raster query server at http://127.0.0.1:8000"
        >
          <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`} aria-hidden="true" />
          <span className="text-secondary hidden sm:inline">{statusText}</span>
        </div>

        <button
          type="button"
          onClick={onToggleRail}
          className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-app border border-stroke text-secondary hover:text-primary hover:bg-elevated hover:border-stroke-strong transition-colors focus:outline-none focus:ring-2 focus:ring-sky-focus"
          aria-label={railOpen ? 'Hide side panel' : 'Show side panel'}
          aria-expanded={railOpen}
        >
          {railOpen ? (
            <PanelRightClose className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <PanelRightOpen className="w-4 h-4" strokeWidth={1.5} />
          )}
        </button>
      </div>
    </header>
  );
};
