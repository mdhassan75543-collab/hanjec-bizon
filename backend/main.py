"""HANJEC BIZON — Phase 2 FastAPI Backend (YOLO + OpenCV + WebSocket)."""

from __future__ import annotations

import asyncio
import json
import platform
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, File, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from pydantic import BaseModel, Field

from .config import settings
from .detector import RECOMMENDED_MODELS, detector
from .schemas import DetectionResponse, HealthResponse, ModelsResponse
from .stream_proxy import stream_manager


class StreamConnectRequest(BaseModel):
    name: str = Field(default="CCTV Camera", max_length=100)
    url: str = Field(..., min_length=4, max_length=512)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Pre-load local weights if already present (non-fatal if absent/offline)
    if detector.list_local_models():
        await asyncio.to_thread(detector.load)
    yield
    stream_manager.disconnect()


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "AI-Powered Visual Intelligence & Detection Platform backend. "
        "Provides real-time Ultralytics YOLO + OpenCV object detection via REST and WebSocket."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/", tags=["Root"])
async def root() -> dict[str, str]:
    """Basic root endpoint confirming the API is reachable."""
    return {
        "service": settings.app_name,
        "version": settings.app_version,
        "health": "/api/health",
        "models": "/api/models",
        "detect_image": "/api/detect/image",
        "ws_detect": "/ws/detect",
        "docs": "/docs",
    }


@app.get("/api/health", response_model=HealthResponse, tags=["Health"])
async def health_check() -> HealthResponse:
    """Return service health and YOLO engine status."""
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        python_version=platform.python_version(),
        timestamp=datetime.now(timezone.utc).isoformat(),
        detection_engine=detector.status,
        model_name=detector.model_name,
        device=detector.device if detector.is_loaded else None,
    )


@app.get("/api/models", response_model=ModelsResponse, tags=["Models"])
async def get_models() -> ModelsResponse:
    """List local model weights, recommended models, and active detector state."""
    return ModelsResponse(
        active_model=detector.model_name,
        loaded=detector.is_loaded,
        status=detector.status,
        device=detector.device,
        available_local=detector.list_local_models(),
        recommended=RECOMMENDED_MODELS,
        error=detector.load_error,
    )


@app.post("/api/detect/image", response_model=DetectionResponse, tags=["Detection"])
async def detect_image(
    file: UploadFile = File(..., description="Image file (JPG, PNG, WEBP)"),
    conf: float = Query(default=settings.default_confidence, ge=0.05, le=0.99),
    category: str = Query(default="multi", description="multi | humans | vehicles | animals | general"),
) -> DetectionResponse:
    """Run real YOLO object detection on an uploaded image."""
    raw = await file.read()
    max_bytes = settings.max_image_size_mb * 1024 * 1024
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")
    if len(raw) > max_bytes:
        raise HTTPException(status_code=413, detail=f"Image exceeds {settings.max_image_size_mb} MB limit.")

    try:
        frame = detector.decode_image_bytes(raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        result = await asyncio.to_thread(detector.detect_frame, frame, conf, category)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Detection error: {exc}") from exc

    return DetectionResponse(**result)


@app.websocket("/ws/detect")
async def websocket_detect(websocket: WebSocket) -> None:
    """
    Real-time object detection WebSocket.

    Accepts either:
    - Binary JPEG/PNG/WEBP frame bytes
    - JSON text: {"frame": "<data-url-or-base64>", "conf": 0.35, "category": "multi"}

    Uses single-frame in-flight gating so repeated frames never build an unbounded queue.
    """
    await websocket.accept()
    conf = settings.default_confidence
    category = "multi"
    processing = False

    # Check query parameters for initial defaults
    if "conf" in websocket.query_params:
        try:
            conf = max(0.05, min(0.99, float(websocket.query_params["conf"])))
        except ValueError:
            pass
    if "category" in websocket.query_params:
        category = websocket.query_params["category"]

    try:
        while True:
            message = await websocket.receive()
            if message.get("type") == "websocket.disconnect":
                break

            frame_bytes: bytes | None = None
            frame_b64: str | None = None

            if "bytes" in message and message["bytes"] is not None:
                frame_bytes = message["bytes"]
            elif "text" in message and message["text"]:
                try:
                    data = json.loads(message["text"])
                except json.JSONDecodeError:
                    await websocket.send_json({"success": False, "error": "Invalid JSON payload."})
                    continue

                if "conf" in data:
                    try:
                        conf = max(0.05, min(0.99, float(data["conf"])))
                    except (TypeError, ValueError):
                        pass
                if "category" in data and isinstance(data["category"], str):
                    category = data["category"]

                # Config-only message (no frame attached)
                if "frame" not in data:
                    await websocket.send_json(
                        {"success": True, "type": "config_ack", "conf": conf, "category": category}
                    )
                    continue
                frame_b64 = data["frame"]

            if frame_bytes is None and frame_b64 is None:
                continue

            # Drop frame if previous inference is still running (prevents lag buildup)
            if processing:
                await websocket.send_json({"success": True, "skipped": True, "reason": "busy"})
                continue

            processing = True
            try:
                if frame_bytes is not None:
                    frame = detector.decode_image_bytes(frame_bytes)
                else:
                    frame = detector.decode_base64_frame(frame_b64 or "")

                result = await asyncio.to_thread(detector.detect_frame, frame, conf, category)
                await websocket.send_json(result)
            except ValueError as exc:
                await websocket.send_json({"success": False, "error": str(exc)})
            except RuntimeError as exc:
                await websocket.send_json({"success": False, "error": str(exc), "code": "model_error"})
            except Exception as exc:
                await websocket.send_json({"success": False, "error": f"Inference failed: {exc}"})
            finally:
                processing = False

    except WebSocketDisconnect:
        return
    except Exception:
        return


# --------------------------------------------------------------------------
# CCTV / IP Camera Stream Proxy Endpoints (Phase 3)
# --------------------------------------------------------------------------
@app.post("/api/stream/connect", tags=["CCTV Stream"])
async def connect_stream(body: StreamConnectRequest) -> dict:
    """Connect the backend OpenCV VideoCapture proxy to an RTSP/HTTP stream.
    Credentials in stream URLs are never logged or returned in responses.
    """
    result = await asyncio.to_thread(stream_manager.connect, body.url, body.name)
    if not result.get("connected"):
        raise HTTPException(status_code=400, detail=result.get("error", "Unable to connect to stream."))
    return result


@app.post("/api/stream/disconnect", tags=["CCTV Stream"])
async def disconnect_stream() -> dict:
    """Release the active CCTV stream handle."""
    return await asyncio.to_thread(stream_manager.disconnect)


@app.get("/api/stream/status", tags=["CCTV Stream"])
async def get_stream_status() -> dict:
    """Return sanitized CCTV stream connection status."""
    return stream_manager.status()


@app.get("/api/stream/frame", tags=["CCTV Stream"])
async def get_stream_frame(
    detect: bool = Query(default=False, description="Run YOLO detection on this frame"),
    conf: float = Query(default=settings.default_confidence, ge=0.05, le=0.99),
    category: str = Query(default="multi", description="multi | humans | vehicles | animals | general"),
) -> dict:
    """Fetch the latest JPEG frame from the connected CCTV stream (optionally with YOLO)."""
    try:
        result = await asyncio.to_thread(stream_manager.read_frame_jpeg, detect, conf, category)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    if not result.get("success"):
        status_code = 404 if not result.get("connected") else 502
        raise HTTPException(status_code=status_code, detail=result.get("error", "Unable to read stream frame."))
    return result
