"""HANJEC BIZON — Backend CCTV / IP Camera Stream Manager (OpenCV).

Safely opens RTSP or HTTP MJPEG streams on the backend so browsers can view
frames and run real YOLO detection. Credentials in URLs are ALWAYS redacted
before returning responses, statuses, or error messages.
"""

from __future__ import annotations

import re
import threading
import time
from typing import Any
from urllib.parse import urlparse, urlunparse

import cv2
import numpy as np

from .detector import detector

ALLOWED_SCHEMES = {"rtsp", "rtsps", "http", "https"}


def sanitize_stream_url(url: str) -> str:
    """Strip any username:password credentials from a stream URL."""
    raw = (url or "").strip()
    if not raw:
        return ""
    try:
        parsed = urlparse(raw)
        if not parsed.scheme:
            return raw
        host = parsed.hostname or ""
        if parsed.port:
            host = f"{host}:{parsed.port}"
        if parsed.username or parsed.password:
            netloc = f"***:***@{host}"
        else:
            netloc = host
        sanitized = parsed._replace(netloc=netloc)
        return urlunparse(sanitized)
    except Exception:
        # Fallback regex redaction if URL parsing fails
        return re.sub(r"://[^/@]+@", "://***:***@", raw)


def validate_stream_url(url: str) -> tuple[bool, str]:
    raw = (url or "").strip()
    if not raw:
        return False, "Stream URL is required."
    parsed = urlparse(raw)
    if parsed.scheme.lower() not in ALLOWED_SCHEMES:
        return (
            False,
            f"Unsupported protocol '{parsed.scheme or 'none'}'. Use rtsp://, rtsps://, http://, or https://.",
        )
    if not parsed.hostname:
        return False, "Stream URL must include a valid host or IP address."
    return True, ""


class StreamManager:
    """Manages a single active OpenCV VideoCapture stream with clean shutdown."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._cap: cv2.VideoCapture | None = None
        self.connected: bool = False
        self.sanitized_url: str = ""
        self.name: str = ""
        self.last_error: str | None = None
        self.last_frame: np.ndarray | None = None
        self.last_frame_ts: float = 0.0
        self.width: int = 0
        self.height: int = 0

    def connect(self, url: str, name: str = "CCTV Camera") -> dict[str, Any]:
        ok, err = validate_stream_url(url)
        if not ok:
            self.last_error = err
            return {"connected": False, "error": err, "url": sanitize_stream_url(url)}

        safe_url = sanitize_stream_url(url)

        with self._lock:
            self._release_locked()
            self.name = (name or "CCTV Camera").strip()
            self.sanitized_url = safe_url
            self.last_error = None

            try:
                cap = cv2.VideoCapture(url)
                # Keep latency low when supported
                try:
                    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                except Exception:
                    pass

                if not cap.isOpened():
                    cap.release()
                    self.last_error = (
                        f"Could not open stream at {safe_url}. Verify the camera is reachable, "
                        "online on your network, and credentials are correct."
                    )
                    return {"connected": False, "error": self.last_error, "url": safe_url, "name": self.name}

                ret, frame = cap.read()
                if not ret or frame is None or frame.size == 0:
                    cap.release()
                    self.last_error = (
                        f"Connected to {safe_url} but failed to read a video frame. "
                        "Check stream path, codec (H.264/MJPEG), and firewall rules."
                    )
                    return {"connected": False, "error": self.last_error, "url": safe_url, "name": self.name}

                self._cap = cap
                self.connected = True
                self.last_frame = frame
                self.last_frame_ts = time.time()
                self.height, self.width = frame.shape[:2]

                return {
                    "connected": True,
                    "name": self.name,
                    "url": self.sanitized_url,
                    "width": self.width,
                    "height": self.height,
                    "error": None,
                }
            except Exception:
                self._release_locked()
                self.last_error = f"Unexpected error while connecting to {safe_url}."
                return {"connected": False, "error": self.last_error, "url": safe_url, "name": self.name}

    def _release_locked(self) -> None:
        if self._cap is not None:
            try:
                self._cap.release()
            except Exception:
                pass
            self._cap = None
        self.connected = False
        self.last_frame = None
        self.width = 0
        self.height = 0

    def disconnect(self) -> dict[str, Any]:
        with self._lock:
            self._release_locked()
            self.last_error = None
            return {"connected": False, "message": "Stream disconnected."}

    def status(self) -> dict[str, Any]:
        with self._lock:
            return {
                "connected": self.connected,
                "name": self.name,
                "url": self.sanitized_url,
                "width": self.width,
                "height": self.height,
                "error": self.last_error,
            }

    def read_frame_jpeg(self, run_detection: bool = False, conf: float = 0.35, category: str = "multi") -> dict[str, Any]:
        with self._lock:
            if not self.connected or self._cap is None:
                return {"success": False, "connected": False, "error": "No CCTV stream is connected."}

            ret, frame = self._cap.read()
            if not ret or frame is None or frame.size == 0:
                return {
                    "success": False,
                    "connected": True,
                    "error": "Failed to read frame from stream (camera may be temporarily unreachable).",
                }
            self.last_frame = frame
            self.last_frame_ts = time.time()
            frame_copy = frame.copy()

        ok, encoded = cv2.imencode(".jpg", frame_copy, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
        if not ok:
            return {"success": False, "connected": True, "error": "Failed to encode stream frame."}

        import base64

        payload: dict[str, Any] = {
            "success": True,
            "connected": True,
            "name": self.name,
            "url": self.sanitized_url,
            "frame": "data:image/jpeg;base64," + base64.b64encode(encoded.tobytes()).decode("ascii"),
        }

        if run_detection:
            payload["detection"] = detector.detect_frame(frame_copy, conf, category)

        return payload


stream_manager = StreamManager()
