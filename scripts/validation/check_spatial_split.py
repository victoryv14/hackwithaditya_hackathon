import geopandas as gpd
import pandas as pd
import numpy as np
from shapely.geometry import box
from shapely.ops import unary_union

pos = gpd.read_file(
    "data/processed/GSI_Landslide_Positive_Candidates.gpkg"
).to_crs("EPSG:32644")

bg = gpd.read_file(
    "data/processed/GSI_Landslide_Background_Samples.gpkg"
).to_crs("EPSG:32644")

def prepare(gdf, label):
    return gpd.GeoDataFrame({
        "label": label,
        "block_x": np.floor(gdf.geometry.x / 25000).astype(int),
        "block_y": np.floor(gdf.geometry.y / 25000).astype(int)
    }, geometry=gdf.geometry, crs="EPSG:32644")

data = pd.concat([
    prepare(pos, 1),
    prepare(bg, 0)
], ignore_index=True)

data = gpd.GeoDataFrame(data, geometry="geometry", crs="EPSG:32644")

test_blocks = [(14, 133), (14, 134), (14, 135)]

test_mask = data.apply(
    lambda r: (r.block_x, r.block_y) in test_blocks,
    axis=1
)

test = data[test_mask].copy()
train_candidates = data[~test_mask].copy()

# Build the actual test-region polygon
region_polygons = [
    box(x * 25000, y * 25000,
        (x + 1) * 25000, (y + 1) * 25000)
    for x, y in test_blocks
]

test_region = unary_union(region_polygons)

# Purge training points within 5 km of the test-region boundary
distances = train_candidates.geometry.distance(test_region)

train = train_candidates[distances > 5000].copy()
purged = train_candidates[distances <= 5000].copy()

def report(name, df):
    print(f"\n{name}")
    print("Total:", len(df))
    print("Positive:", int((df.label == 1).sum()))
    print("Background:", int((df.label == 0).sum()))

report("TEST SET", test)
report("TRAIN SET AFTER REGION PURGE", train)
report("PURGED SAMPLES", purged)

if len(train):
    print(
        "\nMinimum training distance from test region (m):",
        round(train.geometry.distance(test_region).min(), 2)
    )