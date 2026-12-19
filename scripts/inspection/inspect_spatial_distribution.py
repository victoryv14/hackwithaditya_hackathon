import geopandas as gpd
import pandas as pd
import numpy as np

pos = gpd.read_file(
    "data/processed/GSI_Landslide_Positive_Candidates.gpkg"
).to_crs("EPSG:32644")

bg = gpd.read_file(
    "data/processed/GSI_Landslide_Background_Samples.gpkg"
).to_crs("EPSG:32644")

def prepare(gdf, label):
    df = pd.DataFrame({
        "x": gdf.geometry.x,
        "y": gdf.geometry.y,
        "label": label
    })

    # 25 km spatial blocks
    df["block_x"] = np.floor(df["x"] / 25000).astype(int)
    df["block_y"] = np.floor(df["y"] / 25000).astype(int)

    return df

data = pd.concat([
    prepare(pos, 1),
    prepare(bg, 0)
], ignore_index=True)

summary = (
    data.groupby(["block_x", "block_y", "label"])
    .size()
    .unstack(fill_value=0)
    .rename(columns={0: "background", 1: "positive"})
)

for col in ["background", "positive"]:
    if col not in summary:
        summary[col] = 0

summary["total"] = summary["background"] + summary["positive"]

print("Total spatial blocks:", len(summary))
print("\nSamples per 25 km block:")
print(summary.sort_values("total", ascending=False).to_string())

print("\nOverall samples:")
print("Positive:", int((data.label == 1).sum()))
print("Background:", int((data.label == 0).sum()))