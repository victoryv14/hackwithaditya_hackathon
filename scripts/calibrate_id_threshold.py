"""Calibrate an empirical rainfall Intensity-Duration (I-D) landslide threshold for Chamoli.

Combines:
1. Exact-dated GSI landslide inventory records (from HISTORY column, header=4)
2. Local 2025 Chamoli daily mean rainfall (data/processed/chamoli_rainfall_2025.csv)
3. Open-Meteo Archive API daily precipitation for 2013-2024 Chamoli centroid (cached locally)

Fits I = alpha * D^(-beta) in log-log space using the 10th-percentile residual envelope
(conservative lower bound following Guzzetti et al., 2007/2008 methodology).

Outputs:
- data/processed/open_meteo_chamoli_cache.json
- data/processed/gsi_dated_events_rainfall.csv
- public/data/id_threshold_curve.json
"""

from __future__ import annotations

import json
import re
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import requests

ROOT = Path(__file__).resolve().parents[1]
GSI_PATH = ROOT / "data" / "raw" / "landslide_inventory" / "GSI_Landslide_Inventory_2026-12-18.xlsx"
LOCAL_2025_PATH = ROOT / "data" / "processed" / "chamoli_rainfall_2025.csv"
CACHE_PATH = ROOT / "data" / "processed" / "open_meteo_chamoli_cache.json"
EVENTS_CSV_PATH = ROOT / "data" / "processed" / "gsi_dated_events_rainfall.csv"
OUT_JSON_PATH = ROOT / "public" / "data" / "id_threshold_curve.json"

# Chamoli district representative centroid (near Gopeshwar / Joshimath corridor)
CHAMOLI_LAT = 30.41
CHAMOLI_LON = 79.32

MONTH_MAP = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

DURATION_DAYS = [1, 2, 3, 5, 7]  # 24h, 48h, 72h, 120h, 168h

DATE_RE = re.compile(
    r"\b(\d{1,2})(?:st|nd|rd|th)?\s+"
    r"(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
    r"Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
    r"[,\s\-/]*(20[0-2][0-9])\b",
    re.IGNORECASE,
)

# Secondary pattern: "2 July & August 2023" -> day=2, month=July, year=2023
ALT_DATE_RE = re.compile(
    r"\b(\d{1,2})(?:st|nd|rd|th)?\s+"
    r"(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
    r"Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
    r".{0,25}?(20[0-2][0-9])\b",
    re.IGNORECASE,
)


def parse_event_date(text: str) -> date | None:
    for pattern in (DATE_RE, ALT_DATE_RE):
        m = pattern.search(text)
        if m:
            day = int(m.group(1))
            month = MONTH_MAP.get(m.group(2).lower())
            year = int(m.group(3))
            if month and 1 <= day <= 31 and 2000 <= year <= 2025:
                try:
                    return date(year, month, day)
                except ValueError:
                    continue
    return None


def load_dated_gsi_events() -> pd.DataFrame:
    df = pd.read_excel(GSI_PATH, header=4)
    df["LATITUDE"] = pd.to_numeric(df["LATITUDE"], errors="coerce")
    df["LONGITUDE"] = pd.to_numeric(df["LONGITUDE"], errors="coerce")
    df = df.dropna(subset=["HISTORY", "LATITUDE", "LONGITUDE"]).copy()

    # Keep Chamoli bounding box (filters out typos like 78.4671 for Pagal Nala)
    df = df[
        (df["LATITUDE"] >= 29.8)
        & (df["LATITUDE"] <= 31.2)
        & (df["LONGITUDE"] >= 78.9)
        & (df["LONGITUDE"] <= 80.3)
    ].copy()

    df["event_date"] = df["HISTORY"].astype(str).apply(parse_event_date)
    df = df.dropna(subset=["event_date"]).copy()
    df["date_str"] = df["event_date"].apply(lambda d: d.isoformat())
    return df[["SLIDE NO", "SLIDE NAME", "LATITUDE", "LONGITUDE", "HISTORY", "event_date", "date_str"]]


def load_daily_rainfall(years_needed: list[int]) -> tuple[dict[str, float], str]:
    rain_by_date: dict[str, float] = {}

    # 1. Load cached Open-Meteo data if available
    if CACHE_PATH.exists():
        cached = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        for k, v in cached.items():
            rain_by_date[k] = float(v)

    # 2. Fetch missing pre-2025 years from Open-Meteo Archive API (free, no key)
    fetch_years = sorted(
        y for y in years_needed if y < 2025 and f"{y}-07-01" not in rain_by_date
    )
    fetched_any = False
    for y in fetch_years:
        start = f"{y}-01-01"
        end = f"{y}-12-31"
        url = (
            "https://archive-api.open-meteo.com/v1/archive"
            f"?latitude={CHAMOLI_LAT}&longitude={CHAMOLI_LON}"
            f"&start_date={start}&end_date={end}"
            "&daily=precipitation_sum&timezone=Asia%2FKolkata"
        )
        try:
            resp = requests.get(url, timeout=20)
            resp.raise_for_status()
            payload = resp.json()
            times = payload.get("daily", {}).get("time", [])
            vals = payload.get("daily", {}).get("precipitation_sum", [])
            for t, v in zip(times, vals):
                rain_by_date[t] = float(v) if v is not None else 0.0
            fetched_any = True
            print(f"Fetched Open-Meteo Archive daily rainfall for {y}: {len(times)} days")
        except Exception as exc:
            print(f"Warning: Open-Meteo fetch failed for {y}: {exc}")

    if fetched_any:
        CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
        CACHE_PATH.write_text(json.dumps(rain_by_date, indent=2, sort_keys=True), encoding="utf-8")

    # 3. Override/load 2025 with the team's local Chamoli daily mean dataset
    if LOCAL_2025_PATH.exists():
        df25 = pd.read_csv(LOCAL_2025_PATH)
        for _, row in df25.iterrows():
            rain_by_date[str(row["date"])] = float(row["rain_1d_mm"])
        print(f"Loaded local 2025 Chamoli rainfall: {len(df25)} days")

    source_desc = (
        "Team 2025 Chamoli daily mean Excel + Open-Meteo ERA5 Archive (2013-2024, Chamoli centroid)"
        if any(y < 2025 for y in years_needed)
        else "Team 2025 Chamoli daily mean Excel"
    )
    return rain_by_date, source_desc


def fit_id_threshold(points: list[dict[str, Any]], quantile: float = 0.20) -> dict[str, Any]:
    """Fit I = alpha * D^(-beta) with lower-envelope intercept at given residual quantile."""
    d_arr = np.array([p["duration_h"] for p in points], dtype=float)
    i_arr = np.array([p["intensity_mm_h"] for p in points], dtype=float)

    log_d = np.log10(d_arr)
    log_i = np.log10(i_arr)

    # OLS slope in log-log space: log_i = m * log_d + c
    slope, intercept_mean = np.polyfit(log_d, log_i, 1)
    beta = float(-slope)
    # Clamp beta into physically reasonable range [0.2, 0.9] if sample is tiny/noisy
    beta_clamped = float(np.clip(beta, 0.2, 0.9))

    residuals = log_i - (-beta_clamped * log_d)
    log_alpha = float(np.quantile(residuals, quantile))
    alpha = float(10.0 ** log_alpha)

    # Also compute critical (50th percentile / median) upper trigger envelope
    log_alpha_crit = float(np.quantile(residuals, 0.50))
    alpha_crit = float(10.0 ** log_alpha_crit)

    above = int(np.sum(i_arr >= alpha * (d_arr ** (-beta_clamped))))
    hit_rate = float(above / len(points)) if points else 0.0

    # Also evaluate Caine (1980) reference curve: I = 14.82 * D^(-0.39)
    caine_alpha, caine_beta = 14.82, 0.39

    curve_durations = [12, 24, 48, 72, 96, 120, 168]
    curve_points = [
        {
            "duration_h": d,
            "chamoli_threshold_mm_h": round(alpha * (d ** (-beta_clamped)), 3),
            "chamoli_critical_mm_h": round(alpha_crit * (d ** (-beta_clamped)), 3),
            "chamoli_cumulative_mm": round(alpha * (d ** (1.0 - beta_clamped)), 2),
            "caine_1980_mm_h": round(caine_alpha * (d ** (-caine_beta)), 3),
        }
        for d in curve_durations
    ]

    return {
        "alpha": round(alpha, 3),
        "alpha_critical": round(alpha_crit, 3),
        "beta": round(beta_clamped, 3),
        "raw_ols_beta": round(beta, 3),
        "quantile": quantile,
        "formula": f"I = {alpha:.2f} * D^(-{beta_clamped:.2f})",
        "critical_formula": f"I = {alpha_crit:.2f} * D^(-{beta_clamped:.2f})",
        "caine_1980_formula": f"I = {caine_alpha:.2f} * D^(-{caine_beta:.2f})",
        "event_point_count": len(points),
        "points_above_threshold": above,
        "recall_at_threshold": round(hit_rate, 3),
        "curve": curve_points,
    }


def main() -> None:
    events = load_dated_gsi_events()
    print(f"Exact-dated Chamoli GSI events found: {len(events)}")
    years_needed = sorted({d.year for d in events["event_date"]})
    print(f"Years needed: {years_needed}")

    rain_by_date, source_desc = load_daily_rainfall(years_needed)

    event_rows: list[dict[str, Any]] = []
    id_points: list[dict[str, Any]] = []

    # Deduplicate by unique event date to avoid over-weighting multi-slide reporting days
    unique_dates = sorted(events["event_date"].unique())
    date_counts = events["event_date"].value_counts().to_dict()

    for ev_date in unique_dates:
        row: dict[str, Any] = {
            "event_date": ev_date.isoformat(),
            "slide_count": int(date_counts[ev_date]),
            "source": "local_2025" if ev_date.year == 2025 else "open_meteo_era5",
        }
        has_rain = False
        for d_days in DURATION_DAYS:
            total = 0.0
            found_all = True
            for k in range(d_days):
                key = (ev_date - timedelta(days=k)).isoformat()
                if key not in rain_by_date:
                    found_all = False
                    break
                total += rain_by_date[key]
            if found_all:
                dur_h = d_days * 24
                intensity = total / dur_h
                row[f"cum_{d_days}d_mm"] = round(total, 2)
                row[f"int_{dur_h}h_mm_h"] = round(intensity, 4)
                if total >= 10.0:
                    has_rain = True
                    id_points.append(
                        {
                            "date": ev_date.isoformat(),
                            "slide_count": int(date_counts[ev_date]),
                            "duration_h": dur_h,
                            "cumulative_mm": round(total, 2),
                            "intensity_mm_h": round(intensity, 4),
                            "source": row["source"],
                        }
                    )
            else:
                row[f"cum_{d_days}d_mm"] = None
                row[f"int_{dur_h}h_mm_h"] = None
        row["has_rainfall_signal"] = has_rain
        event_rows.append(row)

    EVENTS_CSV_PATH.parent.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(event_rows).to_csv(EVENTS_CSV_PATH, index=False)
    print(f"Saved event rainfall table: {EVENTS_CSV_PATH} ({len(event_rows)} unique dates)")

    if len(id_points) < 5:
        raise RuntimeError(f"Insufficient rainfall-linked GSI event points ({len(id_points)}) to fit I-D curve.")

    fit = fit_id_threshold(id_points, quantile=0.20)

    # Derive 24h / 72h / 168h cumulative trigger thresholds directly from the fitted curves
    a, ac, b = fit["alpha"], fit["alpha_critical"], fit["beta"]
    thresholds_mm = {
        "rain_1d_mm": round(a * (24 ** (1.0 - b)), 2),
        "rain_3d_mm": round(a * (72 ** (1.0 - b)), 2),
        "rain_7d_mm": round(a * (168 ** (1.0 - b)), 2),
        "critical_1d_mm": round(ac * (24 ** (1.0 - b)), 2),
        "critical_3d_mm": round(ac * (72 ** (1.0 - b)), 2),
        "critical_7d_mm": round(ac * (168 ** (1.0 - b)), 2),
    }

    output = {
        "study_area": "Chamoli district, Uttarakhand",
        "method": "Power-law I = alpha * D^(-beta), 20th-percentile watch & 50th-percentile critical envelopes (log-log)",
        "sources": source_desc,
        "dated_gsi_records": int(len(events)),
        "unique_event_dates": int(len(unique_dates)),
        "wet_event_dates": int(sum(1 for r in event_rows if r["has_rainfall_signal"])),
        "thresholds_mm": thresholds_mm,
        **fit,
        "events": id_points,
        "disclaimer": (
            "Empirical threshold derived from daily district-level rainfall paired with exact-dated "
            "GSI records (reporting dates may lag failure onset). Treat as a provisional operational trigger."
        ),
    }

    OUT_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON_PATH.write_text(json.dumps(output, indent=2), encoding="utf-8")
    print(f"Saved I-D curve JSON: {OUT_JSON_PATH}")
    print(f"Fitted formula: {output['formula']} (recall={output['recall_at_threshold']})")
    print(f"Cumulative trigger thresholds (mm): {thresholds_mm}")


if __name__ == "__main__":
    main()
