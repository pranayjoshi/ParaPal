from __future__ import annotations

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.runtime import runtime

router = APIRouter()


@router.websocket("/ws/emg")
async def ws_emg(ws: WebSocket) -> None:
    await runtime.ws.connect(ws)
    try:
        while True:
            # Keep alive: client can send anything; we just ignore.
            await ws.receive_text()
    except WebSocketDisconnect:
        runtime.ws.disconnect(ws)
    except Exception:
        runtime.ws.disconnect(ws)

