from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

from app.core.config import settings


@dataclass
class Snapshot:
    label: str
    window: np.ndarray  # (channels, samples)


class DatasetStore:
    def __init__(self, path: str) -> None:
        self.path = Path(path)
        self.snapshots: List[Snapshot] = []
        self.expected_shape: Optional[Tuple[int, int]] = None  # (channels, samples)
        self._load_if_exists()

    def _load_if_exists(self) -> None:
        if not self.path.exists():
            return
        data = np.load(self.path, allow_pickle=True)
        labels = data["labels"].tolist()
        windows = data["windows"]
        # windows is expected to be (N, C, S) float array
        self.snapshots = [Snapshot(label=str(l), window=np.asarray(windows[i])) for i, l in enumerate(labels)]
        if len(self.snapshots) > 0 and self.snapshots[0].window.ndim == 2:
            self.expected_shape = (int(self.snapshots[0].window.shape[0]), int(self.snapshots[0].window.shape[1]))

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        labels = np.array([s.label for s in self.snapshots], dtype=object)
        if self.snapshots:
            shapes = {tuple(s.window.shape) for s in self.snapshots}
            if len(shapes) != 1:
                raise ValueError(f"Dataset has mixed window shapes: {sorted(shapes)}. Clear dataset and re-collect.")
            windows = np.stack([s.window for s in self.snapshots], axis=0).astype(np.float32)
        else:
            windows = np.zeros((0, 0, 0), dtype=np.float32)
        meta = np.array(self.expected_shape if self.expected_shape else (0, 0), dtype=np.int32)
        np.savez_compressed(self.path, labels=labels, windows=windows, meta=meta)

    def clear(self) -> None:
        self.snapshots = []
        self.expected_shape = None
        if self.path.exists():
            self.path.unlink()

    def add(self, label: str, window: np.ndarray) -> None:
        if window.ndim != 2:
            raise ValueError("window must be (channels, samples)")
        w = window.astype(np.float32, copy=False)

        if self.expected_shape is None:
            self.expected_shape = (int(w.shape[0]), int(w.shape[1]))
        exp_c, exp_s = self.expected_shape

        if int(w.shape[0]) != int(exp_c):
            raise ValueError(
                f"Channel count changed (expected {exp_c}, got {w.shape[0]}). "
                "Clear dataset and re-collect with a consistent device configuration."
            )

        if int(w.shape[1]) != int(exp_s):
            # Pad or truncate samples to keep dataset consistent.
            if w.shape[1] > exp_s:
                w = w[:, -exp_s:]
            else:
                pad = exp_s - w.shape[1]
                w = np.pad(w, ((0, 0), (0, pad)), mode="constant")

        self.snapshots.append(Snapshot(label=label, window=w))
        self.save()

    def summary(self) -> Dict[str, int]:
        counts: Dict[str, int] = {}
        for s in self.snapshots:
            counts[s.label] = counts.get(s.label, 0) + 1
        return counts

    def as_arrays(self) -> Tuple[np.ndarray, np.ndarray]:
        if not self.snapshots:
            return np.zeros((0, 0, 0), dtype=np.float32), np.zeros((0,), dtype=object)
        X = np.stack([s.window for s in self.snapshots], axis=0).astype(np.float32)
        y = np.array([s.label for s in self.snapshots], dtype=object)
        return X, y


dataset_store = DatasetStore(settings.dataset_path)

