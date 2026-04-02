"""
EMG preprocessing: demean → notch (powerline) → bandpass → full-wave rectification → smoothing.

Used for feature extraction, live display (envelope), and movement heuristics.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, filtfilt, iirnotch, sosfiltfilt, tf2sos


def _demean(x: np.ndarray) -> np.ndarray:
    return x - np.mean(x, axis=-1, keepdims=True)


def _notch(x: np.ndarray, sample_rate: int, freq_hz: float, q: float = 30.0) -> np.ndarray:
    nyq = 0.5 * float(sample_rate)
    w0 = freq_hz / nyq
    if w0 >= 1.0 or w0 <= 0.0:
        return x
    b, a = iirnotch(w0, q)
    try:
        sos = tf2sos(b, a)
        return sosfiltfilt(sos, x, axis=-1)
    except ValueError:
        try:
            return filtfilt(b, a, x, axis=-1)
        except ValueError:
            return x


def _bandpass(
    x: np.ndarray,
    sample_rate: int,
    low_hz: float = 20.0,
    high_hz: float = 100.0,
) -> np.ndarray:
    """Bandpass for surface EMG (forearm / general). Blink vs clinch heuristics use the same band + short windows."""
    nyq = 0.5 * float(sample_rate)
    low = max(0.01, low_hz / nyq)
    high = min(0.99, high_hz / nyq)
    if high <= low:
        return x
    try:
        sos = butter(4, [low, high], btype="bandpass", output="sos")
        return sosfiltfilt(sos, x, axis=-1)
    except ValueError:
        b, a = butter(4, [low, high], btype="bandpass")
        try:
            return filtfilt(b, a, x, axis=-1)
        except ValueError:
            return x


def _moving_average_rect(x_rect: np.ndarray, win: int) -> np.ndarray:
    """Smooth rectified EMG (linear envelope). win >= 1."""
    if win <= 1:
        return x_rect.astype(np.float32, copy=False)
    x64 = x_rect.astype(np.float64, copy=False)
    y = uniform_filter1d(x64, size=int(win), axis=-1, mode="nearest")
    return y.astype(np.float32, copy=False)


@dataclass
class PreprocessedEmg:
    """x_bp: bandpassed, zero-mean; x_rect: full-wave rectified; x_smooth: smoothed envelope."""

    x_bp: np.ndarray
    x_rect: np.ndarray
    x_smooth: np.ndarray


def smooth_envelope_for_display(
    x_smooth: np.ndarray,
    sample_rate: int,
    extra_ms: float = 55.0,
) -> np.ndarray:
    """
    Extra low-pass on the rectified-smoothed envelope for plotting / WebSocket only.
    Does not change feature extraction (features use pre.x_smooth before this pass).
    """
    if x_smooth.ndim != 2:
        raise ValueError("x_smooth must be (channels, samples)")
    _, t = x_smooth.shape
    if t < 2:
        return x_smooth.astype(np.float32, copy=False)
    w = max(3, int(round(sample_rate * (extra_ms / 1000.0))))
    w = min(w, max(3, t // 2))
    x64 = x_smooth.astype(np.float64, copy=False)
    # Single vectorized pass (median pass removed — was a major CPU cost per frame).
    y = uniform_filter1d(x64, size=int(w), axis=-1, mode="nearest")
    return y.astype(np.float32, copy=False)


def preprocess_emg_window(
    x_raw: np.ndarray,
    sample_rate: int,
    *,
    notch_hz: tuple[float, float] = (50.0, 60.0),
    band_low_hz: float = 20.0,
    band_high_hz: float = 100.0,
    smooth_ms: float = 65.0,
) -> PreprocessedEmg:
    """
    x_raw: (channels, samples) in consistent units (e.g. µV for OpenBCI-style streams).
    """
    if x_raw.ndim != 2:
        raise ValueError("x_raw must be (channels, samples)")
    x = x_raw.astype(np.float64, copy=True)
    x = _demean(x)
    for f in notch_hz:
        x = _notch(x, sample_rate, f)
    x_bp = _bandpass(x, sample_rate, low_hz=band_low_hz, high_hz=band_high_hz)
    x_bp = _demean(x_bp)
    x_rect = np.abs(x_bp).astype(np.float64, copy=False)
    win = max(1, int(round(sample_rate * (smooth_ms / 1000.0))))
    win = max(1, min(win, max(1, x_raw.shape[1] // 2)))
    x_smooth = _moving_average_rect(x_rect.astype(np.float64), win)
    return PreprocessedEmg(
        x_bp=x_bp.astype(np.float32),
        x_rect=x_rect.astype(np.float32),
        x_smooth=x_smooth.astype(np.float32),
    )


def envelope_for_display(x_raw: np.ndarray, sample_rate: int) -> np.ndarray:
    """Smoothed rectified envelope for plotting (matches live stream graph)."""
    pre = preprocess_emg_window(x_raw, sample_rate)
    return smooth_envelope_for_display(pre.x_smooth, sample_rate)
