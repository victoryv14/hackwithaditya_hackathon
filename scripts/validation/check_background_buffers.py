import geopandas as gpd
import rasterio
import numpy as np
from rasterio.features import rasterize

positive_path = "data/processed/GSI_Landslide_Positive_Candidates.gpkg"

rasters = [
    "data/raw/dem/Chamoli_DEM_UTM_32644.tif",
    "data/raw/dem/Chamoli_Slope.tif",
    "data/raw/dem/Chamoli_Aspect.tif",
    "data/processed/Chamoli_Lithology_Aligned_32644.tif",
    "data/processed/Chamoli_LandCover_Aligned_32644.tif",
    "data/processed/Chamoli_Distance_To_Drainage_32644.tif"
]

positive = gpd.read_file(positive_path).to_crs("EPSG:32644")

with rasterio.open(rasters[0]) as ref:
    common_valid = np.ones((ref.height, ref.width), dtype=bool)
    transform = ref.transform
    profile = ref.profile

for path in rasters:
    with rasterio.open(path) as src:
        if (src.crs != profile["crs"] or
            src.shape != common_valid.shape or
            src.transform != transform):
            raise ValueError(f"Grid mismatch: {path}")
        common_valid &= src.read_masks(1) > 0

print("Positive points:", len(positive))
print("Common valid pixels:", int(common_valid.sum()))

for buffer_m in [250, 500, 1000]:
    buffered = positive.geometry.buffer(buffer_m)
    excluded = rasterize(
        [(geom, 1) for geom in buffered],
        out_shape=common_valid.shape,
        transform=transform,
        fill=0,
        dtype="uint8"
    ).astype(bool)

    eligible = common_valid & ~excluded
    count = int(eligible.sum())

    print(f"\nBuffer: {buffer_m} m")
    print("Excluded valid pixels:", int((common_valid & excluded).sum()))
    print("Eligible background pixels:", count)
    print("Eligible area (km2):", round(count * abs(transform.a * transform.e) / 1_000_000, 2))


