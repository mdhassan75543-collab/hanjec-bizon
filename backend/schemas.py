"""HANJEC BIZON — Pydantic request/response schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str = Field(..., examples=["ok"])
    service: str = Field(..., examples=["HANJEC BIZON API"])
    version: str = Field(..., examples=["0.2.0"])
    environment: str = Field(..., examples=["development"])
    python_version: str = Field(..., examples=["3.13.15"])
    timestamp: str = Field(..., description="UTC ISO-8601 timestamp")
    detection_engine: str = Field(
        ...,
        description="Status of the YOLO detection engine: ready, loading, not_loaded, or error.",
    )
    model_name: str | None = Field(default=None)
    device: str | None = Field(default=None)


class BoundingBox(BaseModel):
    x: float = Field(..., ge=0.0, le=1.0, description="Normalized left coordinate")
    y: float = Field(..., ge=0.0, le=1.0, description="Normalized top coordinate")
    w: float = Field(..., ge=0.0, le=1.0, description="Normalized box width")
    h: float = Field(..., ge=0.0, le=1.0, description="Normalized box height")


class DetectionItem(BaseModel):
    label: str
    class_id: int
    category: str = Field(..., description="humans | vehicles | animals | general")
    confidence: float = Field(..., ge=0.0, le=1.0)
    bbox: BoundingBox


class DetectionCounts(BaseModel):
    humans: int = 0
    vehicles: int = 0
    animals: int = 0
    general: int = 0


class DetectionResponse(BaseModel):
    success: bool = True
    model: str
    device: str
    image_width: int
    image_height: int
    inference_ms: float
    total: int
    counts: DetectionCounts
    detections: list[DetectionItem]


class ModelsResponse(BaseModel):
    active_model: str
    loaded: bool
    status: str
    device: str
    available_local: list[str]
    recommended: list[str]
    error: str | None = None
