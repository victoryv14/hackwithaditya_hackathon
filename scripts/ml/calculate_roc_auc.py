
import geopandas as gpd
import joblib
import numpy as np

from sklearn.metrics import roc_auc_score, roc_curve

TEST_PATH = "data/processed/Landslide_Testing_Corrected.gpkg"
MODEL_PATH = "data/processed/landslide_random_forest.joblib"

data = gpd.read_file(TEST_PATH)
model = joblib.load(MODEL_PATH)

features = [
    "elevation_m",
    "slope_deg",
    "drainage_dist_m",
    "lithology_id",
    "landcover_code",
    "aspect_deg"
]

X = data[features].copy()

aspect = np.deg2rad(X["aspect_deg"])
X["aspect_sin"] = np.sin(aspect)
X["aspect_cos"] = np.cos(aspect)
X = X.drop(columns=["aspect_deg"])

y_true = data["label"].astype(int)
y_probability = model.predict_proba(X)[:, 1]

auc = roc_auc_score(y_true, y_probability)

fpr, tpr, thresholds = roc_curve(y_true, y_probability)

print("ROC-AUC:", round(auc, 4))
print("Random baseline: 0.5000")
print("Phase 2 target: 0.7500")

if auc >= 0.75:
    print("AUC TARGET ACHIEVED")
else:
    print("AUC TARGET NOT ACHIEVED")

print("\nROC curve points:", len(fpr))
