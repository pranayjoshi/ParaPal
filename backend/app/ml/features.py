from __future__ import annotations

import numpy as np

from app.ml.preprocess import PreprocessedEmg, preprocess_emg_window

# Bumped when feature layout changes (retrain model after changes).
FEATURE_VERSION = 4


def _mav(x: np.ndarray) -> np.ndarray:
    return np.mean(np.abs(x), axis=-1)


def _rms(x: np.ndarray) -> np.ndarray:
    return np.sqrt(np.mean(x * x, axis=-1) + 1e-12)


def _var(x: np.ndarray) -> np.ndarray:
    return np.var(x, axis=-1)


def _wl(x: np.ndarray) -> np.ndarray:
    return np.sum(np.abs(np.diff(x, axis=-1)), axis=-1)


def _zc(x: np.ndarray, threshold: float) -> np.ndarray:
    x1 = x[..., :-1]
    x2 = x[..., 1:]
    crossing = (x1 * x2) < 0
    big = np.abs(x1 - x2) >= threshold
    return np.sum(crossing & big, axis=-1)


def _ssc(x: np.ndarray, threshold: float) -> np.ndarray:
    x0 = x[..., :-2]
    x1 = x[..., 1:-1]
    x2 = x[..., 2:]
    s1 = x1 - x0
    s2 = x1 - x2
    turn = (s1 * s2) > 0
    big = (np.abs(s1) >= threshold) | (np.abs(s2) >= threshold)
    return np.sum(turn & big, axis=-1)


def _zero_crossings_segment(sig_1d: np.ndarray, threshold: float) -> float:
    if sig_1d.size < 2:
        return 0.0
    x1 = sig_1d[:-1]
    x2 = sig_1d[1:]
    crossing = (x1 * x2) < 0
    big = np.abs(x1 - x2) >= threshold
    return float(np.sum(crossing & big))


def feature_vector_length(num_channels: int) -> int:
    """12 features per channel: bandpass TD + envelope + 50 ms window."""
    return int(num_channels) * 12


def _features_one_channel(
    x_bp: np.ndarray,
    x_sm: np.ndarray,
    ch: int,
    t: int,
    n50: int,
) -> np.ndarray:
    row_bp = x_bp[ch : ch + 1, :]
    row_sm = x_sm[ch : ch + 1, :]

    mad = float(np.median(np.abs(row_bp - np.median(row_bp, axis=-1, keepdims=True)), axis=-1) + 1e-12)
    thr = float(3.0 * mad)

    mav_b = float(_mav(row_bp)[0])
    rms_b = float(_rms(row_bp)[0])
    var_b = float(_var(row_bp)[0])
    wl_b = float(_wl(row_bp)[0])
    zc_b = float(_zc(row_bp, thr)[0])
    ssc_b = float(_ssc(row_bp, thr)[0])

    mav_e = float(_mav(row_sm)[0])
    rms_e = float(_rms(row_sm)[0])
    iemg = float(np.mean(row_sm, axis=-1)[0])

    seg_bp = x_bp[ch, -n50:] if t >= n50 else x_bp[ch, :]
    seg_sm = x_sm[ch, -n50:] if t >= n50 else x_sm[ch, :]

    peak50 = float(np.max(np.abs(seg_bp)))
    slope50 = float(np.max(np.abs(np.diff(seg_sm)))) if seg_sm.size >= 2 else 0.0
    zc50 = _zero_crossings_segment(seg_bp, thr)

    return np.array(
        [
            mav_b,
            rms_b,
            var_b,
            wl_b,
            zc_b,
            ssc_b,
            mav_e,
            rms_e,
            iemg,
            peak50,
            slope50,
            zc50,
        ],
        dtype=np.float64,
    )


def extract_features_from_preprocessed(pre: PreprocessedEmg, sample_rate: int) -> np.ndarray:
    x_bp = pre.x_bp.astype(np.float64, copy=False)
    x_sm = pre.x_smooth.astype(np.float64, copy=False)
    c, t = x_bp.shape
    n50 = max(2, int(round(sample_rate * 0.050)))

    # Live path is always a single active channel — avoid Python list churn.
    if c == 1:
        return _features_one_channel(x_bp, x_sm, 0, t, n50)

    parts: list[np.ndarray] = []
    for ch in range(c):
        parts.append(_features_one_channel(x_bp, x_sm, ch, t, n50))
    return np.concatenate(parts, axis=0)


def extract_features(window: np.ndarray, sample_rate: int) -> np.ndarray:
    """
    window: (channels, samples) raw EMG (same units end-to-end, typically µV).
    returns: (channels * 12,) feature vector
    """
    if window.ndim != 2:
        raise ValueError("window must be (channels, samples)")
    pre = preprocess_emg_window(window, sample_rate)
    return extract_features_from_preprocessed(pre, sample_rate)


