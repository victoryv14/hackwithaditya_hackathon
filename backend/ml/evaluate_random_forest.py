
import geopandas as gpd
import joblib
import numpy as np

from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    classification_report
)

TEST_PATH = "data/processed/Landslide_Testing_Corrected.gpkg"
MODEL_PATH = "data/processed/landslide_random_forest.joblib"

data = gpd.read_file(TEST_PATH)

model = joblib.load(MODEL_PATH)

numeric_features = [
    "elevation_m",
    "slope_deg",
    "drainage_dist_m"
]

categorical_features = [
    "lithology_id",
    "landcover_code"
]

X = data[numeric_features + categorical_features + ["aspect_deg"]].copy()

aspect = np.deg2rad(X.pop("aspect_deg"))
X["aspect_sin"] = np.sin(aspect)
X["aspect_cos"] = np.cos(aspect)

y_true = data["label"].astype(int)
y_pred = model.predict(X)

print("TESTING RESULTS")
print("Samples:", len(data))
print("Accuracy:", round(accuracy_score(y_true, y_pred), 4))

print("\nCONFUSION MATRIX")
print(confusion_matrix(y_true, y_pred))

print("\nCLASSIFICATION REPORT")
print(classification_report(
    y_true,
    y_pred,
    target_names=["Background", "Landslide"],
    zero_division=0
))
