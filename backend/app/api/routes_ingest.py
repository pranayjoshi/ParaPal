from __future__ import annotations

from typing import Any, Dict, List, Optional

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.ganglion import BoardType, ganglion_service

router = APIRouter()


class IngestEmgRequest(BaseModel):
    sample_rate: int = Field(..., ge=1, le=5000)
    # Shape: channels x samples
    data: List[List[float]]


@router.post("/ingest/emg")
async def ingest_emg(req: IngestEmgRequest) -> Dict[str, Any]:
    cur = ganglion_service.current_device
    if not cur or not cur.is_connected:
        raise HTTPException(status_code=400, detail="No device connected")
    if cur.board_id != BoardType.WEB_BLUETOOTH.value:
        raise HTTPException(status_code=400, detail="Ingest only allowed for Web Bluetooth bridge device")

    try:
        x = np.asarray(req.data, dtype=np.float32)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid data: {e}")

    if x.ndim != 2 or x.shape[0] <= 0 or x.shape[1] <= 0:
        raise HTTPException(status_code=400, detail="Data must be 2D (channels x samples)")

    ganglion_service.ingest_external(x, sample_rate=req.sample_rate)
    return {"ok": True, "channels": int(x.shape[0]), "samples": int(x.shape[1])}

