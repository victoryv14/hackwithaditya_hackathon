
import numpy as np
import rasterio
import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap, BoundaryNorm
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

INPUT = ROOT / "data/processed/Chamoli_Landslide_Susceptibility.tif"
OUTPUT = ROOT / "data/processed/Chamoli_Susceptibility_Map.png"

colors = [
    "#2ca25f",  # Very Low
    "#a1d99b",  # Low
    "#ffffb2",  # Moderate
    "#fecc5c",  # High
    "#e31a1c",  # Very High
]

labels = [
    "Very Low",
    "Low",
    "Moderate",
    "High",
    "Very High",
]

cmap = ListedColormap(colors)
cmap.set_bad("white")

norm = BoundaryNorm(
    [0, 0.2, 0.4, 0.6, 0.8, 1.0],
    cmap.N
)

with rasterio.open(INPUT) as src:
    data = src.read(1).astype("float32")
    data[data == src.nodata] = np.nan

    fig, ax = plt.subplots(figsize=(10, 12))

    image = ax.imshow(
        data,
        cmap=cmap,
        norm=norm,
        interpolation="nearest"
    )

    colorbar = fig.colorbar(
        image,
        ax=ax,
        ticks=[0.1, 0.3, 0.5, 0.7, 0.9],
        shrink=0.75
    )

    colorbar.ax.set_yticklabels(labels)
    colorbar.set_label("Random Forest Susceptibility Score")

    ax.set_title(
        "Chamoli District – Landslide Susceptibility",
        fontsize=14,
        fontweight="bold"
    )

    ax.set_xlabel("Easting (raster columns)")
    ax.set_ylabel("Northing (raster rows)")
    ax.set_aspect("equal")

    plt.tight_layout()
    plt.savefig(OUTPUT, dpi=250, bbox_inches="tight")
    plt.close()

print("MAP CREATED:", OUTPUT)
