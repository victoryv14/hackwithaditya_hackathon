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
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mc3_store import MC3Store, RateLimiter
from routing_data import evaluate_roads, plan_evacuation_route

ALLOWED_ORIGINS = {
    o.strip()
    for o in os.environ.get(
        "ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if o.strip()
}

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
RAINFALL_JSON_PATH = ROOT / "frontend" / "public" / "data" / "chamoli_rainfall_2025.json"
ID_CURVE_JSON_PATH = ROOT / "frontend" / "public" / "data" / "id_threshold_curve.json"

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


def load_json_if_exists(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def compute_rainfall_trigger(
    static_score: float,
    rain_1d: float,
    rain_3d: float,
    rain_7d: float,
    thresholds: dict[str, float],
    date_str: str | None = None,
    duration_h: int | None = None,
    rain_mm: float | None = None,
    alpha: float = 2.031,
    beta: float = 0.30,
) -> dict[str, Any]:
    t1 = max(float(thresholds.get("rain_1d_mm", 18.64)), 0.1)
    t3 = max(float(thresholds.get("rain_3d_mm", 40.08)), 0.1)
    t7 = max(float(thresholds.get("rain_7d_mm", 72.34)), 0.1)
    r1 = max(0.0, float(rain_1d))
    r3 = max(0.0, float(rain_3d))
    r7 = max(0.0, float(rain_7d))

    if duration_h in (24, 48, 72) and rain_mm is not None:
        d_h = int(duration_h)
        r_sel = max(0.0, float(rain_mm))
        thr_sel = max(float(alpha) * (d_h ** (1.0 - float(beta))), 0.1)
        intensity = r_sel / d_h
        thr_intensity = thr_sel / d_h
        max_ratio = r_sel / thr_sel
        ratio_1d = r_sel / t1 if d_h == 24 else 0.0
        ratio_3d = r_sel / t3 if d_h == 72 else 0.0
        ratio_7d = 0.0
    else:
        d_h = 24
        r_sel = r1
        thr_sel = t1
        intensity = r1 / 24.0
        thr_intensity = t1 / 24.0
        ratio_1d = r1 / t1
        ratio_3d = r3 / t3
        ratio_7d = r7 / t7
        max_ratio = max(ratio_1d, ratio_3d, ratio_7d)

    if max_ratio >= 1.6:
        trigger_level = "CRITICAL"
    elif max_ratio >= 1.0:
        trigger_level = "WATCH"
    else:
        trigger_level = "NONE"

    boost = min(0.35, 0.14 * max_ratio)
    # Steeper/more susceptible terrain escalates faster under rainfall
    dynamic_score = min(1.0, static_score + boost * (0.35 + 0.65 * static_score))
    dyn_tier, dyn_tier_label = classify_score(dynamic_score)
    static_tier, _ = classify_score(static_score)

    return {
        "date": date_str,
        "duration_h": d_h,
        "rain_mm": round(r_sel, 1),
        "intensity_mm_h": round(intensity, 2),
        "threshold_mm": round(thr_sel, 1),
        "threshold_intensity_mm_h": round(thr_intensity, 2),
        "rain_1d_mm": round(r1, 2),
        "rain_3d_mm": round(r3, 2),
        "rain_7d_mm": round(r7, 2),
        "thresholds_mm": {"rain_1d_mm": round(t1, 2), "rain_3d_mm": round(t3, 2), "rain_7d_mm": round(t7, 2)},
        "ratio_1d": round(ratio_1d, 2),
        "ratio_3d": round(ratio_3d, 2),
        "ratio_7d": round(ratio_7d, 2),
        "max_ratio": round(max_ratio, 2),
        "trigger_level": trigger_level,
        "boost": round(boost, 4),
        "dynamic_score": round(dynamic_score, 4),
        "dynamic_tier": dyn_tier,
        "dynamic_tier_label": dyn_tier_label,
        "tier_escalated": dyn_tier != static_tier,
    }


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
        self.rainfall_data = load_json_if_exists(RAINFALL_JSON_PATH)
        self.rainfall_by_date: dict[str, dict[str, Any]] = {}
        if self.rainfall_data and isinstance(self.rainfall_data.get("series"), list):
            for row in self.rainfall_data["series"]:
                self.rainfall_by_date[str(row["date"])] = row
        self.id_curve_data = load_json_if_exists(ID_CURVE_JSON_PATH)
        self.thresholds_mm: dict[str, float] = (
            self.id_curve_data.get("thresholds_mm", {})
            if self.id_curve_data
            else {"rain_1d_mm": 18.64, "rain_3d_mm": 40.08, "rain_7d_mm": 72.34}
        )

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
MC3: MC3Store | None = None
LIMITER = RateLimiter()


class Handler(BaseHTTPRequestHandler):
    def _apply_common_headers(self) -> None:
        origin = self.headers.get("Origin", "")
        if origin and origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")

    def _send_json(self, code: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self._apply_common_headers()
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._apply_common_headers()
        self.end_headers()

    def _check_rate_limit(self, scope: str) -> bool:
        key = f"{self.address_string()}:{scope}"
        allowed, retry = LIMITER.allow(key)
        if not allowed:
            self._send_json(
                429,
                {
                    "error": "Rate limit exceeded. Try again shortly.",
                    "retry_after_s": retry,
                },
            )
            return False
        return True

    def _read_json(self) -> dict[str, Any] | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 3 * 1024 * 1024:
                return None
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, json.JSONDecodeError):
            return None

    def _require_role(
        self, allowed_roles: set[str], action: str, target: str
    ) -> dict[str, Any] | None:
        assert MC3 is not None
        user = MC3.verify_token(self.headers.get("Authorization"))
        if not user:
            self._send_json(401, {"error": "Authentication required (Bearer token)."})
            return None
        if user.get("role") not in allowed_roles:
            MC3.log_audit(user["sub"], user["role"], action, target, "DENIED_403")
            self._send_json(
                403,
                {"error": f"Forbidden: role '{user['role']}' cannot access {target}."},
            )
            return None
        return user

    def _dynamic_sampler(self, duration_h: int, rain_mm: float):
        assert STORE is not None
        alpha_val = (
            float(STORE.id_curve_data.get("alpha", 2.034))
            if STORE.id_curve_data
            else 2.034
        )
        beta_val = (
            float(STORE.id_curve_data.get("beta", 0.303))
            if STORE.id_curve_data
            else 0.303
        )

        def _sample(la: float, ln: float) -> float | None:
            res = STORE.query(la, ln)
            if res.get("status") != "valid" or res.get("score") is None:
                return None
            trig = compute_rainfall_trigger(
                float(res["score"]),
                0.0,
                0.0,
                0.0,
                STORE.thresholds_mm,
                duration_h=duration_h,
                rain_mm=rain_mm,
                alpha=alpha_val,
                beta=beta_val,
            )
            return float(trig["dynamic_score"])

        return _sample

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            loaded = list(STORE.pred_ds.keys()) if STORE else []
            self._send_json(
                200,
                {
                    "status": "ok",
                    "predictors_loaded": loaded,
                    "rainfall_days_loaded": len(STORE.rainfall_by_date) if STORE else 0,
                    "id_threshold_loaded": bool(STORE and STORE.id_curve_data),
                },
            )
            return

        if parsed.path == "/api/rainfall":
            assert STORE is not None
            if not STORE.rainfall_data:
                self._send_json(404, {"error": "Rainfall dataset not generated yet."})
                return
            self._send_json(200, STORE.rainfall_data)
            return

        if parsed.path == "/api/id-threshold":
            assert STORE is not None
            if not STORE.id_curve_data:
                self._send_json(404, {"error": "I-D threshold curve not generated yet."})
                return
            self._send_json(200, STORE.id_curve_data)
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
                if result.get("status") == "valid" and result.get("score") is not None:
                    rain_date = params.get("date", [None])[0]
                    has_duration = "duration_h" in params and "rain_mm" in params
                    has_manual = any(k in params for k in ("rain_1d", "rain_3d", "rain_7d"))
                    alpha_val = float(STORE.id_curve_data.get("alpha", 2.031)) if STORE.id_curve_data else 2.031
                    beta_val = float(STORE.id_curve_data.get("beta", 0.30)) if STORE.id_curve_data else 0.30
                    if has_duration:
                        d_h = int(float(params["duration_h"][0]))
                        if d_h not in (24, 48, 72):
                            self._send_json(400, {"error": "duration_h must be 24, 48, or 72."})
                            return
                        r_mm = max(0.0, min(250.0, float(params["rain_mm"][0])))
                        trigger = compute_rainfall_trigger(
                            float(result["score"]),
                            r_mm if d_h == 24 else r_mm / (d_h / 24.0),
                            r_mm if d_h == 72 else r_mm,
                            r_mm,
                            STORE.thresholds_mm,
                            duration_h=d_h,
                            rain_mm=r_mm,
                            alpha=alpha_val,
                            beta=beta_val,
                        )
                        result["rainfall_trigger"] = trigger
                        result["dynamic_score"] = trigger["dynamic_score"]
                        result["dynamic_tier"] = trigger["dynamic_tier"]
                        result["dynamic_tier_label"] = trigger["dynamic_tier_label"]
                    elif rain_date and rain_date in STORE.rainfall_by_date:
                        rec = STORE.rainfall_by_date[rain_date]
                        trigger = compute_rainfall_trigger(
                            float(result["score"]),
                            float(rec.get("rain_1d_mm", 0.0)),
                            float(rec.get("rain_3d_mm", 0.0)),
                            float(rec.get("rain_7d_mm", 0.0)),
                            STORE.thresholds_mm,
                            date_str=rain_date,
                        )
                        result["rainfall_trigger"] = trigger
                        result["dynamic_score"] = trigger["dynamic_score"]
                        result["dynamic_tier"] = trigger["dynamic_tier"]
                        result["dynamic_tier_label"] = trigger["dynamic_tier_label"]
                    elif has_manual:
                        r1 = float(params.get("rain_1d", ["0"])[0])
                        r3 = float(params.get("rain_3d", [str(r1)])[0])
                        r7 = float(params.get("rain_7d", [str(r3)])[0])
                        trigger = compute_rainfall_trigger(
                            float(result["score"]),
                            r1,
                            r3,
                            r7,
                            STORE.thresholds_mm,
                            date_str=rain_date,
                        )
                        result["rainfall_trigger"] = trigger
                        result["dynamic_score"] = trigger["dynamic_score"]
                        result["dynamic_tier"] = trigger["dynamic_tier"]
                        result["dynamic_tier_label"] = trigger["dynamic_tier_label"]
            except Exception as exc:  # pragma: no cover - defensive guard
                print(f"[API] Query error at ({lat}, {lng}): {exc}", flush=True)
                self._send_json(500, {"error": f"Failed to query raster: {exc}"})
                return
            self._send_json(200, result)
            return

        if parsed.path == "/api/auth/me":
            user = self._require_role({"admin", "officer", "citizen"}, "ME", "/api/auth/me")
            if user:
                self._send_json(
                    200,
                    {"username": user["sub"], "role": user["role"], "name": user.get("name")},
                )
            return

        if parsed.path == "/api/subscriptions":
            user = self._require_role({"admin", "officer"}, "LIST_SUBS", "/api/subscriptions")
            if user and MC3:
                self._send_json(200, {"subscriptions": MC3.list_subscriptions()})
            return

        if parsed.path == "/api/alerts":
            user = self._require_role({"admin", "officer", "citizen"}, "LIST_ALERTS", "/api/alerts")
            if user and MC3:
                self._send_json(200, {"alerts": MC3.list_alerts()})
            return

        if parsed.path == "/api/incidents":
            user = self._require_role({"admin", "officer"}, "LIST_INCIDENTS", "/api/incidents")
            if user and MC3:
                self._send_json(200, {"incidents": MC3.list_incidents()})
            return

        if parsed.path == "/api/audit-logs":
            user = self._require_role({"admin"}, "VIEW_AUDIT", "/api/audit-logs")
            if user and MC3:
                self._send_json(200, {"logs": MC3.list_audit_logs()})
            return

        if parsed.path == "/api/users":
            user = self._require_role({"admin"}, "LIST_USERS", "/api/users")
            if user and MC3:
                self._send_json(200, {"users": MC3.list_users()})
            return

        if parsed.path == "/api/roads/risk":
            if not self._check_rate_limit("roads"):
                return
            params = parse_qs(parsed.query)
            try:
                d_h = int(float(params.get("duration_h", ["24"])[0]))
                r_mm = max(0.0, min(250.0, float(params.get("rain_mm", ["0"])[0])))
            except ValueError:
                self._send_json(400, {"error": "Invalid numeric duration_h or rain_mm."})
                return
            if d_h not in (24, 48, 72):
                self._send_json(400, {"error": "duration_h must be 24, 48, or 72."})
                return
            roads = evaluate_roads(self._dynamic_sampler(d_h, r_mm))
            self._send_json(200, {"duration_h": d_h, "rain_mm": r_mm, "roads": roads})
            return

        if parsed.path == "/api/evacuation/route":
            if not self._check_rate_limit("route"):
                return
            params = parse_qs(parsed.query)
            try:
                lat = float(params["lat"][0])
                lng = float(params["lng"][0])
                d_h = int(float(params.get("duration_h", ["24"])[0]))
                r_mm = max(0.0, min(250.0, float(params.get("rain_mm", ["0"])[0])))
            except (KeyError, ValueError, IndexError):
                self._send_json(400, {"error": "Provide numeric lat and lng."})
                return
            if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
                self._send_json(400, {"error": "lat/lng out of valid WGS84 range."})
                return
            if d_h not in (24, 48, 72):
                self._send_json(400, {"error": "duration_h must be 24, 48, or 72."})
                return
            plan = plan_evacuation_route(lat, lng, self._dynamic_sampler(d_h, r_mm))
            self._send_json(200, plan)
            return

        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        assert MC3 is not None

        if parsed.path == "/api/auth/login":
            if not self._check_rate_limit("login"):
                return
            body = self._read_json()
            if not body:
                self._send_json(400, {"error": "Invalid JSON body."})
                return
            auth = MC3.authenticate(str(body.get("username", "")), str(body.get("password", "")))
            if not auth:
                self._send_json(401, {"error": "Invalid username or password."})
                return
            self._send_json(200, auth)
            return

        if parsed.path == "/api/auth/register":
            if not self._check_rate_limit("register"):
                return
            body = self._read_json()
            if not body:
                self._send_json(400, {"error": "Invalid JSON body."})
                return
            try:
                auth = MC3.register_citizen(
                    str(body.get("username", "")),
                    str(body.get("password", "")),
                    str(body.get("display_name", "")),
                )
            except ValueError as exc:
                self._send_json(400, {"error": str(exc)})
                return
            self._send_json(201, auth)
            return

        if parsed.path == "/api/subscriptions":
            if not self._check_rate_limit("subscriptions"):
                return
            user = self._require_role(
                {"citizen"}, "SUBSCRIBE", "/api/subscriptions"
            )
            if not user:
                return
            body = self._read_json() or {}
            try:
                sub = MC3.add_subscription(
                    str(body.get("village", "")),
                    float(body.get("lat", 0)),
                    float(body.get("lng", 0)),
                    str(body.get("channel", "app")),
                    str(body.get("contact", "")),
                    user["sub"],
                )
            except (ValueError, TypeError) as exc:
                self._send_json(400, {"error": str(exc)})
                return
            MC3.log_audit(user["sub"], user["role"], "CREATE_SUB", sub["village"], "OK")
            self._send_json(201, sub)
            return

        if parsed.path == "/api/alerts/dispatch":
            if not self._check_rate_limit("alerts"):
                return
            user = self._require_role(
                {"admin", "officer"}, "DISPATCH_ALERT", "/api/alerts/dispatch"
            )
            if not user:
                return
            body = self._read_json() or {}
            try:
                r_mm = max(0.0, min(250.0, float(body.get("rain_mm", 0))))
                d_h = int(float(body.get("duration_h", 24)))
                if d_h not in (24, 48, 72):
                    raise ValueError("duration_h must be 24, 48, or 72.")
                message = str(body.get("message", "Elevated landslide risk detected at your subscribed location. Move to higher ground if advised.")).strip()[:300]
            except (ValueError, TypeError) as exc:
                self._send_json(400, {"error": str(exc)})
                return

            subs = MC3.list_subscriptions()
            sampler = self._dynamic_sampler(d_h, r_mm)
            affected_by_village: dict[str, dict[str, Any]] = {}
            for sub in subs:
                dyn = sampler(float(sub["lat"]), float(sub["lng"]))
                if dyn is None:
                    continue
                if dyn >= 0.50:
                    v_key = sub["village"].strip().lower()
                    level = "CRITICAL" if dyn >= 0.80 else "HIGH" if dyn >= 0.60 else "WATCH"
                    entry = affected_by_village.get(v_key)
                    if not entry:
                        affected_by_village[v_key] = {
                            "village": sub["village"],
                            "lat": float(sub["lat"]),
                            "lng": float(sub["lng"]),
                            "dynamic_score": round(float(dyn), 3),
                            "risk_level": level,
                            "recipients_count": 1,
                        }
                    else:
                        entry["recipients_count"] += 1
                        if dyn > entry["dynamic_score"]:
                            entry["dynamic_score"] = round(float(dyn), 3)
                            entry["risk_level"] = level

            affected_locations = sorted(
                affected_by_village.values(),
                key=lambda x: x["dynamic_score"],
                reverse=True,
            )
            if not affected_locations:
                MC3.log_audit(user["sub"], user["role"], "DISPATCH_ALERT", "AUTO_NO_TARGET", "OK")
                self._send_json(
                    200,
                    {
                        "evaluated_subscriptions": len(subs),
                        "affected_count": 0,
                        "affected_locations": [],
                        "dispatch_ms": 0,
                        "telegram": {"sent": False, "reason": "no_affected_locations"},
                    },
                )
                return

            dispatched: list[dict[str, Any]] = []
            total_ms = 0
            last_tg: dict[str, Any] = {"sent": False}
            for loc in affected_locations:
                alert = MC3.dispatch_alert(
                    loc["village"],
                    loc["lat"],
                    loc["lng"],
                    loc["risk_level"],
                    r_mm,
                    d_h,
                    message,
                    user["sub"],
                )
                total_ms += int(alert.get("dispatch_ms", 0))
                last_tg = alert.get("telegram", last_tg)
                dispatched.append(alert)

            target_summary = ",".join(loc["village"] for loc in affected_locations[:5])
            MC3.log_audit(user["sub"], user["role"], "DISPATCH_ALERT", target_summary, "OK")
            self._send_json(
                201,
                {
                    "evaluated_subscriptions": len(subs),
                    "affected_count": sum(loc["recipients_count"] for loc in affected_locations),
                    "affected_locations": affected_locations,
                    "dispatch_ms": total_ms,
                    "sla_met_under_2min": total_ms < 120_000,
                    "telegram": last_tg,
                    "alerts": dispatched,
                },
            )
            return

        if parsed.path == "/api/incidents":
            if not self._check_rate_limit("incidents"):
                return
            user = self._require_role(
                {"admin", "officer"}, "REPORT_INCIDENT", "/api/incidents"
            )
            if not user:
                return
            body = self._read_json() or {}
            try:
                inc = MC3.create_incident(
                    str(body.get("title", "")),
                    str(body.get("description", "")),
                    float(body.get("lat", 30.40)),
                    float(body.get("lng", 79.32)),
                    user["sub"],
                    body.get("photo_base64"),
                )
            except (ValueError, TypeError) as exc:
                self._send_json(400, {"error": str(exc)})
                return
            MC3.log_audit(user["sub"], user["role"], "REPORT_INCIDENT", inc["title"], "OK")
            self._send_json(201, inc)
            return

        self._send_json(404, {"error": "Not found"})

    def log_message(self, format: str, *args: Any) -> None:
        print(f"[API] {self.address_string()} - {format % args}", flush=True)


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True


def main() -> None:
    global STORE, MC3
    STORE = RasterStore()
    MC3 = MC3Store()
    print("Initialized MC-3 SQLite store + rate limiter.", flush=True)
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
