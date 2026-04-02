"""
Ganglion BLE Connection and Data Streaming Service
Uses BrainFlow for OpenBCI Ganglion connectivity
"""

import asyncio
import logging
import threading
from collections import deque
from dataclasses import dataclass
from enum import Enum
from typing import Any, Callable, Dict, List, Optional

import numpy as np

from app.core.channel_select import take_active_channel

try:
    from brainflow.board_shim import BoardShim, BrainFlowInputParams, BoardIds
    from brainflow.data_filter import DataFilter

    BRAINFLOW_AVAILABLE = True
except ImportError:
    BRAINFLOW_AVAILABLE = False
    print("Warning: BrainFlow not installed. Using synthetic data mode.")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class BoardType(Enum):
    SYNTHETIC = -1
    GANGLION = 1
    GANGLION_WIFI = 4
    CYTON = 0
    CYTON_WIFI = 6
    WEB_BLUETOOTH = -99


@dataclass
class DeviceInfo:
    name: str
    board_id: int
    serial_port: Optional[str] = None
    mac_address: Optional[str] = None
    ip_address: Optional[str] = None
    is_connected: bool = False


class GanglionService:
    """
    Service for connecting to and streaming data from OpenBCI Ganglion
    """

    def __init__(self):
        self.board: Optional[BoardShim] = None
        self.is_streaming: bool = False
        self.current_device: Optional[DeviceInfo] = None
        self.data_callbacks: List[Callable] = []
        self.sample_rate: int = 200
        self.emg_channels: List[int] = []
        self._synthetic_t: float = 0.0
        self.last_error: Optional[str] = None
        self._external_enabled: bool = False
        self._external_buffer: deque[np.ndarray] = deque(maxlen=256)
        self._external_channels: Optional[int] = None
        # BrainFlow / ingest reads are not documented thread-safe; serialize all buffer access.
        self._board_lock = threading.Lock()

    async def scan_devices(self) -> List[DeviceInfo]:
        """
        Scan for available OpenBCI devices
        Returns list of available devices including synthetic option
        """
        synthetic_board_id = -1
        if BRAINFLOW_AVAILABLE:
            synthetic_board_id = BoardIds.SYNTHETIC_BOARD.value

        devices = [DeviceInfo(name="Synthetic Board (Testing)", board_id=synthetic_board_id, is_connected=False)]
        devices.append(DeviceInfo(name="Web Bluetooth (browser bridge)", board_id=BoardType.WEB_BLUETOOTH.value))

        if BRAINFLOW_AVAILABLE:
            # Add Ganglion options
            devices.append(
                DeviceInfo(
                    name="OpenBCI Ganglion (BLE)",
                    board_id=BoardIds.GANGLION_BOARD.value,
                    is_connected=False,
                )
            )
            devices.append(
                DeviceInfo(
                    name="OpenBCI Ganglion WiFi",
                    board_id=BoardIds.GANGLION_WIFI_BOARD.value,
                    is_connected=False,
                )
            )
            devices.append(
                DeviceInfo(
                    name="OpenBCI Cyton",
                    board_id=BoardIds.CYTON_BOARD.value,
                    is_connected=False,
                )
            )

        return devices

    async def connect(self, device: DeviceInfo) -> bool:
        """
        Connect to the specified device
        """
        if not BRAINFLOW_AVAILABLE and device.board_id != -1:
            logger.error("BrainFlow not available for real devices")
            return False

        self.last_error = None
        try:
            if device.board_id == BoardType.WEB_BLUETOOTH.value:
                # Browser-bridged device. Browser connects to BLE; backend only ingests samples.
                self.board = None
                self._external_enabled = True
                self._external_channels = None
                self._external_buffer.clear()
                self.emg_channels = []
                self.sample_rate = 0
                self.current_device = device
                self.current_device.is_connected = True
                logger.info("Connected to Web Bluetooth bridge (awaiting ingest)")
                return True

            # Pure synthetic mode without BrainFlow installed
            if device.board_id == -1 and not BRAINFLOW_AVAILABLE:
                self.board = None
                self._external_enabled = False
                self.emg_channels = [0, 1, 2, 3]
                self.sample_rate = 200
                self.current_device = device
                self.current_device.is_connected = True
                logger.info("Connected to synthetic generator (no BrainFlow)")
                return True

            params = BrainFlowInputParams()
            self._external_enabled = False

            # Configure based on board type
            if BRAINFLOW_AVAILABLE and device.board_id == BoardIds.GANGLION_BOARD.value:
                # For BLE Ganglion, BrainFlow may require dongle serial port on macOS.
                if not device.serial_port and not device.mac_address:
                    raise ValueError(
                        "Ganglion BLE requires a dongle serial port (recommended on macOS) or a BLE MAC address."
                    )
                if device.serial_port:
                    params.serial_port = device.serial_port
                if device.mac_address:
                    params.mac_address = device.mac_address

            elif BRAINFLOW_AVAILABLE and device.board_id == BoardIds.GANGLION_WIFI_BOARD.value:
                if device.ip_address:
                    params.ip_address = device.ip_address
                    params.ip_port = 6677  # Default WiFi shield port

            # Enable board logging for debugging
            BoardShim.enable_dev_board_logger()

            self.board = BoardShim(device.board_id, params)
            self.board.prepare_session()

            # Get EMG channels for this board
            self.emg_channels = BoardShim.get_emg_channels(device.board_id)
            if not self.emg_channels:
                # Fallback to EXG channels if EMG not specifically defined
                self.emg_channels = BoardShim.get_exg_channels(device.board_id)

            self.sample_rate = BoardShim.get_sampling_rate(device.board_id)
            self.current_device = device
            self.current_device.is_connected = True

            logger.info(f"Connected to {device.name}")
            logger.info(f"Sample rate: {self.sample_rate} Hz")
            logger.info(f"EMG channels: {self.emg_channels}")

            return True

        except Exception as e:
            self.last_error = str(e)
            logger.error(f"Failed to connect: {e}")
            return False

    async def disconnect(self) -> bool:
        """
        Disconnect from current device
        """
        try:
            if self.is_streaming:
                await self.stop_stream()

            if self.board:
                self.board.release_session()
                self.board = None

            if self.current_device:
                self.current_device.is_connected = False
                self.current_device = None
            self._external_enabled = False
            self._external_channels = None
            self._external_buffer.clear()

            logger.info("Disconnected from device")
            return True

        except Exception as e:
            logger.error(f"Failed to disconnect: {e}")
            return False

    async def start_stream(self) -> bool:
        """
        Start data streaming from the device
        """
        if not self.board:
            if self._external_enabled:
                self.is_streaming = True
                logger.info("Started external (browser-bridged) streaming")
                return True
            if self.current_device and self.current_device.board_id == -1:
                self.is_streaming = True
                logger.info("Started synthetic streaming")
                return True
            logger.error("No device connected")
            return False

        try:
            self.board.start_stream()
            self.is_streaming = True
            logger.info("Started streaming")
            return True

        except Exception as e:
            logger.error(f"Failed to start stream: {e}")
            return False

    async def stop_stream(self) -> bool:
        """
        Stop data streaming
        """
        if not self.board:
            if self._external_enabled:
                self.is_streaming = False
                logger.info("Stopped external (browser-bridged) streaming")
                return True
            if self.current_device and self.current_device.board_id == -1:
                self.is_streaming = False
                logger.info("Stopped synthetic streaming")
                return True
            return False

        try:
            self.board.stop_stream()
            self.is_streaming = False
            logger.info("Stopped streaming")
            return True

        except Exception as e:
            logger.error(f"Failed to stop stream: {e}")
            return False

    def get_current_data(self, num_samples: int = 256) -> Optional[np.ndarray]:
        """
        Get current data from the board buffer
        Returns: numpy array of shape (channels, samples)
        """
        with self._board_lock:
            if not self.is_streaming:
                return None
            if not self.board:
                if self._external_enabled:
                    return take_active_channel(self._get_external_window(num_samples))
                if self.current_device and self.current_device.board_id == -1:
                    return take_active_channel(self._generate_synthetic(num_samples))
                return None

            try:
                data = self.board.get_current_board_data(num_samples)

                # Extract only EMG channels
                if self.emg_channels:
                    emg_data = data[self.emg_channels, :]
                    return take_active_channel(emg_data)

                return take_active_channel(data)

            except Exception as e:
                logger.error(f"Failed to get data: {e}")
                return None

    def _generate_synthetic(self, num_samples: int) -> np.ndarray:
        # EMG-ish signal: band-limited noise + intermittent bursts.
        ch = 4
        sr = float(self.sample_rate)
        t = (np.arange(num_samples, dtype=np.float64) + self._synthetic_t) / sr
        self._synthetic_t += num_samples

        base = 0.012 * np.random.randn(ch, num_samples)
        hum = 0.006 * np.sin(2 * np.pi * 50.0 * t)[None, :]
        env = 0.15 + 0.85 * (0.5 * (1.0 + np.sin(2 * np.pi * 0.35 * t + 0.7)))
        bursts = (np.sin(2 * np.pi * 35.0 * t)[None, :] + 0.6 * np.sin(2 * np.pi * 70.0 * t)[None, :])
        bursts = bursts * env[None, :] * 0.08

        per_ch = np.linspace(0.9, 1.2, ch)[:, None]
        x = (base + hum + bursts) * per_ch
        return x.astype(np.float32)

    def ingest_external(self, data: np.ndarray, sample_rate: int) -> None:
        """
        Ingest EMG samples coming from an external source (e.g. Web Bluetooth in-browser).
        Expects data shape (channels, samples); only the configured electrode is kept.
        """
        if data.ndim != 2:
            return
        if not self._external_enabled:
            return
        data = take_active_channel(np.asarray(data, dtype=np.float32))
        ch, n = int(data.shape[0]), int(data.shape[1])
        if ch <= 0 or n <= 0:
            return

        with self._board_lock:
            if self._external_channels is None:
                self._external_channels = ch
                self.emg_channels = list(range(ch))
            elif self._external_channels != ch:
                self._external_buffer.clear()
                self._external_channels = ch
                self.emg_channels = list(range(ch))

            self.sample_rate = int(sample_rate)
            self._external_buffer.append(data.astype(np.float32, copy=False))

    def _get_external_window(self, num_samples: int) -> Optional[np.ndarray]:
        if self._external_channels is None:
            return None
        if not self._external_buffer:
            return None
        num_samples = int(max(1, num_samples))

        # Only concatenate recent chunks until we have enough samples (not the full deque).
        chunks = list(self._external_buffer)
        picked: List[np.ndarray] = []
        total = 0
        for ch in reversed(chunks):
            picked.append(ch)
            total += int(ch.shape[1])
            if total >= num_samples:
                break
        picked.reverse()
        if not picked:
            return None
        try:
            x = np.concatenate(picked, axis=1) if len(picked) > 1 else picked[0]
        except Exception:
            return None
        if x.shape[1] < num_samples:
            return None
        return x[:, -num_samples:]

    def get_board_data(self) -> Optional[np.ndarray]:
        """
        Get all data from board buffer (clears buffer)
        """
        with self._board_lock:
            if not self.board:
                return None

            try:
                data = self.board.get_board_data()
                if self.emg_channels:
                    return take_active_channel(data[self.emg_channels, :])
                return take_active_channel(data)

            except Exception as e:
                logger.error(f"Failed to get board data: {e}")
                return None

    def add_data_callback(self, callback: Callable):
        """
        Add a callback function to be called when new data is available
        """
        self.data_callbacks.append(callback)

    def remove_data_callback(self, callback: Callable):
        """
        Remove a data callback
        """
        if callback in self.data_callbacks:
            self.data_callbacks.remove(callback)

    async def stream_loop(self, interval: float = 0.05):
        """
        Continuous streaming loop that calls registered callbacks
        """
        while self.is_streaming:
            data = self.get_current_data()
            if data is not None and data.size > 0:
                for callback in self.data_callbacks:
                    try:
                        await callback(data)
                    except Exception as e:
                        logger.error(f"Callback error: {e}")
            await asyncio.sleep(interval)


# Singleton instance
ganglion_service = GanglionService()
