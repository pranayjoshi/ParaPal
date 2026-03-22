"""
EMG Flow Backend Configuration
"""

from pydantic import BaseModel
from pathlib import Path

from app.core.paths import DATA_DIR, MODELS_DIR


class Settings(BaseModel):
    # EMG Signal Configuration
    emg_sample_rate: int = 200  # Ganglion default sample rate
    emg_channels: int = 4  # Ganglion has 4 channels
    emg_window_size: int = 256  # Samples per window
    emg_overlap: int = 128  # Overlap between windows
    # Use a single electrode everywhere (0-based: 2 = Ch3 on Ganglion)
    emg_active_channel_index: int = 2

    # Server Configuration
    host: str = "0.0.0.0"
    port: int = 8000
    debug: bool = True

    # Model Configuration
    model_path: str = str(MODELS_DIR / "emg_classifier.joblib")
    dataset_path: str = str(DATA_DIR / "dataset_snapshots.npz")
    default_epochs: int = 50
    batch_size: int = 32

    # BrainFlow Board IDs
    # Ganglion = 1, Ganglion WiFi = 4, Synthetic = -1
    default_board_id: int = -1  # Synthetic for testing

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()
