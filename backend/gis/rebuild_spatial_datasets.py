
import geopandas as gpd
import pandas as pd
import numpy as np
from shapely.geometry import box
from shapely.ops import unary_union

pos = gpd.read_file(
    "data/processed/GSI_Landslide_Positive_Candidates_With_Predictors.gpkg"
)
bg = gpd.read_file(
    "data/processed/GSI_Landslide_Background_Samples.gpkg"
)

pos = pos.to_crs("EPSG:32644")
bg = bg.to_crs("EPSG:32644")

features = [
    "elevation_m", "slope_deg", "aspect_deg",
    "lithology_id", "landcover_code", "drainage_dist_m"
]

for name, data in [("Positive", pos), ("Background", bg)]:
    if data[features].isna().any().any():
        raise ValueError(f"{name} dataset contains missing predictors")

pos["label"] = 1
pos["sample_type"] = "positive"
bg["label"] = 0
bg["sample_type"] = "background"

data = gpd.GeoDataFrame(
    pd.concat([pos, bg], ignore_index=True),
    geometry="geometry",
    crs="EPSG:32644"
)

data["block_x"] = np.floor(data.geometry.x / 25000).astype(int)
data["block_y"] = np.floor(data.geometry.y / 25000).astype(int)

test_blocks = [(14, 133), (14, 134), (14, 135)]

test_mask = [
    (x, y) in test_blocks
    for x, y in zip(data.block_x, data.block_y)
]

test = data[test_mask].copy()
candidates = data[~np.array(test_mask)].copy()

polygons = [
    box(x * 25000, y * 25000,
        (x + 1) * 25000, (y + 1) * 25000)
    for x, y in test_blocks
]
test_region = unary_union(polygons)

distances = candidates.geometry.distance(test_region)
train = candidates[distances > 5000].copy()
purged = candidates[distances <= 5000].copy()

expected = {
    "train": (768, 309, 459),
    "test": (409, 264, 145),
    "purged": (169, 100, 69)
}

datasets = {
    "train": train,
    "test": test,
    "purged": purged
}

for name, d in datasets.items():
    actual = (
        len(d),
        int((d.label == 1).sum()),
        int((d.label == 0).sum())
    )
    print(name.upper(), actual)

    if actual != expected[name]:
        raise ValueError(f"{name} counts differ from expected: {actual}")

    if d[features].isna().any().any():
        raise ValueError(f"{name} contains missing predictors")

outputs = {
    "train": "data/processed/Landslide_Training_Corrected.gpkg",
    "test": "data/processed/Landslide_Testing_Corrected.gpkg",
    "purged": "data/processed/Landslide_Purged_Corrected.gpkg"
}

for name, path in outputs.items():
    datasets[name].to_file(path, driver="GPKG")
    print("SAVED:", path)

print(
    "Minimum training-to-test-region distance:",
    round(train.geometry.distance(test_region).min(), 2),
    "m"
)
print("All corrected datasets validated.")
