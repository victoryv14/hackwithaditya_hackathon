import React, { useMemo, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export interface GsiFeature {
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
  properties: Record<string, string | number | null>;
}

interface GsiSlideSearchProps {
  gsiFeatures: GsiFeature[];
  onSelectGsiLocation: (lat: number, lng: number, label: string) => void;
}

export const GsiSlideSearch: React.FC<GsiSlideSearchProps> = ({
  gsiFeatures,
  onSelectGsiLocation,
}) => {
  const { t } = useLanguage();
  const [searchTerm, setSearchTerm] = useState('');

  const matches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return gsiFeatures.slice(0, 5);
    return gsiFeatures
      .filter((f) => {
        const name = String(f.properties['SLIDE NAME'] ?? '').toLowerCase();
        const road = String(f.properties['NH/SH LOCATION'] ?? '').toLowerCase();
        const slideNo = String(f.properties['SLIDE NO'] ?? '').toLowerCase();
        return name.includes(q) || road.includes(q) || slideNo.includes(q);
      })
      .slice(0, 8);
  }, [gsiFeatures, searchTerm]);

  const totalMatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return gsiFeatures.length;
    return gsiFeatures.filter((f) => {
      const name = String(f.properties['SLIDE NAME'] ?? '').toLowerCase();
      const road = String(f.properties['NH/SH LOCATION'] ?? '').toLowerCase();
      const slideNo = String(f.properties['SLIDE NO'] ?? '').toLowerCase();
      return name.includes(q) || road.includes(q) || slideNo.includes(q);
    }).length;
  }, [gsiFeatures, searchTerm]);

  return (
    <section className="space-y-2.5" aria-labelledby="gsi-search-heading">
      <div className="flex items-baseline justify-between gap-2">
        <label
          id="gsi-search-heading"
          htmlFor="gsi-slide-search"
          className="text-[11px] font-semibold uppercase tracking-wider text-secondary"
        >
          {t.gsiHistoricalSlides}
        </label>
        <span className="font-mono tabular-nums text-[11px] text-muted">
          {searchTerm.trim() ? `${totalMatches} match${totalMatches === 1 ? '' : 'es'}` : `${gsiFeatures.length} records`}
        </span>
      </div>

      <div className="relative">
        <Search
          className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          id="gsi-slide-search"
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder={t.searchSlidesPlaceholder}
          className="w-full h-8 pl-8 pr-8 rounded-md bg-app border border-stroke text-xs text-primary placeholder:text-muted focus:outline-none focus:border-sky-focus transition-colors"
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-primary p-0.5 rounded focus:outline-none focus:ring-1 focus:ring-sky-focus"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {matches.length === 0 ? (
        <div className="py-3 px-2 rounded-md bg-app border border-stroke text-xs text-muted text-center">
          No GSI records match &ldquo;{searchTerm}&rdquo;.
        </div>
      ) : (
        <ul className="divide-y divide-stroke rounded-md border border-stroke bg-app overflow-hidden max-h-[208px] overflow-y-auto" role="list">
          {matches.map((feat, idx) => {
            const [lng, lat] = feat.geometry.coordinates;
            const slideName = String(feat.properties['SLIDE NAME'] ?? '').trim();
            const slideNo = String(feat.properties['SLIDE NO'] ?? '').trim();
            const road = String(feat.properties['NH/SH LOCATION'] ?? '').trim();
            const label = slideName || slideNo || `Slide ${idx + 1}`;
            return (
              <li key={`${lat}-${lng}-${idx}`}>
                <button
                  type="button"
                  onClick={() => onSelectGsiLocation(lat, lng, label)}
                  className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-elevated focus:bg-elevated focus:outline-none transition-colors group"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <MapPin
                      className="w-3.5 h-3.5 text-tier-moderate/80 group-hover:text-tier-moderate flex-shrink-0 mt-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-primary truncate">{label}</div>
                      {road && (
                        <div className="text-[11px] text-muted truncate">{road}</div>
                      )}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-[10px] text-muted group-hover:text-sky-focus flex-shrink-0">
                    {lat.toFixed(2)}°, {lng.toFixed(2)}°
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
