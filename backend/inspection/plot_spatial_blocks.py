import geopandas as gpd
import matplotlib.pyplot as plt
from shapely.geometry import box
import pandas as pd
import numpy as np

pos = gpd.read_file(
    "data/processed/GSI_Landslide_Positive_Candidates.gpkg"
).to_crs("EPSG:32644")

bg = gpd.read_file(
    "data/processed/GSI_Landslide_Background_Samples.gpkg"
).to_crs("EPSG:32644")

pos["label"] = "Positive"
bg["label"] = "Background"

data = pd.concat([pos, bg], ignore_index=True)

data["block_x"] = np.floor(data.geometry.x / 25000).astype(int)
data["block_y"] = np.floor(data.geometry.y / 25000).astype(int)

fig, ax = plt.subplots(figsize=(12, 10))

for (bx, by), group in data.groupby(["block_x", "block_y"]):
    x = bx * 25000
    y = by * 25000

    ax.add_patch(plt.Rectangle(
        (x, y), 25000, 25000,
        fill=False, edgecolor="gray", linewidth=0.8
    ))

    ax.text(x + 12500, y + 12500,
            str(len(group)), ha="center", va="center",
            fontsize=9)

for label, color in [
    ("Positive", "red"),
    ("Background", "blue")
]:
    subset = data[data["label"] == label]
    ax.scatter(
        subset.geometry.x,
        subset.geometry.y,
        s=8,
        c=color,
        label=label,
        alpha=0.65
    )

ax.set_title("Chamoli Landslide Samples — 25 km Spatial Blocks")
ax.set_xlabel("Easting (m)")
ax.set_ylabel("Northing (m)")
ax.legend()
ax.set_aspect("equal")
plt.tight_layout()
plt.savefig("data/processed/Spatial_Block_Distribution.png", dpi=200)
plt.show()
