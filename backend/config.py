"""HANJEC BIZON — Backend configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
MODELS_DIR = BASE_DIR / "models"


def _parse_origins(raw: str) -> list[str]:
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv("HB_APP_NAME", "HANJEC BIZON API")
    app_version: str = os.getenv("HB_APP_VERSION", "0.2.0")
    environment: str = os.getenv("HB_ENV", "development")
    host: str = os.getenv("HB_HOST", "127.0.0.1")
    port: int = int(os.getenv("HB_PORT", "8000"))

    # YOLO detection settings
    model_name: str = os.getenv("HB_MODEL_NAME", "yolov8n.pt")
    models_dir: Path = MODELS_DIR
    default_confidence: float = float(os.getenv("HB_DEFAULT_CONF", "0.35"))
    default_iou: float = float(os.getenv("HB_DEFAULT_IOU", "0.45"))
    max_image_size_mb: int = int(os.getenv("HB_MAX_IMAGE_MB", "15"))

    # Local frontend origins permitted via CORS
    cors_origins: list[str] = field(
        default_factory=lambda: _parse_origins(
            os.getenv(
                "HB_CORS_ORIGINS",
                "http://localhost:8000,"
                "http://127.0.0.1:8000,"
                "http://localhost:5500,"
                "http://127.0.0.1:5500,"
                "http://localhost:3000,"
                "http://127.0.0.1:3000",
            )
        )
    )


settings = Settings()
