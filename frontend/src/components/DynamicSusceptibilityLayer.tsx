import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';
import {
  IdCurveParams,
  RainfallDuration,
  thresholdMmForDuration,
} from './RainfallTriggerPanel';

// Exact RGB + alpha values from public/tiles/susceptibility PNG tiles
const TIER_RGBA: [number, number, number, number][] = [
  [56, 189, 248, 210],  // 0: VERY_LOW  (0.0–0.2, midpoint 0.10)
  [45, 212, 191, 210],  // 1: LOW       (0.2–0.4, midpoint 0.30)
  [251, 191, 36, 220],  // 2: MODERATE  (0.4–0.6, midpoint 0.50)
  [251, 146, 60, 230],  // 3: HIGH      (0.6–0.8, midpoint 0.70)
  [244, 63, 94, 240],   // 4: VERY_HIGH (0.8–1.0, midpoint 0.90)
];

const TIER_MIDPOINTS = [0.1, 0.3, 0.5, 0.7, 0.9];

function scoreToTierIndex(score: number): number {
  if (score < 0.2) return 0;
  if (score < 0.4) return 1;
  if (score < 0.6) return 2;
  if (score < 0.8) return 3;
  return 4;
}

/**
 * Matches compute_rainfall_trigger() in scripts/api/susceptibility_api.py:
 *   boost = min(0.35, 0.14 * max_ratio)
 *   dynamic_score = min(1.0, static_score + boost * (0.35 + 0.65 * static_score))
 */
export function buildEscalationLut(
  rainfallMm: number,
  durationH: RainfallDuration,
  curveParams: IdCurveParams
): [number, number, number, number][] {
  if (rainfallMm <= 0) return TIER_RGBA;
  const watchMm = thresholdMmForDuration(durationH, curveParams.alpha, curveParams.beta);
  const maxRatio = rainfallMm / Math.max(watchMm, 0.1);
  const boost = Math.min(0.35, 0.14 * maxRatio);
  return TIER_MIDPOINTS.map((staticScore) => {
    const dynamicScore = Math.min(1.0, staticScore + boost * (0.35 + 0.65 * staticScore));
    return TIER_RGBA[scoreToTierIndex(dynamicScore)];
  });
}

function nearestTierIndex(r: number, g: number, b: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < TIER_RGBA.length; i++) {
    const [tr, tg, tb] = TIER_RGBA[i];
    const d = (r - tr) * (r - tr) + (g - tg) * (g - tg) + (b - tb) * (b - tb);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function paintCanvasFromSource(
  canvas: HTMLCanvasElement,
  tierIndexMap: Uint8Array,
  lut: [number, number, number, number][]
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const out = ctx.createImageData(w, h);
  const data = out.data;

  for (let i = 0; i < tierIndexMap.length; i++) {
    const tier = tierIndexMap[i];
    if (tier === 255) continue; // transparent / nodata pixel
    const rgba = lut[tier];
    const p = i * 4;
    data[p] = rgba[0];
    data[p + 1] = rgba[1];
    data[p + 2] = rgba[2];
    data[p + 3] = rgba[3];
  }

  ctx.putImageData(out, 0, 0);
}

interface DynamicSusceptibilityLayerProps {
  urlTemplate: string;
  bounds: L.LatLngBoundsExpression;
  rainfallMm: number;
  durationH: RainfallDuration;
  curveParams: IdCurveParams;
  opacity?: number;
}

export const DynamicSusceptibilityLayer: React.FC<DynamicSusceptibilityLayerProps> = ({
  urlTemplate,
  bounds,
  rainfallMm,
  durationH,
  curveParams,
  opacity = 0.82,
}) => {
  const map = useMap();
  const lutRef = useRef<[number, number, number, number][]>(
    buildEscalationLut(rainfallMm, durationH, curveParams)
  );
  // Cache decoded per-pixel tier indices so slider updates never refetch PNGs
  const tierCacheRef = useRef<Map<string, Uint8Array>>(new Map());
  const activeTilesRef = useRef<Map<string, HTMLCanvasElement>>(new Map());

  useEffect(() => {
    const tierCache = tierCacheRef.current;
    const activeTiles = activeTilesRef.current;

    const DynamicGridLayer = L.GridLayer.extend({
      createTile(this: L.GridLayer, coords: L.Coords, done: L.DoneCallback) {
        const size = this.getTileSize();
        const canvas = document.createElement('canvas');
        canvas.width = size.x;
        canvas.height = size.y;

        const key = `${coords.z}/${coords.x}/${coords.y}`;
        activeTiles.set(key, canvas);

        const cached = tierCache.get(key);
        if (cached) {
          paintCanvasFromSource(canvas, cached, lutRef.current);
          done(undefined, canvas);
          return canvas;
        }

        const url = urlTemplate
          .replace('{z}', String(coords.z))
          .replace('{x}', String(coords.x))
          .replace('{y}', String(coords.y));

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const off = document.createElement('canvas');
          off.width = size.x;
          off.height = size.y;
          const offCtx = off.getContext('2d', { willReadFrequently: true });
          if (offCtx) {
            offCtx.drawImage(img, 0, 0, size.x, size.y);
            const src = offCtx.getImageData(0, 0, size.x, size.y).data;
            const tierMap = new Uint8Array(size.x * size.y);
            for (let i = 0; i < tierMap.length; i++) {
              const p = i * 4;
              if (src[p + 3] < 20) {
                tierMap[i] = 255; // transparent
              } else {
                tierMap[i] = nearestTierIndex(src[p], src[p + 1], src[p + 2]);
              }
            }
            tierCache.set(key, tierMap);
            paintCanvasFromSource(canvas, tierMap, lutRef.current);
          }
          done(undefined, canvas);
        };
        img.onerror = () => {
          // Empty tile outside raster coverage
          done(undefined, canvas);
        };
        img.src = url;
        return canvas;
      },
    });

    const layer = new (DynamicGridLayer as unknown as new (opts: L.GridLayerOptions) => L.GridLayer)({
      bounds,
      minZoom: 7,
      maxZoom: 17,
      minNativeZoom: 8,
      maxNativeZoom: 13,
      opacity,
      zIndex: 400,
      attribution: 'LRSS Chamoli RF (dynamic per-pixel I–D)',
    });

    const onTileUnload = (ev: L.TileEvent) => {
      const c = ev.coords;
      activeTiles.delete(`${c.z}/${c.x}/${c.y}`);
    };
    layer.on('tileunload', onTileUnload);
    layer.addTo(map);

    return () => {
      layer.off('tileunload', onTileUnload);
      map.removeLayer(layer);
      activeTiles.clear();
    };
  }, [map, urlTemplate, bounds, opacity]);

  // Re-color every visible pixel immediately when rainfall slider / duration / curve changes
  useEffect(() => {
    const nextLut = buildEscalationLut(rainfallMm, durationH, curveParams);
    lutRef.current = nextLut;
    activeTilesRef.current.forEach((canvas, key) => {
      const tierMap = tierCacheRef.current.get(key);
      if (tierMap) {
        paintCanvasFromSource(canvas, tierMap, nextLut);
      }
    });
  }, [rainfallMm, durationH, curveParams]);

  return null;
};
