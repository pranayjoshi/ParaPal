from __future__ import annotations

import sys
from typing import Any, Dict, List, Optional

from fastapi import APIRouter

router = APIRouter()


@router.get("/hardware/serial_ports")
async def serial_ports() -> Dict[str, Any]:
    """
    Lightweight helper for macOS/Linux users to find candidate dongle ports
    (e.g. /dev/tty.* or /dev/cu.* on macOS).
    """
    ports: List[str] = []
    if sys.platform == "darwin":
        import glob

        ports = sorted(set(glob.glob("/dev/tty.*") + glob.glob("/dev/cu.*")))
    elif sys.platform.startswith("linux"):
        import glob

        ports = sorted(set(glob.glob("/dev/ttyUSB*") + glob.glob("/dev/ttyACM*") + glob.glob("/dev/rfcomm*")))
    return {"ports": ports}


@router.get("/hardware/ble_scan")
async def ble_scan(timeout_s: float = 5.0) -> Dict[str, Any]:
    """
    BLE scan using bleak. Returns nearby advertisements.
    Note: BrainFlow may still require a dongle serial port for Ganglion on macOS.
    """
    try:
        from bleak import BleakScanner
    except Exception as e:
        return {"ok": False, "error": f"bleak not available: {e}", "devices": []}

    timeout_s = float(max(1.0, min(timeout_s, 15.0)))
    found = await BleakScanner.discover(timeout=timeout_s)
    devices: List[Dict[str, Any]] = []
    for d in found:
        devices.append(
            {
                "name": d.name or "",
                "address": getattr(d, "address", ""),
                "rssi": getattr(d, "rssi", None),
            }
        )
    # Put likely OpenBCI devices first
    devices.sort(key=lambda x: (("ganglion" not in (x["name"] or "").lower()), x["name"]))
    return {"ok": True, "devices": devices}

