from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from typing import Any, Dict, Optional, Set

import numpy as np
from fastapi import WebSocket

from app.core.config import settings
from app.ml.features import extract_features_from_preprocessed
from app.ml.preprocess import preprocess_emg_window, smooth_envelope_for_display
from app.ml.model_store import model_store
from app.services.ganglion import ganglion_service


@dataclass
class StreamConfig:
    window_size: int = settings.emg_window_size
    interval_s: float = 0.10


class ConnectionManager:
    def __init__(self) -> None:
        self._connections: Set[WebSocket] = set()

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self._connections.add(ws)

    def disconnect(self, ws: WebSocket) -> None:
        self._connections.discard(ws)

    async def broadcast_json(self, payload: Dict[str, Any]) -> None:
        if not self._connections:
            return
        dead: Set[WebSocket] = set()
        for ws in list(self._connections):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.add(ws)
        for ws in dead:
            self.disconnect(ws)


class Runtime:
    def __init__(self) -> None:
        self.ws = ConnectionManager()
        self._stream_task: Optional[asyncio.Task] = None
        self.stream_cfg = StreamConfig()

    @property
    def is_publishing(self) -> bool:
        return self._stream_task is not None and not self._stream_task.done()

    async def start_publishing(self) -> None:
        if self.is_publishing:
            return
        self._stream_task = asyncio.create_task(self._publisher_loop())

    async def stop_publishing(self) -> None:
        if not self._stream_task:
            return
        self._stream_task.cancel()
        try:
            await self._stream_task
        except (asyncio.CancelledError, Exception):
            pass
        self._stream_task = None

    async def _publisher_loop(self) -> None:
        while True:
            await asyncio.sleep(self.stream_cfg.interval_s)
            try:
                window = ganglion_service.get_current_data(self.stream_cfg.window_size)
                if window is None or window.size == 0:
                    continue

                # Ensure shape (channels, samples)
                if window.ndim != 2:
                    continue

                # BrainFlow can return fewer samples early; skip until full window.
                if int(window.shape[1]) < int(self.stream_cfg.window_size):
                    continue

                sr = int(ganglion_service.sample_rate)
                pre = preprocess_emg_window(window, sr)
                feats = extract_features_from_preprocessed(pre, sample_rate=sr)
                pred = None
                if model_store.is_ready:
                    pred = model_store.predict_from_features(feats)

                display_env = smooth_envelope_for_display(pre.x_smooth, sr)
                payload: Dict[str, Any] = {
                    "ts": time.time(),
                    "sample_rate": sr,
                    "window_size": int(window.shape[1]),
                    "channels": int(window.shape[0]),
                    # Extra-smoothed envelope for charts (features still use pre.x_smooth above)
                    "window": display_env.astype(np.float32).tolist(),
                    "features": feats.astype(np.float32).tolist(),
                    "prediction": pred,
                }
                await self.ws.broadcast_json(payload)
            except Exception:
                # Never let the publisher die; just skip this tick.
                continue


runtime = Runtime()

