"""Generate Web Mercator (EPSG:3857) XYZ PNG tiles and Chamoli boundary GeoJSON for Leaflet.

Reads:
    - data/processed/Chamoli_Landslide_Susceptibility.tif (EPSG:32644, float32, nodata=-9999.0)
    - data/raw/boundary/Chamoli_District.shp.gpkg

Outputs:
    - public/tiles/susceptibility/{z}/{x}/{y}.png (RGBA, transparent NoData)
    - public/data/chamoli_boundary.geojson (EPSG:4326)
    - public/data/susceptibility_meta.json
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import geopandas as gpd
import numpy as np
from PIL import Image
import rasterio
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds

ROOT = Path(__file__).resolve().parents[2]
RASTER_PATH = ROOT / "data" / "processed" / "Chamoli_Landslide_Susceptibility.tif"
BOUNDARY_PATH = ROOT / "data" / "raw" / "boundary" / "Chamoli_District.shp.gpkg"

TILES_DIR = ROOT / "public" / "tiles" / "susceptibility"
DATA_OUT_DIR = ROOT / "public" / "data"

MIN_ZOOM = 8
MAX_ZOOM = 13
TILE_SIZE = 256
WEB_MERCATOR_HALF_WORLD = 20037508.342789244

# Color-blind safe 5-tier palette matching src/components/CorridorMap.tsx & MapLegend.tsx
# (R, G, B, A)
TIER_RGBA = {
    "very_low": (56, 189, 248, 210),   # #38BDF8 (0.0 - 0.2)
    "low": (45, 212, 191, 210),        # #2DD4BF (0.2 - 0.4)
    "moderate": (251, 191, 36, 220),   # #FBBF24 (0.4 - 0.6)
    "high": (251, 146, 60, 230),       # #FB923C (0.6 - 0.8)
    "very_high": (244, 63, 94, 240),   # #F43F5E (0.8 - 1.0)
}


def deg2num(lat_deg: float, lon_deg: float, zoom: int) -> tuple[int, int]:
    lat_rad = math.radians(lat_deg)
    n = 1 << zoom
    xtile = int((lon_deg + 180.0) / 360.0 * n)
    ytile = int((1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n)
    return xtile, ytile


def tile_bounds_3857(z: int, x: int, y: int) -> tuple[float, float, float, float]:
    n = 1 << z
    world_size = 2.0 * WEB_MERCATOR_HALF_WORLD
    tile_span = world_size / n
    minx = -WEB_MERCATOR_HALF_WORLD + x * tile_span
    maxx = minx + tile_span
    maxy = WEB_MERCATOR_HALF_WORLD - y * tile_span
    miny = maxy - tile_span
    return minx, miny, maxx, maxy


def classify_to_rgba(values: np.ndarray, nodata: float) -> np.ndarray:
    """Convert float32 susceptibility array (256x256) to RGBA uint8 with transparent NoData."""
    rgba = np.zeros((values.shape[0], values.shape[1], 4), dtype=np.uint8)
    valid = np.isfinite(values) & (values != nodata) & (values >= 0.0)
    if not np.any(valid):
        return rgba

    m1 = valid & (values < 0.2)
    m2 = valid & (values >= 0.2) & (values < 0.4)
    m3 = valid & (values >= 0.4) & (values < 0.6)
    m4 = valid & (values >= 0.6) & (values < 0.8)
    m5 = valid & (values >= 0.8)

    rgba[m1] = TIER_RGBA["very_low"]
    rgba[m2] = TIER_RGBA["low"]
    rgba[m3] = TIER_RGBA["moderate"]
    rgba[m4] = TIER_RGBA["high"]
    rgba[m5] = TIER_RGBA["very_high"]
    return rgba


def export_boundary() -> list[float]:
    DATA_OUT_DIR.mkdir(parents=True, exist_ok=True)
    gdf = gpd.read_file(BOUNDARY_PATH).to_crs("EPSG:4326")
    # Light simplification (~10 m) for fast web rendering
    gdf["geometry"] = gdf["geometry"].simplify(0.0001, preserve_topology=True)
    out_geojson = DATA_OUT_DIR / "chamoli_boundary.geojson"
    gdf.to_file(out_geojson, driver="GeoJSON")
    bounds = [float(x) for x in gdf.total_bounds]
    print(f"Exported boundary GeoJSON -> {out_geojson} (bounds={bounds})")
    return bounds


def generate_tiles() -> None:
    TILES_DIR.mkdir(parents=True, exist_ok=True)
    DATA_OUT_DIR.mkdir(parents=True, exist_ok=True)

    with rasterio.open(RASTER_PATH) as src:
        src_data = src.read(1)
        src_crs = src.crs
        src_transform = src.transform
        nodata = float(src.nodata) if src.nodata is not None else -9999.0
        west, south, east, north = transform_bounds(src_crs, "EPSG:4326", *src.bounds)

    total_tiles = 0
    for z in range(MIN_ZOOM, MAX_ZOOM + 1):
        x_min, y_min = deg2num(north, west, z)
        x_max, y_max = deg2num(south, east, z)
        z_count = 0

        for x in range(x_min, x_max + 1):
            x_dir = TILES_DIR / str(z) / str(x)
            for y in range(y_min, y_max + 1):
                minx, miny, maxx, maxy = tile_bounds_3857(z, x, y)
                dst_transform = from_bounds(minx, miny, maxx, maxy, TILE_SIZE, TILE_SIZE)
                dst_arr = np.full((TILE_SIZE, TILE_SIZE), nodata, dtype=np.float32)

                reproject(
                    source=src_data,
                    destination=dst_arr,
                    src_transform=src_transform,
                    src_crs=src_crs,
                    src_nodata=nodata,
                    dst_transform=dst_transform,
                    dst_crs="EPSG:3857",
                    dst_nodata=nodata,
                    resampling=Resampling.nearest,
                )

                rgba = classify_to_rgba(dst_arr, nodata)
                if not np.any(rgba[:, :, 3] > 0):
                    continue

                x_dir.mkdir(parents=True, exist_ok=True)
                img = Image.fromarray(rgba, mode="RGBA")
                img.save(x_dir / f"{y}.png", optimize=True)
                z_count += 1

        total_tiles += z_count
        print(f"Zoom {z}: wrote {z_count} non-empty tiles")

    boundary_bounds = export_boundary()
    meta = {
        "layer": "Chamoli Landslide Susceptibility (Static Terrain RF)",
        "crs_source": "EPSG:32644",
        "crs_tiles": "EPSG:3857",
        "minZoom": MIN_ZOOM,
        "maxZoom": MAX_ZOOM,
        "bounds4326": [west, south, east, north],
        "boundaryBounds4326": boundary_bounds,
        "totalTiles": total_tiles,
        "nodata": nodata,
        "disclaimer": "Static terrain-based susceptibility scores (0-1), not calibrated real-world probabilities.",
    }
    meta_path = DATA_OUT_DIR / "susceptibility_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Done. Total tiles: {total_tiles}. Metadata -> {meta_path}")


if __name__ == "__main__":
    generate_tiles()
