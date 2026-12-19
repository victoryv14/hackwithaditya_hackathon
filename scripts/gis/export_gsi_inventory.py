"""Export the 674 Chamoli GSI historical landslide points to EPSG:4326 GeoJSON for Leaflet.

Reads:
    - data/processed/GSI_Landslide_Inventory_Inside_Chamoli.gpkg

Writes:
    - public/data/gsi_inventory_chamoli.geojson
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import geopandas as gpd
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
IN_PATH = ROOT / "data" / "processed" / "GSI_Landslide_Inventory_Inside_Chamoli.gpkg"
OUT_PATH = ROOT / "public" / "data" / "gsi_inventory_chamoli.geojson"


def clean_value(val: Any) -> Any:
    if val is None or (isinstance(val, float) and pd.isna(val)) or pd.isna(val):
        return None
    if isinstance(val, (int, float, bool, str)):
        return val
    return str(val)


def main() -> None:
    gdf = gpd.read_file(IN_PATH).to_crs("EPSG:4326")
    prop_cols = [c for c in gdf.columns if c != "geometry"]

    features = []
    for _, row in gdf.iterrows():
        geom = row.geometry
        if geom is None or geom.is_empty:
            continue
        pt = geom.centroid if geom.geom_type != "Point" else geom
        props = {c: clean_value(row[c]) for c in prop_cols[:10]}
        props["lat"] = round(float(pt.y), 5)
        props["lng"] = round(float(pt.x), 5)
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [float(pt.x), float(pt.y)]},
                "properties": props,
            }
        )

    payload = {
        "type": "FeatureCollection",
        "count": len(features),
        "features": features,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload), encoding="utf-8")
    print(f"Exported {len(features)} GSI inventory points -> {OUT_PATH}")
    print(f"Properties included: {prop_cols[:10]}")


if __name__ == "__main__":
    main()
