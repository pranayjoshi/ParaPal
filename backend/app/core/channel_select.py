"""Keep only the configured EMG electrode (see `settings.emg_active_channel_index`)."""

from __future__ import annotations

from typing import Optional

import numpy as np

from app.core.config import settings


def take_active_channel(x: Optional[np.ndarray]) -> Optional[np.ndarray]:
    """
    Return shape (1, samples): only `settings.emg_active_channel_index` (0-based; e.g. 2 = Ch3 on Ganglion).
    """
    if x is None or x.size == 0 or x.ndim != 2:
        return x
    idx = int(settings.emg_active_channel_index)
    if x.shape[0] == 1:
        return np.ascontiguousarray(x, dtype=np.float32)
    if idx < 0 or idx >= x.shape[0]:
        return np.ascontiguousarray(x[:1, :], dtype=np.float32)
    return np.ascontiguousarray(x[idx : idx + 1, :], dtype=np.float32)
