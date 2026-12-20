"""Export grouped Random Forest feature importances from the trained model to JSON for the frontend.

Does NOT retrain or touch the held-out test set.

Reads:
    - data/processed/landslide_random_forest.joblib

Writes:
    - public/data/rf_feature_importance.json
"""

from __future__ import annotations

import json
from pathlib import Path

import joblib

ROOT = Path(__file__).resolve().parents[2]
MODEL_PATH = ROOT / "data" / "processed" / "landslide_random_forest.joblib"
OUT_PATH = ROOT / "public" / "data" / "rf_feature_importance.json"

LABELS = {
    "elevation_m": "Elevation",
    "slope_deg": "Slope angle",
    "drainage_dist_m": "Distance to drainage",
    "aspect": "Slope aspect (sin + cos)",
    "lithology_id": "Lithology (47 mapped classes)",
    "landcover_code": "Land cover (ESA WorldCover)",
}


def group_feature_name(raw_name: str) -> str:
    """Map sklearn ColumnTransformer feature names back to the 6 base terrain predictors."""
    if raw_name.startswith("numeric__"):
        name = raw_name.removeprefix("numeric__")
        if name in ("aspect_sin", "aspect_cos"):
            return "aspect"
        return name
    if raw_name.startswith("categorical__lithology_id_"):
        return "lithology_id"
    if raw_name.startswith("categorical__landcover_code_"):
        return "landcover_code"
    return raw_name


def main() -> None:
    model = joblib.load(MODEL_PATH)
    preprocessor = model.named_steps["preprocessor"]
    classifier = model.named_steps["classifier"]

    names = preprocessor.get_feature_names_out()
    importances = classifier.feature_importances_

    grouped: dict[str, float] = {}
    for raw_name, imp in zip(names, importances):
        key = group_feature_name(str(raw_name))
        grouped[key] = grouped.get(key, 0.0) + float(imp)

    total = sum(grouped.values())
    factors = [
        {
            "key": k,
            "label": LABELS.get(k, k),
            "importance": round(v, 5),
            "percent": round((v / total) * 100.0, 2) if total > 0 else 0.0,
        }
        for k, v in sorted(grouped.items(), key=lambda kv: kv[1], reverse=True)
    ]

    payload = {
        "model": "Random Forest (300 trees, balanced class weights)",
        "spatial_test_roc_auc": 0.8979,
        "method": "Mean decrease in impurity (Gini), aggregated across one-hot & circular features",
        "total_importance": round(total, 6),
        "factors": factors,
        "note": "Global model importance reflects training split structure and does not imply causation. Inventory bias and unverified background samples apply.",
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    print(f"Exported {len(factors)} grouped factors -> {OUT_PATH}")
    print(f"Total importance sum: {total:.6f}")
    for f in factors:
        print(f"  {f['label']:<32} {f['percent']:6.2f}%  ({f['importance']:.5f})")


if __name__ == "__main__":
    main()
