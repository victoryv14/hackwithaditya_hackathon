"""Lightweight local HTTP API to query Chamoli susceptibility and predictor rasters at [lat, lng].

Uses Python standard library http.server (no FastAPI/uvicorn required) plus rasterio.

Run:
    python scripts/api/susceptibility_api.py

Endpoint:
    GET http://127.0.0.1:8000/api/susceptibility?lat=30.40&lng=79.32
    GET http://127.0.0.1:8000/health
"""

from __future__ import annotations

import json
import math
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

import geopandas as gpd
import joblib
import numpy as np
import pandas as pd
import rasterio
from rasterio.warp import transform

ROOT = Path(__file__).resolve().parents[2]

SUSCEPTIBILITY_PATH = ROOT / "data" / "processed" / "Chamoli_Landslide_Susceptibility.tif"
MODEL_PATH = ROOT / "data" / "processed" / "landslide_random_forest.joblib"
TRAIN_PATH = ROOT / "data" / "processed" / "Landslide_Training_Corrected.gpkg"

FACTOR_LABELS: dict[str, str] = {
    "elevation_m": "Elevation",
    "slope_deg": "Slope angle",
    "drainage_dist_m": "Drainage distance",
    "aspect_deg": "Slope aspect",
    "lithology_id": "Lithology",
    "landcover_code": "Land cover",
}

PREDICTOR_PATHS: dict[str, Path] = {
    "elevation_m": ROOT / "data" / "raw" / "dem" / "Chamoli_DEM_UTM_32644.tif",
    "slope_deg": ROOT / "data" / "raw" / "dem" / "Chamoli_Slope.tif",
    "aspect_deg": ROOT / "data" / "raw" / "dem" / "Chamoli_Aspect.tif",
    "lithology_id": ROOT / "data" / "processed" / "Chamoli_Lithology_Aligned_32644.tif",
    "landcover_code": ROOT / "data" / "processed" / "Chamoli_LandCover_Aligned_32644.tif",
    "drainage_dist_m": ROOT / "data" / "processed" / "Chamoli_Distance_To_Drainage_32644.tif",
}

HOST = "127.0.0.1"
PORT = 8000


def classify_score(score: float) -> tuple[str, str]:
    """Classify 0-1 susceptibility score into provisional tiers."""
    if score < 0.2:
        return "VERY_LOW", "Very Low"
    if score < 0.4:
        return "LOW", "Low"
    if score < 0.6:
        return "MODERATE", "Moderate"
    if score < 0.8:
        return "HIGH", "High"
    return "VERY_HIGH", "Very High"


class RasterStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.susc_ds = rasterio.open(SUSCEPTIBILITY_PATH)
        self.pred_ds: dict[str, rasterio.DatasetReader] = {}
        for name, path in PREDICTOR_PATHS.items():
            if path.exists():
                self.pred_ds[name] = rasterio.open(path)

        self.model = joblib.load(MODEL_PATH) if MODEL_PATH.exists() else None
        self.baseline: dict[str, float | int] = self._load_background_baseline()

    def _load_background_baseline(self) -> dict[str, float | int]:
        if not TRAIN_PATH.exists():
            return {
                "elevation_m": 2500.0,
                "slope_deg": 25.0,
                "drainage_dist_m": 500.0,
                "aspect_deg": 180.0,
                "lithology_id": 1,
                "landcover_code": 10,
            }
        gdf = gpd.read_file(TRAIN_PATH)
        bg = gdf[gdf["label"] == 0]
        return {
            "elevation_m": float(bg["elevation_m"].median()),
            "slope_deg": float(bg["slope_deg"].median()),
            "drainage_dist_m": float(bg["drainage_dist_m"].median()),
            "aspect_deg": float(bg["aspect_deg"].median()),
            "lithology_id": int(bg["lithology_id"].mode().iloc[0]),
            "landcover_code": int(bg["landcover_code"].mode().iloc[0]),
        }

    def _build_feature_df(self, rows: list[dict[str, float | int]]) -> pd.DataFrame:
        df = pd.DataFrame(rows)
        aspect_rad = np.deg2rad(df["aspect_deg"].astype(float))
        df["aspect_sin"] = np.sin(aspect_rad)
        df["aspect_cos"] = np.cos(aspect_rad)
        return df[
            [
                "elevation_m",
                "slope_deg",
                "drainage_dist_m",
                "aspect_sin",
                "aspect_cos",
                "lithology_id",
                "landcover_code",
            ]
        ]

    def _compute_top_factors(
        self, predictors: dict[str, float | int | None]
    ) -> list[dict[str, Any]]:
        if self.model is None:
            return []
        required = ("elevation_m", "slope_deg", "drainage_dist_m", "aspect_deg", "lithology_id", "landcover_code")
        if any(predictors.get(k) is None for k in required):
            return []

        point_row: dict[str, float | int] = {k: predictors[k] for k in required}  # type: ignore[misc]
        rows = [point_row]
        keys = list(required)
        for k in keys:
            perturbed = dict(point_row)
            perturbed[k] = self.baseline[k]
            rows.append(perturbed)

        df = self._build_feature_df(rows)
        probs = self.model.predict_proba(df)[:, 1]
        p_point = float(probs[0])

        contributions: list[dict[str, Any]] = []
        for idx, k in enumerate(keys, start=1):
            delta = p_point - float(probs[idx])
            val = point_row[k]
            if k in ("elevation_m", "drainage_dist_m"):
                val_str = f"{val:.0f} m"
            elif k in ("slope_deg", "aspect_deg"):
                val_str = f"{val:.1f}°"
            else:
                val_str = f"ID {int(val)}"
            contributions.append(
                {
                    "key": k,
                    "label": FACTOR_LABELS[k],
                    "value": val_str,
                    "delta": round(delta, 4),
                    "direction": "increases" if delta >= 0 else "decreases",
                }
            )

        contributions.sort(key=lambda item: abs(item["delta"]), reverse=True)
        return contributions[:3]

    def _sample_dataset(
        self, ds: rasterio.DatasetReader, x: float, y: float
    ) -> float | None:
        b = ds.bounds
        if not (b.left <= x <= b.right and b.bottom <= y <= b.top):
            return None
        row, col = ds.index(x, y)
        if not (0 <= row < ds.height and 0 <= col < ds.width):
            return None
        val = float(ds.read(1, window=((row, row + 1), (col, col + 1)))[0, 0])
        if not math.isfinite(val):
            return None
        if ds.nodata is not None and math.isclose(val, float(ds.nodata), rel_tol=1e-6, abs_tol=1e-6):
            return None
        return val

    def query(self, lat: float, lng: float) -> dict[str, Any]:
        with self._lock:
            return self._query_unlocked(lat, lng)

    def _query_unlocked(self, lat: float, lng: float) -> dict[str, Any]:
        xs, ys = transform("EPSG:4326", self.susc_ds.crs, [lng], [lat])
        x, y = float(xs[0]), float(ys[0])

        b = self.susc_ds.bounds
        if not (b.left <= x <= b.right and b.bottom <= y <= b.top):
            return {
                "lat": round(lat, 6),
                "lng": round(lng, 6),
                "x_32644": round(x, 2),
                "y_32644": round(y, 2),
                "status": "outside_bounds",
                "score": None,
                "tier": None,
                "tier_label": None,
                "predictors": {},
                "disclaimer": "Static terrain-based susceptibility score (0-1), not calibrated probability.",
            }

        score = self._sample_dataset(self.susc_ds, x, y)
        if score is None or score < 0.0:
            return {
                "lat": round(lat, 6),
                "lng": round(lng, 6),
                "x_32644": round(x, 2),
                "y_32644": round(y, 2),
                "status": "nodata",
                "score": None,
                "tier": None,
                "tier_label": None,
                "predictors": {},
                "disclaimer": "NoData / unmapped area. Never interpreted as low susceptibility.",
            }

        tier, tier_label = classify_score(score)
        predictors: dict[str, float | int | None] = {}
        for name, ds in self.pred_ds.items():
            val = self._sample_dataset(ds, x, y)
            if val is None:
                predictors[name] = None
            elif name in ("lithology_id", "landcover_code"):
                predictors[name] = int(round(val))
            else:
                predictors[name] = round(val, 2)

        top_factors = self._compute_top_factors(predictors)

        return {
            "lat": round(lat, 6),
            "lng": round(lng, 6),
            "x_32644": round(x, 2),
            "y_32644": round(y, 2),
            "status": "valid",
            "score": round(score, 4),
            "tier": tier,
            "tier_label": tier_label,
            "predictors": predictors,
            "top_factors": top_factors,
            "disclaimer": "Static terrain-based susceptibility score (0-1), not calibrated probability.",
        }


STORE: RasterStore | None = None


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, code: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            loaded = list(STORE.pred_ds.keys()) if STORE else []
            self._send_json(200, {"status": "ok", "predictors_loaded": loaded})
            return

        if parsed.path == "/api/susceptibility":
            params = parse_qs(parsed.query)
            try:
                lat = float(params["lat"][0])
                lng = float(params["lng"][0])
            except (KeyError, ValueError, IndexError):
                self._send_json(400, {"error": "Provide numeric query parameters lat and lng."})
                return

            if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
                self._send_json(400, {"error": "lat/lng out of valid WGS84 range."})
                return

            assert STORE is not None
            try:
                result = STORE.query(lat, lng)
            except Exception as exc:  # pragma: no cover - defensive guard
                print(f"[API] Query error at ({lat}, {lng}): {exc}", flush=True)
                self._send_json(500, {"error": f"Failed to query raster: {exc}"})
                return
            self._send_json(200, result)
            return

        self._send_json(404, {"error": "Not found"})

    def log_message(self, format: str, *args: Any) -> None:
        print(f"[API] {self.address_string()} - {format % args}", flush=True)


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True


def main() -> None:
    global STORE
    STORE = RasterStore()
    print(f"Loaded susceptibility raster: {SUSCEPTIBILITY_PATH.name}", flush=True)
    print(f"Loaded predictor rasters: {len(STORE.pred_ds)} -> {list(STORE.pred_ds.keys())}", flush=True)
    server = ReusableThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Susceptibility API listening at http://{HOST}:{PORT}", flush=True)
    print("Press Ctrl+C to stop.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down API server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
