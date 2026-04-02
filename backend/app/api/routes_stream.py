from __future__ import annotations

from typing import Any, Dict, Optional

from fastapi import APIRouter
from pydantic import BaseModel

from app.core.runtime import runtime
from app.services.ganglion import ganglion_service

router = APIRouter()


class StreamConfigRequest(BaseModel):
    window_size: Optional[int] = None
    interval_s: Optional[float] = None
    display_stride: Optional[int] = None


@router.post("/stream/start")
async def start_stream(cfg: StreamConfigRequest = StreamConfigRequest()) -> Dict[str, Any]:
    if cfg.window_size is not None:
        runtime.stream_cfg.window_size = int(cfg.window_size)
    if cfg.interval_s is not None:
        runtime.stream_cfg.interval_s = float(cfg.interval_s)
    if cfg.display_stride is not None:
        runtime.stream_cfg.display_stride = max(1, int(cfg.display_stride))

    ok = await ganglion_service.start_stream()
    if ok:
        await runtime.start_publishing()
    return {"ok": ok, "publishing": runtime.is_publishing}


@router.post("/stream/stop")
async def stop_stream() -> Dict[str, Any]:
    await runtime.stop_publishing()
    ok = await ganglion_service.stop_stream()
    return {"ok": ok, "publishing": runtime.is_publishing}

