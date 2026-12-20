import os
import numpy as np
import geopandas as gpd
import rasterio
from rasterio.features import rasterize
from shapely.geometry import Point

# ---------------- CONFIGURATION ----------------

POSITIVE_PATH = "data/processed/GSI_Landslide_Positive_Candidates.gpkg"
OUTPUT_PATH = "data/processed/GSI_Landslide_Background_Samples.gpkg"

BUFFER_M = 500
GRID_SIZE_M = 5000
SAMPLE_COUNT = 673
RANDOM_SEED = 42

RASTERS = {
    "elevation_m": "data/raw/dem/Chamoli_DEM_UTM_32644.tif",
    "slope_deg": "data/raw/dem/Chamoli_Slope.tif",
    "aspect_deg": "data/raw/dem/Chamoli_Aspect.tif",
    "lithology_id": "data/processed/Chamoli_Lithology_Aligned_32644.tif",
    "landcover_code": "data/processed/Chamoli_LandCover_Aligned_32644.tif",
    "drainage_dist_m": "data/processed/Chamoli_Distance_To_Drainage_32644.tif"
}

# ---------------- CHECK INPUTS ----------------

if os.path.exists(OUTPUT_PATH):
    raise FileExistsError(
        f"{OUTPUT_PATH} already exists. Do not overwrite it."
    )

positive = gpd.read_file(POSITIVE_PATH)

if positive.crs is None:
    raise ValueError("Positive candidate layer has no CRS.")

with rasterio.open(RASTERS["elevation_m"]) as ref:
    height, width = ref.height, ref.width
    transform = ref.transform
    crs = ref.crs
    resolution = abs(transform.a)

positive = positive.to_crs(crs)

print("Positive points:", len(positive))
print("Reference CRS:", crs)
print("Pixel size:", resolution)

# ---------------- COMMON VALID PIXELS ----------------

common_valid = np.ones((height, width), dtype=bool)

for name, path in RASTERS.items():
    with rasterio.open(path) as src:
        if (
            src.crs != crs
            or src.height != height
            or src.width != width
            or src.transform != transform
        ):
            raise ValueError(f"Raster grid mismatch: {name}")

        common_valid &= src.read_masks(1) > 0

print("Common valid pixels:", int(common_valid.sum()))

# ---------------- EXCLUDE POSITIVE BUFFER AREAS ----------------

buffered_points = positive.geometry.buffer(BUFFER_M)

excluded = rasterize(
    [(geom, 1) for geom in buffered_points],
    out_shape=(height, width),
    transform=transform,
    fill=0,
    dtype="uint8"
).astype(bool)

eligible = common_valid & ~excluded

print("Eligible pixels after 500 m buffer:", int(eligible.sum()))

# ---------------- SPATIAL GRID STRATIFICATION ----------------

flat = np.flatnonzero(eligible)

if len(flat) < SAMPLE_COUNT:
    raise ValueError("Not enough eligible pixels.")

rows = flat // width
cols = flat % width

grid_rows = np.floor(rows * resolution / GRID_SIZE_M).astype(np.int32)
grid_cols = np.floor(cols * resolution / GRID_SIZE_M).astype(np.int32)

number_grid_cols = int(np.ceil(width * resolution / GRID_SIZE_M))
cell_ids = grid_rows * number_grid_cols + grid_cols

unique_cells, inverse = np.unique(cell_ids, return_inverse=True)

print("Occupied 5 km grid cells:", len(unique_cells))

# Randomize candidates within each grid cell
rng = np.random.default_rng(RANDOM_SEED)
random_values = rng.random(len(flat))

order = np.lexsort((random_values, inverse))
sorted_groups = inverse[order]

starts = np.r_[0, np.flatnonzero(np.diff(sorted_groups)) + 1]
ends = np.r_[starts[1:], len(order)]

# Select one point per cell per round
selected = []

for depth in range(int(np.max(ends - starts))):
    for start, end in zip(starts, ends):
        position = start + depth

        if position < end:
            selected.append(flat[order[position]])

        if len(selected) == SAMPLE_COUNT:
            break

    if len(selected) == SAMPLE_COUNT:
        break

if len(selected) != SAMPLE_COUNT:
    raise ValueError("Could not generate the requested sample count.")

selected = np.asarray(selected, dtype=np.int64)

sample_rows = selected // width
sample_cols = selected % width

# ---------------- EXTRACT PREDICTOR VALUES ----------------

data = {}

for name, path in RASTERS.items():
    with rasterio.open(path) as src:
        band = src.read(1)
        data[name] = band[sample_rows, sample_cols]

# ---------------- CREATE BACKGROUND POINTS ----------------

xs, ys = rasterio.transform.xy(
    transform,
    sample_rows,
    sample_cols,
    offset="center"
)

grid_ids = (
    np.floor(sample_rows * resolution / GRID_SIZE_M).astype(int)
    * number_grid_cols
    + np.floor(sample_cols * resolution / GRID_SIZE_M).astype(int)
)

result = gpd.GeoDataFrame(
    {
        "sample_id": [f"BG_{i:04d}" for i in range(1, SAMPLE_COUNT + 1)],
        "label": 0,
        "sample_type": "background",
        "grid_id": grid_ids,
        **data
    },
    geometry=[Point(x, y) for x, y in zip(xs, ys)],
    crs=crs
)

# ---------------- SAVE ----------------

result.to_file(OUTPUT_PATH, driver="GPKG")

print("\nBACKGROUND SAMPLES CREATED")
print("Output:", OUTPUT_PATH)
print("Samples:", len(result))
print("Unique grid cells:", result["grid_id"].nunique())
print("CRS:", result.crs)
print("Missing values:", int(result.isna().sum().sum()))