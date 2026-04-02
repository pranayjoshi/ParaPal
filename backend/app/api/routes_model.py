from __future__ import annotations

import asyncio
from typing import Any, Dict

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.data.dataset_store import dataset_store
from app.ml.features import extract_features
from app.ml.model_store import model_store
from app.services.ganglion import ganglion_service

router = APIRouter()


def _predict_current_window() -> Dict[str, Any]:
    """Shared logic for live prediction on the latest EMG window."""
    if not ganglion_service.is_streaming:
        raise HTTPException(status_code=400, detail="Stream not running.")
    window = ganglion_service.get_current_data()
    if window is None or window.size == 0:
        raise HTTPException(status_code=400, detail="No data yet.")
    feats = extract_features(window, sample_rate=ganglion_service.sample_rate)
    pred = model_store.predict_from_features(feats)
    if pred is None:
        raise HTTPException(status_code=400, detail="Model not trained yet.")
    return pred


class TrainRequest(BaseModel):
    min_per_class: int = 5


@router.post("/model/train")
async def train(req: TrainRequest = TrainRequest()) -> Dict[str, Any]:
    X_windows, y = dataset_store.as_arrays()
    if X_windows.shape[0] == 0:
        raise HTTPException(status_code=400, detail="Dataset empty. Collect snapshots first.")

    # Basic class count check
    labels, counts = np.unique(y.astype(str), return_counts=True)
    if len(labels) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 labels to train.")
    if int(np.min(counts)) < int(req.min_per_class):
        raise HTTPException(
            status_code=400,
            detail=f"Need at least {req.min_per_class} snapshots per class.",
        )

    feats = []
    for i in range(X_windows.shape[0]):
        feats.append(extract_features(X_windows[i], sample_rate=ganglion_service.sample_rate))
    X_feats = np.stack(feats, axis=0).astype(np.float64)

    meta = model_store.train(X_feats, y.astype(str))
    return {"ok": True, "meta": meta}


@router.get("/model/status")
async def model_status() -> Dict[str, Any]:
    return {"ready": model_store.is_ready, "meta": model_store.meta}


@router.get("/model/prediction")
async def get_prediction() -> Dict[str, Any]:
    """
    Current model prediction on the live buffer: top label, its confidence %, and all class %.
    Requires streaming + trained model (same as POST /model/predict_current).
    """
    pred = await asyncio.to_thread(_predict_current_window)
    probs = pred.get("probs") or {}
    label = str(pred.get("label", ""))
    confidence_pct = round(float(probs.get(label, 0.0)) * 100.0, 2)
    probabilities_percent = {str(k): round(float(v) * 100.0, 2) for k, v in probs.items()}
    return {
        "ok": True,
        "label": label,
        "confidence_percent": confidence_pct,
        "probabilities_percent": probabilities_percent,
    }


@router.post("/model/predict_current")
async def predict_current() -> Dict[str, Any]:
    pred = await asyncio.to_thread(_predict_current_window)
    return {"ok": True, "prediction": pred}

