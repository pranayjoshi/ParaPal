from __future__ import annotations

from typing import Any, Dict, List, Optional

import sys

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.core.config import settings
from app.services.ganglion import BoardType, DeviceInfo, ganglion_service

router = APIRouter()


class ConnectRequest(BaseModel):
    name: Optional[str] = None
    board_id: int
    serial_port: Optional[str] = None
    mac_address: Optional[str] = None
    ip_address: Optional[str] = None


class AutoConnectRequest(BaseModel):
    # For now this is intended for Ganglion BLE on macOS without dongle.
    # We scan for "Ganglion"/"Simblee" advertisements and connect using the discovered address.
    timeout_s: float = 8.0


@router.get("/devices")
async def list_devices() -> List[Dict[str, Any]]:
    devices = await ganglion_service.scan_devices()
    out: List[Dict[str, Any]] = []
    for d in devices:
        out.append(
            {
                "name": d.name,
                "board_id": d.board_id,
                "serial_port": d.serial_port,
                "mac_address": d.mac_address,
                "ip_address": d.ip_address,
                "is_connected": d.is_connected,
            }
        )
    return out


@router.get("/status")
async def status() -> Dict[str, Any]:
    cur = ganglion_service.current_device
    return {
        "connected": cur is not None and cur.is_connected,
        "device": None
        if cur is None
        else {
            "name": cur.name,
            "board_id": cur.board_id,
            "serial_port": cur.serial_port,
            "mac_address": cur.mac_address,
            "ip_address": cur.ip_address,
        },
        "streaming": ganglion_service.is_streaming,
        "sample_rate": ganglion_service.sample_rate,
        "emg_channels": ganglion_service.emg_channels,
        "emg_active_channel_index": settings.emg_active_channel_index,
        "emg_channels_in_pipeline": 1,
    }


@router.post("/connect")
async def connect(req: ConnectRequest) -> Dict[str, Any]:
    device = DeviceInfo(
        name=req.name or f"Board {req.board_id}",
        board_id=req.board_id,
        serial_port=req.serial_port,
        mac_address=req.mac_address,
        ip_address=req.ip_address,
        is_connected=False,
    )
    ok = await ganglion_service.connect(device)
    if not ok:
        raise HTTPException(status_code=400, detail=ganglion_service.last_error or "Failed to connect")
    return {"ok": ok}


@router.post("/connect/auto")
async def connect_auto(req: AutoConnectRequest = AutoConnectRequest()) -> Dict[str, Any]:
    """
    Convenience helper: scan nearby BLE and connect to Ganglion without manually copying an address.

    Notes:
    - On macOS, addresses can appear as UUID-like strings and may change between scans.
    - We pick the first best match by name (Ganglion/Simblee), then attempt BrainFlow connect.
    """
    try:
        from bleak import BleakScanner
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"bleak not available: {e}")

    timeout_s = float(max(2.0, min(req.timeout_s, 15.0)))
    found = await BleakScanner.discover(timeout=timeout_s)
    if not found:
        raise HTTPException(status_code=404, detail="No BLE devices found")

    # Ganglion often shows up as "Ganglion-*" or "Simblee"
    def score(d: Any) -> tuple[int, int]:
        name = (getattr(d, "name", "") or "").lower()
        # higher is better
        s = 0
        if "ganglion" in name:
            s += 3
        if "simblee" in name:
            s += 2
        # prefer stronger RSSI if provided
        rssi = getattr(d, "rssi", None)
        return (s, int(rssi) if isinstance(rssi, (int, float)) else -9999)

    candidates = [d for d in found if (getattr(d, "name", "") or "").lower() in ("simblee",) or "ganglion" in (getattr(d, "name", "") or "").lower()]
    if not candidates:
        # fall back to any device; user might have hidden name
        candidates = list(found)

    candidates.sort(key=score, reverse=True)
    pick = candidates[0]
    addr = getattr(pick, "address", None) or ""
    name = getattr(pick, "name", None) or ""
    if not addr:
        raise HTTPException(status_code=400, detail="Selected BLE device has no address")

    # IMPORTANT: On macOS, BrainFlow's Ganglion BLE path typically requires the USB dongle serial port.
    # Even if we can discover a BLE "address" via bleak, BrainFlow may still refuse to prepare the session.
    if sys.platform == "darwin":
        raise HTTPException(
            status_code=400,
            detail=(
                "Auto-connect found a likely Ganglion/Simblee BLE device, but BrainFlow on macOS typically "
                "requires a USB dongle serial port for Ganglion BLE. Without a dongle, use the Web Bluetooth "
                "bridge device (board_id -99) + /api/ingest/emg, or run the backend on a platform where "
                "BrainFlow can connect to Ganglion over native BLE."
            ),
        )

    device = DeviceInfo(
        name="OpenBCI Ganglion (BLE)",
        board_id=1,
        mac_address=str(addr),
        is_connected=False,
    )
    ok = await ganglion_service.connect(device)
    if not ok:
        raise HTTPException(status_code=400, detail=ganglion_service.last_error or "Failed to connect")
    return {"ok": True, "picked": {"name": name, "address": str(addr)}}


@router.post("/disconnect")
async def disconnect() -> Dict[str, Any]:
    ok = await ganglion_service.disconnect()
    return {"ok": ok}

