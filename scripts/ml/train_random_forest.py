
import geopandas as gpd
import numpy as np
import joblib

from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, FunctionTransformer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestClassifier

TRAIN_PATH = "data/processed/Landslide_Training_Corrected.gpkg"
MODEL_PATH = "data/processed/landslide_random_forest.joblib"

data = gpd.read_file(TRAIN_PATH)

numeric_features = [
    "elevation_m",
    "slope_deg",
    "drainage_dist_m"
]

categorical_features = [
    "lithology_id",
    "landcover_code"
]

required = numeric_features + categorical_features + ["aspect_deg", "label"]

if data[required].isna().any().any():
    raise ValueError("Missing values detected.")

X = data[required[:-1]].copy()
y = data["label"].astype(int)

# Convert aspect into circular components.
X["aspect_sin"] = np.sin(np.deg2rad(X.pop("aspect_deg")))
X["aspect_cos"] = np.cos(np.deg2rad(data["aspect_deg"]))

numeric_features += ["aspect_sin", "aspect_cos"]

preprocessor = ColumnTransformer(
    transformers=[
        ("numeric", "passthrough", numeric_features),
        ("categorical",
         OneHotEncoder(handle_unknown="ignore"),
         categorical_features)
    ]
)

model = Pipeline([
    ("preprocessor", preprocessor),
    ("classifier", RandomForestClassifier(
        n_estimators=300,
        max_features="sqrt",
        min_samples_leaf=3,
        class_weight="balanced",
        random_state=42,
        n_jobs=-1
    ))
])

model.fit(X, y)

joblib.dump(model, MODEL_PATH)

print("TRAINING COMPLETE")
print("Training samples:", len(X))
print("Positive:", int((y == 1).sum()))
print("Background:", int((y == 0).sum()))
print("Model saved:", MODEL_PATH)
print("Training accuracy:", round(model.score(X, y), 4))
