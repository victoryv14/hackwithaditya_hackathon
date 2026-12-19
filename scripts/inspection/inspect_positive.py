import geopandas as gpd

path = "data/processed/GSI_Landslide_Positive_Candidates.gpkg"

d = gpd.read_file(path)

print("Rows:", len(d))
print("Columns:", d.columns.tolist())

cols = [
    "elevation_m", "slope_deg", "aspect_deg",
    "lithology_id", "landcover_code", "drainage_dist_m"
]

print("\nPredictor columns present:")
print([c for c in cols if c in d.columns])

print("\nMissing values:")
print(d[[c for c in cols if c in d.columns]].isna().sum())