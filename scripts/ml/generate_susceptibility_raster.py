
import numpy as np
import pandas as pd
import rasterio
import joblib

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

MODEL_PATH = ROOT / "data/processed/landslide_random_forest.joblib"
OUTPUT_PATH = ROOT / "data/processed/Chamoli_Landslide_Susceptibility.tif"

RASTERS = {
    "elevation_m": ROOT / "data/raw/dem/Chamoli_DEM_UTM_32644.tif",
    "slope_deg": ROOT / "data/raw/dem/Chamoli_Slope.tif",
    "aspect_deg": ROOT / "data/raw/dem/Chamoli_Aspect.tif",
    "lithology_id": ROOT / "data/processed/Chamoli_Lithology_Aligned_32644.tif",
    "landcover_code": ROOT / "data/processed/Chamoli_LandCover_Aligned_32644.tif",
    "drainage_dist_m": ROOT / "data/processed/Chamoli_Distance_To_Drainage_32644.tif",
}

NODATA = -9999.0


def main():
    model = joblib.load(MODEL_PATH)

    classes = model.named_steps["classifier"].classes_
    positive_index = np.where(classes == 1)[0][0]

    print("Model loaded.")
    print("Landslide class:", classes[positive_index])

    with rasterio.open(RASTERS["elevation_m"]) as reference:
        profile = reference.profile.copy()

        profile.update(
            driver="GTiff",
            dtype="float32",
            count=1,
            nodata=NODATA,
            compress="deflate",
            predictor=3,
            tiled=True,
            blockxsize=256,
            blockysize=256,
        )

        with (
            rasterio.open(RASTERS["slope_deg"]) as slope_src,
            rasterio.open(RASTERS["aspect_deg"]) as aspect_src,
            rasterio.open(RASTERS["lithology_id"]) as lithology_src,
            rasterio.open(RASTERS["landcover_code"]) as landcover_src,
            rasterio.open(RASTERS["drainage_dist_m"]) as drainage_src,
            rasterio.open(OUTPUT_PATH, "w", **profile) as output,
        ):
            total_valid = 0
            total_pixels = reference.width * reference.height

            for _, window in reference.block_windows(1):
                elevation = reference.read(1, window=window).astype("float64")
                slope = slope_src.read(1, window=window).astype("float64")
                aspect = aspect_src.read(1, window=window).astype("float64")
                lithology = lithology_src.read(1, window=window)
                landcover = landcover_src.read(1, window=window)
                drainage = drainage_src.read(1, window=window).astype("float64")

                valid = (
                    np.isfinite(elevation)
                    & np.isfinite(slope)
                    & np.isfinite(aspect)
                    & np.isfinite(drainage)
                    & (slope != -9999)
                    & (aspect != -9999)
                    & (lithology != 0)
                    & (landcover != 0)
                    & (drainage != -9999)
                )

                result = np.full(elevation.shape, NODATA, dtype="float32")

                if np.any(valid):
                    aspect_rad = np.deg2rad(aspect[valid])

                    features = pd.DataFrame({
                        "elevation_m": elevation[valid],
                        "slope_deg": slope[valid],
                        "drainage_dist_m": drainage[valid],
                        "lithology_id": lithology[valid],
                        "landcover_code": landcover[valid],
                        "aspect_sin": np.sin(aspect_rad),
                        "aspect_cos": np.cos(aspect_rad),
                    })

                    probabilities = model.predict_proba(features)
                    result[valid] = probabilities[:, positive_index].astype("float32")

                    total_valid += int(np.count_nonzero(valid))

                output.write(result, 1, window=window)

                print(
                    f"Processed {window.row_off + window.height}/"
                    f"{reference.height} rows",
                    end="\r",
                )

    print("\n\nRASTER CREATED:", OUTPUT_PATH)
    print("Total pixels:", total_pixels)
    print("Valid prediction pixels:", total_valid)
    print("NoData pixels:", total_pixels - total_valid)


if __name__ == "__main__":
    main()

