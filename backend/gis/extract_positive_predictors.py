
import geopandas as gpd
import rasterio
import numpy as np

positive_path = "data/processed/GSI_Landslide_Positive_Candidates.gpkg"
output_path = "data/processed/GSI_Landslide_Positive_Candidates_With_Predictors.gpkg"

rasters = {
    "elevation_m": "data/raw/dem/Chamoli_DEM_UTM_32644.tif",
    "slope_deg": "data/raw/dem/Chamoli_Slope.tif",
    "aspect_deg": "data/raw/dem/Chamoli_Aspect.tif",
    "lithology_id": "data/processed/Chamoli_Lithology_Aligned_32644.tif",
    "landcover_code": "data/processed/Chamoli_LandCover_Aligned_32644.tif",
    "drainage_dist_m": "data/processed/Chamoli_Distance_To_Drainage_32644.tif",
}

gdf = gpd.read_file(positive_path).to_crs("EPSG:32644")

if len(gdf) != 673:
    raise ValueError(f"Expected 673 positive points, found {len(gdf)}")

for column, path in rasters.items():
    with rasterio.open(path) as src:
        if src.crs.to_epsg() != 32644:
            raise ValueError(f"Wrong CRS: {path}")

        if src.shape != (4442, 3470):
            raise ValueError(f"Wrong dimensions: {path}")

        values = np.array([value[0] for value in src.sample([(point.x, point.y) for point in gdf.geometry])],dtype=np.float64)
        nodata = src.nodata
        if nodata is not None:
            values[values == nodata] = np.nan

        gdf[column] = values

print("VALIDATION")
for column in rasters:
    print(column, "valid:", gdf[column].notna().sum(),
          "missing:", gdf[column].isna().sum())

missing = gdf[list(rasters)].isna().any(axis=1)
print("Complete samples:", int((~missing).sum()))
print("Incomplete samples:", int(missing.sum()))

if missing.any():
    raise ValueError(
        "Some positive points have missing predictors. "
        "Do not save or train until investigated."
    )

gdf.to_file(output_path, driver="GPKG")
print("\nSAVED:", output_path)

