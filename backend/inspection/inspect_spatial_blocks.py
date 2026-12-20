import geopandas as gpd
import numpy as np
import pandas as pd

pos = gpd.read_file(
    "data/processed/GSI_Landslide_Positive_Candidates.gpkg"
).to_crs("EPSG:32644")

bg = gpd.read_file(
    "data/processed/GSI_Landslide_Background_Samples.gpkg"
).to_crs("EPSG:32644")

def count_blocks(gdf, label):
    df = pd.DataFrame({
        "x": gdf.geometry.x,
        "y": gdf.geometry.y
    })

    df["block_x"] = np.floor(df["x"] / 25000).astype(int)
    df["block_y"] = np.floor(df["y"] / 25000).astype(int)

    return (
        df.groupby(["block_x", "block_y"])
        .size()
        .rename(label)
    )

result = pd.concat([
    count_blocks(pos, "positive"),
    count_blocks(bg, "background")
], axis=1).fillna(0).astype(int)

result["total"] = result["positive"] + result["background"]

print(result.to_string())
print("\nTotal positive:", result["positive"].sum())
print("Total background:", result["background"].sum())
print("Total blocks:", len(result))