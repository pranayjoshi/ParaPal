from __future__ import annotations

from fastapi import APIRouter

from app.api.routes_devices import router as devices_router
from app.api.routes_dataset import router as dataset_router
from app.api.routes_hardware import router as hardware_router
from app.api.routes_ingest import router as ingest_router
from app.api.routes_model import router as model_router
from app.api.routes_stream import router as stream_router
from app.api.ws_emg import router as ws_router

api_router = APIRouter()

api_router.include_router(devices_router, tags=["devices"])
api_router.include_router(stream_router, tags=["stream"])
api_router.include_router(hardware_router, tags=["hardware"])
api_router.include_router(ingest_router, tags=["ingest"])
api_router.include_router(dataset_router, tags=["dataset"])
api_router.include_router(model_router, tags=["model"])
api_router.include_router(ws_router, tags=["ws"])

