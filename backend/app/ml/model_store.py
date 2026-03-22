from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np
from joblib import dump, load
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import LabelEncoder, StandardScaler

from app.core.config import settings
from app.ml.features import FEATURE_VERSION


@dataclass
class PredictResult:
    label: str
    probs: Dict[str, float]


class ModelStore:
    def __init__(self, path: str) -> None:
        self.path = Path(path)
        self.model: Optional[Any] = None
        self.le: Optional[LabelEncoder] = None
        self.meta: Dict[str, Any] = {}
        self._load_if_exists()

    @property
    def is_ready(self) -> bool:
        return self.model is not None and self.le is not None

    def _load_if_exists(self) -> None:
        if not self.path.exists():
            return
        obj = load(self.path)
        self.model = obj.get("model")
        self.le = obj.get("label_encoder")
        self.meta = obj.get("meta", {})

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        dump({"model": self.model, "label_encoder": self.le, "meta": self.meta}, self.path)

    def _build_estimator(self, n_samples: int, n_features: int, n_classes: int) -> Any:
        """
        Prefer gradient boosting for accuracy on continuous EMG classification when enough data.
        Fall back to RandomForest, then LogisticRegression for tiny datasets.
        """
        # Very small datasets: linear model
        if n_samples < max(12, n_classes * 4):
            return Pipeline(
                steps=[
                    ("scaler", StandardScaler()),
                    (
                        "clf",
                        LogisticRegression(
                            max_iter=4000,
                            multi_class="auto",
                            class_weight="balanced",
                            solver="lbfgs",
                        ),
                    ),
                ]
            )

        # Medium / large: histogram GBDT (accurate, handles nonlinearities, tolerates noisy features)
        ms_leaf = max(2, min(20, n_samples // max(30, n_classes * 6)))
        max_d = min(12, max(3, n_samples // max(n_classes * 3, 1)))
        return Pipeline(
            steps=[
                ("scaler", StandardScaler()),
                (
                    "clf",
                    HistGradientBoostingClassifier(
                        max_iter=500,
                        learning_rate=0.05,
                        max_depth=max_d,
                        min_samples_leaf=ms_leaf,
                        l2_regularization=0.08,
                        random_state=42,
                    ),
                ),
            ]
        )

    def train(self, X_feats: np.ndarray, y_labels: np.ndarray) -> Dict[str, Any]:
        if X_feats.ndim != 2:
            raise ValueError("X_feats must be 2D")
        if X_feats.shape[0] != y_labels.shape[0]:
            raise ValueError("X_feats and y must align")

        le = LabelEncoder()
        y = le.fit_transform(y_labels.astype(str))

        n_samples, n_features = X_feats.shape
        n_classes = int(len(np.unique(y)))

        clf = self._build_estimator(n_samples, n_features, n_classes)
        model_type = type(clf.named_steps["clf"]).__name__

        try:
            clf.fit(X_feats.astype(np.float64), y)
        except Exception:
            # Fallback: random forest (robust, no early stopping quirks)
            clf = Pipeline(
                steps=[
                    ("scaler", StandardScaler()),
                    (
                        "clf",
                        RandomForestClassifier(
                            n_estimators=400,
                            max_depth=min(16, max(4, n_samples // max(n_classes, 1))),
                            min_samples_leaf=2,
                            class_weight="balanced_subsample",
                            random_state=42,
                            n_jobs=-1,
                        ),
                    ),
                ]
            )
            clf.fit(X_feats.astype(np.float64), y)
            model_type = "RandomForestClassifier"

        self.model = clf
        self.le = le
        self.meta = {
            "n_samples": int(n_samples),
            "n_features": int(n_features),
            "classes": le.classes_.tolist(),
            "feature_version": FEATURE_VERSION,
            "model_type": model_type,
        }
        self.save()
        return self.meta

    def predict_from_features(self, feat_1d: np.ndarray) -> Optional[Dict[str, Any]]:
        if not self.is_ready:
            return None
        x = np.asarray(feat_1d, dtype=np.float64).reshape(1, -1)
        probs_arr = None
        try:
            probs_arr = self.model.predict_proba(x)[0]
        except Exception:
            pred = int(self.model.predict(x)[0])
            label = str(self.le.inverse_transform([pred])[0])
            return {"label": label, "probs": {label: 1.0}}

        idx = int(np.argmax(probs_arr))
        label = str(self.le.inverse_transform([idx])[0])
        probs: Dict[str, float] = {}
        for i, cls in enumerate(self.le.classes_):
            probs[str(cls)] = float(probs_arr[i])
        return {"label": label, "probs": probs}


model_store = ModelStore(settings.model_path)
