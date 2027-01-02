"""HANJEC BIZON — Real-time Ultralytics YOLO + OpenCV Object Detector."""

from __future__ import annotations

import base64
import threading
import time
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from .config import PROJECT_ROOT, settings

VEHICLE_LABELS = {
    "bicycle",
    "car",
    "motorcycle",
    "airplane",
    "bus",
    "train",
    "truck",
    "boat",
}

ANIMAL_LABELS = {
    "bird",
    "cat",
    "dog",
    "horse",
    "sheep",
    "cow",
    "elephant",
    "bear",
    "zebra",
    "giraffe",
}

RECOMMENDED_MODELS = ["yolov8n.pt", "yolo11n.pt", "yolov8s.pt"]


def classify_category(label: str) -> str:
    lower = label.lower()
    if lower == "person":
        return "humans"
    if lower in VEHICLE_LABELS:
        return "vehicles"
    if lower in ANIMAL_LABELS:
        return "animals"
    return "general"


class YoloDetector:
    """Thread-safe wrapper around Ultralytics YOLO with OpenCV frame decoding."""

    def __init__(self, model_name: str | None = None) -> None:
        self.model_name = model_name or settings.model_name
        self.model: Any = None
        self.device: str = "cpu"
        self.status: str = "not_loaded"
        self.load_error: str | None = None
        self._lock = threading.Lock()
        self._infer_lock = threading.Lock()

    def _resolve_model_path(self) -> Path | None:
        """Look for existing local weights before allowing Ultralytics to download."""
        candidates = [
            settings.models_dir / self.model_name,
            PROJECT_ROOT / self.model_name,
            Path(self.model_name),
        ]
        for path in candidates:
            if path.is_file():
                return path.resolve()
        return None

    def list_local_models(self) -> list[str]:
        found: set[str] = set()
        for folder in (settings.models_dir, PROJECT_ROOT):
            if folder.exists():
                for ext in ("*.pt", "*.onnx", "*.engine"):
                    for p in folder.glob(ext):
                        found.add(p.name)
        return sorted(found)

    def load(self) -> bool:
        """Load the YOLO model onto CUDA if available, otherwise CPU."""
        with self._lock:
            if self.model is not None:
                return True

            self.status = "loading"
            self.load_error = None
            try:
                import torch
                from ultralytics import YOLO

                self.device = "cuda:0" if torch.cuda.is_available() else "cpu"
                settings.models_dir.mkdir(parents=True, exist_ok=True)

                existing_path = self._resolve_model_path()
                target = str(existing_path) if existing_path else str(settings.models_dir / self.model_name)

                model = YOLO(target)
                model.to(self.device)

                # Short warm-up pass with a blank frame for stable first-frame latency
                dummy = np.zeros((320, 320, 3), dtype=np.uint8)
                with self._infer_lock:
                    model.predict(source=dummy, conf=0.5, verbose=False, device=self.device)

                self.model = model
                self.status = "ready"
                return True
            except Exception as exc:
                self.model = None
                self.status = "error"
                self.load_error = str(exc)
                return False

    @property
    def is_loaded(self) -> bool:
        return self.model is not None

    @staticmethod
    def decode_image_bytes(data: bytes) -> np.ndarray:
        """Decode raw JPEG/PNG/WEBP bytes into a BGR OpenCV image."""
        if not data:
            raise ValueError("Empty image payload.")
        arr = np.frombuffer(data, dtype=np.uint8)
        frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if frame is None or frame.size == 0:
            raise ValueError("Invalid or unsupported image data.")
        return frame

    @staticmethod
    def decode_base64_frame(payload: str) -> np.ndarray:
        """Decode a base64 string (with or without data URI prefix) to BGR image."""
        if not payload:
            raise ValueError("Empty base64 frame.")
        encoded = payload.split(",", 1)[1] if "," in payload else payload
        try:
            raw = base64.b64decode(encoded, validate=False)
        except Exception as exc:
            raise ValueError("Malformed base64 frame data.") from exc
        return YoloDetector.decode_image_bytes(raw)

    def detect_frame(
        self,
        frame: np.ndarray,
        confidence: float | None = None,
        category_filter: str = "multi",
    ) -> dict[str, Any]:
        """Run YOLO inference on a BGR OpenCV image and return normalized results."""
        if self.model is None:
            if not self.load():
                raise RuntimeError(self.load_error or "YOLO model failed to load.")

        height, width = frame.shape[:2]
        if width <= 0 or height <= 0:
            raise ValueError("Invalid frame dimensions.")

        conf = settings.default_confidence if confidence is None else max(0.05, min(0.99, float(confidence)))
        active_filter = (category_filter or "multi").strip().lower()

        t0 = time.perf_counter()
        with self._infer_lock:
            results = self.model.predict(
                source=frame,
                conf=conf,
                iou=settings.default_iou,
                verbose=False,
                device=self.device,
            )
        inference_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        detections: list[dict[str, Any]] = []
        counts = {"humans": 0, "vehicles": 0, "animals": 0, "general": 0}

        if results:
            result = results[0]
            names = result.names or {}
            boxes = result.boxes
            if boxes is not None and len(boxes) > 0:
                xyxy_list = boxes.xyxy.cpu().numpy()
                conf_list = boxes.conf.cpu().numpy()
                cls_list = boxes.cls.cpu().numpy().astype(int)

                for (x1, y1, x2, y2), score, cls_id in zip(xyxy_list, conf_list, cls_list):
                    label = str(names.get(int(cls_id), f"class_{int(cls_id)}"))
                    category = classify_category(label)

                    if active_filter in {"humans", "vehicles", "animals", "general"} and category != active_filter:
                        continue

                    nx1 = max(0.0, min(1.0, float(x1) / width))
                    ny1 = max(0.0, min(1.0, float(y1) / height))
                    nx2 = max(0.0, min(1.0, float(x2) / width))
                    ny2 = max(0.0, min(1.0, float(y2) / height))

                    detections.append(
                        {
                            "label": label,
                            "class_id": int(cls_id),
                            "category": category,
                            "confidence": round(float(score), 4),
                            "bbox": {
                                "x": round(nx1, 5),
                                "y": round(ny1, 5),
                                "w": round(max(0.0, nx2 - nx1), 5),
                                "h": round(max(0.0, ny2 - ny1), 5),
                            },
                        }
                    )
                    counts[category] += 1

        return {
            "success": True,
            "model": self.model_name,
            "device": self.device,
            "image_width": int(width),
            "image_height": int(height),
            "inference_ms": inference_ms,
            "total": len(detections),
            "counts": counts,
            "detections": detections,
        }


detector = YoloDetector()
