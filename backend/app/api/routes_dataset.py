from __future__ import annotations

import asyncio
import time
from typing import Any, Dict, Optional

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.core.runtime import runtime
from app.data.dataset_store import dataset_store
from app.ml.preprocess import preprocess_emg_window, smooth_envelope_for_display
from app.services.ganglion import ganglion_service

router = APIRouter()


class SnapshotRequest(BaseModel):
    label: str = Field(min_length=1, max_length=64)
    window_size: Optional[int] = None


class RecordRequest(BaseModel):
    label: str = Field(min_length=1, max_length=64)
    duration_s: float = Field(default=2.0, ge=0.5, le=10.0)


@router.get("/dataset/summary")
async def dataset_summary() -> Dict[str, Any]:
    counts = dataset_store.summary()
    return {"counts": counts, "total": int(sum(counts.values()))}


@router.post("/dataset/clear")
async def dataset_clear() -> Dict[str, Any]:
    dataset_store.clear()
    return {"ok": True}


@router.post("/dataset/snapshot")
async def dataset_snapshot(req: SnapshotRequest) -> Dict[str, Any]:
    if not ganglion_service.is_streaming:
        raise HTTPException(status_code=400, detail="Stream not running. Start stream first.")

    w = int(req.window_size or runtime.stream_cfg.window_size)
    window = ganglion_service.get_current_data(w)
    if window is None or window.size == 0:
        raise HTTPException(status_code=400, detail="No data available yet.")

    try:
        dataset_store.add(req.label, window)
    except ValueError as e:
        # Usually triggered by mixed shapes in an existing dataset file.
        raise HTTPException(status_code=409, detail=str(e))
    return {"ok": True, "counts": dataset_store.summary()}


@router.post("/dataset/record")
async def dataset_record(req: RecordRequest) -> Dict[str, Any]:
    """
    Record EMG for duration_s seconds, apply noise filtering, store the cleaned window,
    and return the cleaned data for visualization.
    """
    if not ganglion_service.is_streaming:
        raise HTTPException(status_code=400, detail="Stream not running. Start stream first.")

    sr = ganglion_service.sample_rate
    if sr <= 0:
        raise HTTPException(status_code=400, detail="Sample rate not available yet.")

    needed_samples = int(req.duration_s * sr)
    collected: list[np.ndarray] = []
    total = 0
    start = time.time()
    timeout = req.duration_s + 2.0

    while total < needed_samples:
        if time.time() - start > timeout:
            raise HTTPException(status_code=408, detail="Timeout collecting data.")
        chunk = ganglion_service.get_current_data(min(128, needed_samples - total))
        if chunk is not None and chunk.size > 0:
            collected.append(chunk)
            total += chunk.shape[1]
        else:
            await asyncio.sleep(0.05)

    raw = np.concatenate(collected, axis=1)[:, :needed_samples].astype(np.float32, copy=False)

    try:
        # Store raw windows; training applies the same preprocess + feature pipeline as live inference.
        dataset_store.add(req.label, raw)
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))

    pre = preprocess_emg_window(raw, sr)
    envelope = smooth_envelope_for_display(pre.x_smooth, sr)

    return {
        "ok": True,
        "counts": dataset_store.summary(),
        "sample_rate": int(sr),
        "duration_s": float(req.duration_s),
        "samples": int(envelope.shape[1]),
        "channels": int(envelope.shape[0]),
        "cleaned_data": envelope.tolist(),
    }

