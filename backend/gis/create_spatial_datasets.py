import os
import geopandas as gpd
import numpy as np
import pandas as pd
from shapely.geometry import box
from shapely.ops import unary_union

POSITIVE_PATH = "data/processed/GSI_Landslide_Positive_Candidates.gpkg"
BACKGROUND_PATH = "data/processed/GSI_Landslide_Background_Samples.gpkg"

OUTPUTS = {
    "train": "data/processed/Landslide_Training_Dataset.gpkg",
    "test": "data/processed/Landslide_Testing_Dataset.gpkg",
    "purged": "data/processed/Landslide_Purged_Samples_Audit.gpkg"
}

# Prevent accidental overwriting
for path in OUTPUTS.values():
    if os.path.exists(path):
        raise FileExistsError(f"Output already exists: {path}")

pos = gpd.read_file(POSITIVE_PATH).to_crs("EPSG:32644")
bg = gpd.read_file(BACKGROUND_PATH).to_crs("EPSG:32644")

pos["label"] = 1
pos["sample_type"] = "positive"

bg["label"] = 0
bg["sample_type"] = "background"

data = gpd.GeoDataFrame(
    pd.concat([pos, bg], ignore_index=True),
    geometry="geometry",
    crs="EPSG:32644"
)

# Assign 25 km spatial blocks
data["block_x"] = np.floor(
    data.geometry.x / 25000
).astype(int)

data["block_y"] = np.floor(
    data.geometry.y / 25000
).astype(int)

# Fixed test blocks
test_blocks = [(14, 133), (14, 134), (14, 135)]

test_mask = [
    (x, y) in test_blocks
    for x, y in zip(data.block_x, data.block_y)
]

test = data[test_mask].copy()
train_candidates = data[~np.array(test_mask)].copy()

# Construct actual test-region polygon
polygons = [
    box(x * 25000, y * 25000,
        (x + 1) * 25000, (y + 1) * 25000)
    for x, y in test_blocks
]

test_region = unary_union(polygons)

# Purge training points within 5 km of test region
distances = train_candidates.geometry.distance(test_region)

train = train_candidates[distances > 5000].copy()
purged = train_candidates[distances <= 5000].copy()

# Save separate datasets
train.to_file(OUTPUTS["train"], driver="GPKG")
test.to_file(OUTPUTS["test"], driver="GPKG")
purged.to_file(OUTPUTS["purged"], driver="GPKG")

# Final report
for name, dataset in [
    ("TRAINING", train),
    ("TESTING", test),
    ("PURGED", purged)
]:
    print(f"\n{name}")
    print("Total:", len(dataset))
    print("Positive:", int((dataset.label == 1).sum()))
    print("Background:", int((dataset.label == 0).sum()))

print("\nMinimum training-to-test-region distance:",
      round(train.geometry.distance(test_region).min(), 2), "m")

print("\nDATASETS SAVED")
for path in OUTPUTS.values():
    print(path)