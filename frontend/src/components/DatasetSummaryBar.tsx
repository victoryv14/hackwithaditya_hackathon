import React, { useMemo, useState } from 'react';
import { Database, MapPin, Search } from 'lucide-react';

export interface GsiFeature {
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
  properties: Record<string, string | number | null>;
}

interface DatasetSummaryBarProps {
  gsiFeatures: GsiFeature[];
  onSelectGsiLocation: (lat: number, lng: number, label: string) => void;
}

const AREA_CLASSES = [
  { label: 'Very Low', range: '0.0–0.2', area: '4,591.6 km²', pct: '65.6%', color: '#38BDF8' },
  { label: 'Low', range: '0.2–0.4', area: '1,055.8 km²', pct: '15.1%', color: '#2DD4BF' },
  { label: 'Moderate', range: '0.4–0.6', area: '285.2 km²', pct: '4.1%', color: '#FBBF24' },
  { label: 'High', range: '0.6–0.8', area: '703.2 km²', pct: '10.1%', color: '#FB923C' },
  { label: 'Very High', range: '0.8–1.0', area: '362.4 km²', pct: '5.2%', color: '#F43F5E' },
];

export const DatasetSummaryBar: React.FC<DatasetSummaryBarProps> = ({
  gsiFeatures,
  onSelectGsiLocation,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const matchingSlides = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return gsiFeatures.slice(0, 6);
    return gsiFeatures
      .filter((f) => {
        const name = String(f.properties['SLIDE NAME'] ?? '').toLowerCase();
        const road = String(f.properties['NH/SH LOCATION'] ?? '').toLowerCase();
        const slideNo = String(f.properties['SLIDE NO'] ?? '').toLowerCase();
        return name.includes(q) || road.includes(q) || slideNo.includes(q);
      })
      .slice(0, 6);
  }, [gsiFeatures, searchTerm]);

  return (
    <section
      className="bg-card border border-stroke rounded-xl p-4 text-primary space-y-3"
      aria-label="Chamoli Susceptibility Summary and GSI Slide Lookup"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Verified Chamoli Area Distribution */}
        <div className="flex-1 space-y-2">
          <div className="flex items-center gap-2 text-xs text-secondary font-medium">
            <Database className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Chamoli mapped area distribution (6,998.24 km² · 89.5% of district)</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {AREA_CLASSES.map((c) => (
              <div
                key={c.label}
                className="bg-app border border-stroke rounded-lg px-2.5 py-2 flex flex-col gap-0.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-secondary">
                    <span
                      className="w-2 h-2 rounded-sm flex-shrink-0"
                      style={{ backgroundColor: c.color }}
                      aria-hidden="true"
                    />
                    {c.label}
                  </span>
                  <span className="font-mono tabular-nums text-muted">{c.pct}</span>
                </div>
                <div className="font-mono tabular-nums text-xs font-medium text-primary">
                  {c.area}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* GSI Historical Slide Search */}
        <div className="lg:w-80 border-t lg:border-t-0 lg:border-l border-stroke pt-3 lg:pt-0 lg:pl-4 space-y-2">
          <label htmlFor="gsi-slide-search" className="block text-xs text-secondary font-medium">
            Jump to GSI historical slide ({gsiFeatures.length})
          </label>
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <input
              id="gsi-slide-search"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search slide name or road"
              className="w-full h-8 pl-8 pr-3 rounded-lg bg-app border border-stroke text-xs text-primary placeholder:text-muted focus:outline-none focus:border-sky-focus"
            />
          </div>
          {matchingSlides.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {matchingSlides.map((feat, idx) => {
                const [lng, lat] = feat.geometry.coordinates;
                const label =
                  String(feat.properties['SLIDE NAME'] ?? '').trim() ||
                  String(feat.properties['SLIDE NO'] ?? `Slide ${idx + 1}`);
                return (
                  <button
                    key={`${lat}-${lng}-${idx}`}
                    onClick={() => onSelectGsiLocation(lat, lng, label)}
                    className="h-6 px-2 rounded-md bg-app border border-stroke hover:bg-elevated hover:border-sky-focus/60 text-[11px] text-secondary hover:text-primary flex items-center gap-1 transition-colors max-w-[140px]"
                    title={`${label} (${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E)`}
                  >
                    <MapPin className="w-3 h-3 flex-shrink-0 text-muted" strokeWidth={1.5} />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
