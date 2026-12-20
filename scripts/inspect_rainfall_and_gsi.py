"""Inspect Chamoli 2025 rainfall data, export processed CSV/JSON, and audit GSI date columns."""

import importlib.util
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    print("=== 1. RAINFALL EDA ===")
    rf_path = ROOT / "data" / "raw" / "rainfall" / "chamoli_daily_mean_rainfall.csv.xlsx"
    df = pd.read_excel(rf_path)
    df["date"] = pd.to_datetime(df["TIME"])
    df = df.sort_values("date").reset_index(drop=True)
    print("Shape:", df.shape)
    print("Range:", df["date"].min().date(), "to", df["date"].max().date())
    print("Nulls:\n", df[["TIME", "rainfall_mm_mean"]].isna().sum())
    stats = df["rainfall_mm_mean"].describe(percentiles=[0.5, 0.75, 0.9, 0.95, 0.99])
    print("\nSummary (mm/day):\n", stats)
    print("\nTop 10 wettest days:")
    top = df.nlargest(10, "rainfall_mm_mean")[["date", "rainfall_mm_mean"]]
    print(top.to_string(index=False))

    print("\n=== 2. EXPORT CSV & JSON ===")
    rain = pd.to_numeric(df["rainfall_mm_mean"], errors="coerce").fillna(0.0)
    out = pd.DataFrame(
        {
            "date": df["date"].dt.strftime("%Y-%m-%d"),
            "rain_1d_mm": rain.round(2),
        }
    )
    out["rain_3d_mm"] = out["rain_1d_mm"].rolling(3, min_periods=1).sum().round(2)
    out["rain_7d_mm"] = out["rain_1d_mm"].rolling(7, min_periods=1).sum().round(2)

    csv_path = ROOT / "data" / "processed" / "chamoli_rainfall_2025.csv"
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(csv_path, index=False)

    meta = {
        "source": "chamoli_daily_mean_rainfall.csv.xlsx",
        "spatial_scope": "Chamoli district daily mean",
        "unit": "mm",
        "rows": int(len(out)),
        "date_min": str(out["date"].min()),
        "date_max": str(out["date"].max()),
        "max_1d_mm": float(out["rain_1d_mm"].max()),
        "max_3d_mm": float(out["rain_3d_mm"].max()),
        "max_7d_mm": float(out["rain_7d_mm"].max()),
        "note": "Provisional district-mean time series; not I-D calibrated.",
        "series": out.to_dict(orient="records"),
    }
    json_path = ROOT / "public" / "data" / "chamoli_rainfall_2025.json"
    json_path.parent.mkdir(parents=True, exist_ok=True)
    json_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Saved {csv_path.name} and {json_path.name}: {len(out)} days")

    print("\n=== 3. GSI DATE/TRIGGER COLUMNS ===")
    gsi_path = (
        ROOT / "data" / "raw" / "landslide_inventory" / "GSI_Landslide_Inventory_2026-12-18.xlsx"
    )
    gsi = pd.read_excel(gsi_path)
    print("GSI shape:", gsi.shape)
    print("Columns:", list(gsi.columns))
    keys = ("date", "year", "month", "time", "trigger", "rain", "event")
    dcols = [c for c in gsi.columns if any(k in str(c).lower() for k in keys)]
    print("Date/trigger cols:", dcols)
    if dcols:
        print(gsi[dcols].head(10).to_string())

    print("\n=== 4. PYTHON PACKAGES ===")
    pkgs = ["pytest", "pytest_cov", "openpyxl", "requests", "bcrypt", "jwt"]
    missing = [p for p in pkgs if importlib.util.find_spec(p) is None]
    print("Missing:", missing if missing else "NONE")


if __name__ == "__main__":
    main()
