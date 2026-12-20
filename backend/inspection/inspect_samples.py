import geopandas as gpd

files = [
    "data/processed/GSI_Landslide_Positive_Candidates.gpkg",
    "data/processed/GSI_Landslide_Background_Samples.gpkg"
]

cols = [
    "elevation_m",
    "slope_deg",
    "aspect_deg",
    "lithology_id",
    "landcover_code",
    "drainage_dist_m"
]

for file in files:
    d = gpd.read_file(file)

    print("\nFILE:", file)
    print("Rows:", len(d))
    print("Columns:", d.columns.tolist())

    available = [c for c in cols if c in d.columns]

    if available:
        print("\nValid predictor values:")
        print(d[available].notna().sum())

        print("\nMissing predictor values:")
        print(d[available].isna().sum())
    else:
        print("No predictor columns found.")