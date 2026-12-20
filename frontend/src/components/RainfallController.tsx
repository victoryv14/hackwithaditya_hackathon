import React, { useState } from 'react';
import { CloudRain, Sun, CloudLightning, Flame, ChevronDown, ChevronUp, MapPin, type LucideIcon } from 'lucide-react';
import { RoadSegment, RiskTier } from '../types/corridor';
import { TIER_COLORS } from './CorridorMap';

export type ScenarioPreset = 'DRY' | 'MONSOON_SURGE' | 'CLOUDBURST' | 'CUSTOM';

interface RainfallControllerProps {
  rainfall48hMm: number;
  onRainfallChange: (rainfallMm: number, preset?: ScenarioPreset) => void;
  activePreset: ScenarioPreset;
  segments: RoadSegment[];
  onSelectSegment: (segment: RoadSegment) => void;
  selectedSegmentId: string | null;
}

const PRESETS: { id: ScenarioPreset; label: string; rainfall: number; icon: LucideIcon; description: string }[] = [
  {
    id: 'DRY',
    label: 'Dry Season',
    rainfall: 20,
    icon: Sun,
    description: '20 mm: routine monitoring, low hazard across the corridor',
  },
  {
    id: 'MONSOON_SURGE',
    label: 'Monsoon Surge',
    rainfall: 85,
    icon: CloudRain,
    description: '85 mm: elevated alerts near Byasi and Totam',
  },
  {
    id: 'CLOUDBURST',
    label: 'Km 58.2 Cloudburst',
    rainfall: 145,
    icon: CloudLightning,
    description: '145 mm: Sirobagarh crosses the critical threshold',
  },
];

export const RainfallController: React.FC<RainfallControllerProps> = ({
  rainfall48hMm,
  onRainfallChange,
  activePreset,
  segments,
  onSelectSegment,
  selectedSegmentId,
}) => {
  const [showHotspots, setShowHotspots] = useState(false);

  // Top 5 Critical Hotspots sorted descending by operational risk score
  const topHotspots = [...segments]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const highestRiskCount = segments.filter(s => s.tier === 'VERY_HIGH' || s.tier === 'HIGH').length;

  return (
    <div className="bg-card border border-stroke rounded-xl p-4 text-primary font-sans relative">
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        
        {/* Dynamic Rainfall Slider Controls */}
        <div className="flex-1 min-w-[280px]">
          <div className="flex items-center justify-between gap-2 mb-2 text-xs">
            <div className="flex items-center gap-2">
              <CloudRain className="w-4 h-4 text-secondary" strokeWidth={1.5} aria-hidden="true" />
              <span className="text-secondary font-medium">48h cumulative rainfall</span>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <span className="text-base font-semibold text-primary px-2 py-0.5 rounded-md bg-elevated border border-stroke">
                {rainfall48hMm} <span className="text-xs text-muted font-normal">mm</span>
              </span>
              <span className="text-xs text-muted hidden sm:inline font-sans">
                {rainfall48hMm >= 120 ? 'Above 120 mm threshold' : 'Below 120 mm threshold'}
              </span>
            </div>
          </div>

          {/* Slider input */}
          <div className="relative flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-muted">0</span>
            <input
              type="range"
              min={0}
              max={250}
              step={5}
              value={rainfall48hMm}
              onChange={(e) => onRainfallChange(Number(e.target.value), 'CUSTOM')}
              className="w-full h-1.5 bg-elevated rounded-lg appearance-none cursor-pointer accent-sky-focus focus:outline-none focus:ring-2 focus:ring-sky-focus/40"
              role="slider"
              aria-label="48-Hour Cumulative Rainfall in millimeters"
              aria-valuemin={0}
              aria-valuemax={250}
              aria-valuenow={rainfall48hMm}
            />
            <span className="text-xs font-mono tabular-nums text-muted">250 mm</span>
          </div>

          {/* Critical tipping markers */}
          <div className="flex justify-between text-[11px] text-muted font-mono tabular-nums mt-1.5 px-6">
            <span>Routine 0–60 mm</span>
            <span>Tipping 100–120 mm</span>
            <span>Cloudburst &gt;140 mm</span>
          </div>
        </div>

        {/* Scenario Presets */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border-t lg:border-t-0 lg:border-l border-stroke pt-3 lg:pt-0 lg:pl-4">
          <div className="text-xs text-muted hidden sm:block mr-1">
            Presets
          </div>
          <div className="grid grid-cols-3 sm:flex items-center gap-2">
            {PRESETS.map((preset) => {
              const Icon = preset.icon;
              const isActive = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => onRainfallChange(preset.rainfall, preset.id)}
                  title={preset.description}
                  className={`h-8 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border ${
                    isActive
                      ? 'bg-elevated border-sky-focus text-primary'
                      : 'bg-app border-stroke text-secondary hover:text-primary hover:bg-elevated'
                  }`}
                  aria-pressed={isActive}
                >
                  <Icon className="w-3.5 h-3.5 flex-shrink-0 text-secondary" strokeWidth={1.5} />
                  <span className="whitespace-nowrap">{preset.label}</span>
                </button>
              );
            })}
          </div>

          {/* Top 5 Hotspots Toggle Button */}
          <div className="relative">
            <button
              onClick={() => setShowHotspots(!showHotspots)}
              className={`w-full sm:w-auto h-8 px-3 rounded-lg text-xs font-medium flex items-center justify-between sm:justify-start gap-2 border transition-colors ${
                showHotspots
                  ? 'bg-elevated border-sky-focus text-primary'
                  : 'bg-app border-stroke text-secondary hover:text-primary hover:bg-elevated'
              }`}
              aria-expanded={showHotspots}
              aria-label="Toggle Top 5 Critical Hotspots Panel"
            >
              <div className="flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-secondary" strokeWidth={1.5} />
                <span>Top 5 hotspots</span>
                <span className={`px-1.5 py-0.5 rounded text-[11px] font-mono tabular-nums ${
                  highestRiskCount > 0 ? 'bg-tier-veryHigh/15 text-tier-veryHigh' : 'bg-elevated text-muted'
                }`}>
                  {highestRiskCount}
                </span>
              </div>
              {showHotspots ? <ChevronUp className="w-3.5 h-3.5 text-muted" /> : <ChevronDown className="w-3.5 h-3.5 text-muted" />}
            </button>
          </div>
        </div>
      </div>

      {/* Top 5 Hotspots Dropdown Drawer Panel */}
      {showHotspots && (
        <div 
          className="mt-4 pt-3 border-t border-stroke grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2"
          role="region"
          aria-label="Top 5 High Risk Highway Segments"
        >
          {topHotspots.map((spot, index) => {
            const isSelected = selectedSegmentId === spot.id;
            const tierColor = TIER_COLORS[spot.tier];

            return (
              <button
                key={spot.id}
                onClick={() => onSelectSegment(spot)}
                className={`text-left p-3 rounded-lg border transition-colors flex flex-col justify-between gap-2 text-xs ${
                  isSelected
                    ? 'bg-elevated border-sky-focus text-primary'
                    : 'bg-app border-stroke hover:bg-elevated'
                }`}
              >
                <div className="flex items-center justify-between w-full font-mono tabular-nums">
                  <span className="text-[11px] text-muted">
                    #{index + 1}
                  </span>
                  <span 
                    className="text-[11px] font-medium flex items-center gap-1.5"
                    style={{ color: tierColor }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: tierColor }} />
                    {spot.tier.replace('_', ' ')}
                  </span>
                </div>

                <div>
                  <div className="flex items-center gap-1.5 font-medium text-primary font-mono tabular-nums">
                    <MapPin className="w-3.5 h-3.5 text-secondary flex-shrink-0" strokeWidth={1.5} />
                    <span>Km {spot.chainage_start.toFixed(1)}</span>
                  </div>
                  <div className="text-[11px] text-muted truncate mt-0.5" title={spot.name}>
                    {spot.name}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-2 border-t border-stroke font-mono tabular-nums">
                  <span className="text-muted">Score</span>
                  <span className="font-medium text-primary">
                    {spot.score}/100
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
