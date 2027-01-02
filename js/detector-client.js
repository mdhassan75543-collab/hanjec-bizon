/* ==========================================================================
   HANJEC BIZON — Real-Time YOLO Backend WebSocket & REST Client
   ========================================================================== */

window.HB_DETECTOR = {
  apiBase: 'http://127.0.0.1:8000',
  wsBase: 'ws://127.0.0.1:8000',
  ws: null,
  running: false,
  inFlight: false,
  frameTimer: null,
  captureCanvas: document.createElement('canvas'),
  captureCtx: null,
  lastInferenceMs: null,

  categoryColors: {
    humans: '#ff4757',
    vehicles: '#00e676',
    animals: '#ffb300',
    general: '#a855f7'
  },

  async checkHealth() {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(`${this.apiBase}/api/health`, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) return { online: false, status: 'error' };
      const data = await res.json();
      return { online: true, ...data };
    } catch {
      return { online: false, status: 'offline' };
    }
  },

  async detectImageFile(file, { conf = 0.35, category = 'multi' } = {}) {
    const form = new FormData();
    form.append('file', file);
    const url = `${this.apiBase}/api/detect/image?conf=${encodeURIComponent(conf)}&category=${encodeURIComponent(category)}`;
    const res = await fetch(url, { method: 'POST', body: form });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
      throw new Error(err.detail || 'Image detection failed.');
    }
    return res.json();
  },

  start({ videoEl, canvasEl, conf = 0.35, category = 'multi', onStatus, onResult, onError } = {}) {
    this.stop(canvasEl);

    if (!videoEl || !canvasEl) {
      if (onError) onError('Video or overlay canvas is missing.');
      return;
    }

    this.running = true;
    this.inFlight = false;
    this.captureCtx = this.captureCanvas.getContext('2d');

    if (onStatus) onStatus('connecting', 'Connecting to AI backend...');

    const wsUrl = `${this.wsBase}/ws/detect?conf=${encodeURIComponent(conf)}&category=${encodeURIComponent(category)}`;
    let socket;
    try {
      socket = new WebSocket(wsUrl);
      socket.binaryType = 'arraybuffer';
    } catch (err) {
      this.running = false;
      if (onStatus) onStatus('offline', 'AI backend unreachable');
      if (onError) onError(err.message || 'Unable to open WebSocket connection.');
      return;
    }

    this.ws = socket;

    socket.onopen = () => {
      if (!this.running) return;
      if (onStatus) onStatus('connected', 'AI Detection Active');
      this._scheduleNextFrame(videoEl);
    };

    socket.onmessage = (event) => {
      this.inFlight = false;
      if (!this.running) return;

      let payload;
      try {
        payload = JSON.parse(event.data);
      } catch {
        return;
      }

      if (payload.skipped) {
        this._scheduleNextFrame(videoEl, 60);
        return;
      }

      if (!payload.success) {
        if (onError && payload.error) onError(payload.error);
        this._scheduleNextFrame(videoEl, 250);
        return;
      }

      this.lastInferenceMs = payload.inference_ms;
      this.drawDetections(canvasEl, videoEl, payload.detections || []);
      if (onResult) onResult(payload);
      this._scheduleNextFrame(videoEl, 20);
    };

    socket.onerror = () => {
      if (!this.running) return;
      if (onStatus) onStatus('offline', 'AI backend offline');
      if (onError) onError('Unable to connect to the Python AI backend at ws://127.0.0.1:8000/ws/detect.');
    };

    socket.onclose = () => {
      this.inFlight = false;
      if (this.frameTimer) {
        clearTimeout(this.frameTimer);
        this.frameTimer = null;
      }
      if (this.running) {
        this.running = false;
        this.clearCanvas(canvasEl);
        if (onStatus) onStatus('offline', 'Disconnected from AI backend');
      }
    };
  },

  sendConfig({ conf, category } = {}) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const msg = {};
    if (typeof conf === 'number') msg.conf = conf;
    if (typeof category === 'string') msg.category = category;
    this.ws.send(JSON.stringify(msg));
  },

  stop(canvasEl) {
    this.running = false;
    this.inFlight = false;
    if (this.frameTimer) {
      clearTimeout(this.frameTimer);
      this.frameTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    if (canvasEl) this.clearCanvas(canvasEl);
  },

  _scheduleNextFrame(videoEl, delayMs = 10) {
    if (!this.running) return;
    if (this.frameTimer) clearTimeout(this.frameTimer);
    this.frameTimer = setTimeout(() => this._sendFrame(videoEl), delayMs);
  },

  _sendFrame(videoEl) {
    if (!this.running || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (this.inFlight) return;
    if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
      this._scheduleNextFrame(videoEl, 120);
      return;
    }

    const maxW = 640;
    const scale = Math.min(1, maxW / videoEl.videoWidth);
    const targetW = Math.round(videoEl.videoWidth * scale);
    const targetH = Math.round(videoEl.videoHeight * scale);

    if (this.captureCanvas.width !== targetW || this.captureCanvas.height !== targetH) {
      this.captureCanvas.width = targetW;
      this.captureCanvas.height = targetH;
    }

    this.captureCtx.drawImage(videoEl, 0, 0, targetW, targetH);
    this.inFlight = true;

    this.captureCanvas.toBlob(
      (blob) => {
        if (!blob || !this.running || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
          this.inFlight = false;
          return;
        }
        blob
          .arrayBuffer()
          .then((buf) => {
            if (!this.running || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
              this.inFlight = false;
              return;
            }
            this.ws.send(buf);
          })
          .catch(() => {
            this.inFlight = false;
          });
      },
      'image/jpeg',
      0.72
    );
  },

  clearCanvas(canvasEl) {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
  },

  drawDetections(canvasEl, videoEl, detections) {
    if (!canvasEl || !videoEl) return;
    const rect = canvasEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);

    if (canvasEl.width !== width * dpr || canvasEl.height !== height * dpr) {
      canvasEl.width = width * dpr;
      canvasEl.height = height * dpr;
    }

    const ctx = canvasEl.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Account for object-fit: cover cropping on <video>
    const vw = videoEl.videoWidth || width;
    const vh = videoEl.videoHeight || height;
    const scale = Math.max(width / vw, height / vh);
    const drawW = vw * scale;
    const drawH = vh * scale;
    const offsetX = (width - drawW) / 2;
    const offsetY = (height - drawH) / 2;

    ctx.font = '600 12px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';

    detections.forEach((det) => {
      const box = det.bbox || { x: 0, y: 0, w: 0, h: 0 };
      const x = offsetX + box.x * drawW;
      const y = offsetY + box.y * drawH;
      const w = box.w * drawW;
      const h = box.h * drawH;
      const color = this.categoryColors[det.category] || '#00e676';
      const pct = Math.round((det.confidence || 0) * 1000) / 10;
      const labelText = `${det.label} ${pct.toFixed(1)}%`;

      // Bounding box
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(x, y, w, h);

      // Subtle fill
      ctx.fillStyle = `${color}18`;
      ctx.fillRect(x, y, w, h);

      // Label pill
      const padX = 7;
      const textW = ctx.measureText(labelText).width;
      const pillW = textW + padX * 2;
      const pillH = 20;
      const pillY = y >= pillH + 2 ? y - pillH : y + 2;

      ctx.fillStyle = color;
      ctx.fillRect(x, pillY, pillW, pillH);

      ctx.fillStyle = det.category === 'humans' || det.category === 'general' ? '#ffffff' : '#04150c';
      ctx.fillText(labelText, x + padX, pillY + pillH / 2 + 0.5);
    });
  },

  drawImageDetections(canvasEl, imgEl, detections, fit = 'cover') {
    if (!canvasEl || !imgEl) return;
    const rect = canvasEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);

    if (canvasEl.width !== width * dpr || canvasEl.height !== height * dpr) {
      canvasEl.width = width * dpr;
      canvasEl.height = height * dpr;
    }

    const ctx = canvasEl.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const iw = imgEl.naturalWidth || width;
    const ih = imgEl.naturalHeight || height;
    const scale = fit === 'contain' ? Math.min(width / iw, height / ih) : Math.max(width / iw, height / ih);
    const drawW = iw * scale;
    const drawH = ih * scale;
    const offsetX = (width - drawW) / 2;
    const offsetY = (height - drawH) / 2;

    ctx.font = '600 12px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';

    detections.forEach((det) => {
      const box = det.bbox || { x: 0, y: 0, w: 0, h: 0 };
      const x = offsetX + box.x * drawW;
      const y = offsetY + box.y * drawH;
      const w = box.w * drawW;
      const h = box.h * drawH;
      const color = this.categoryColors[det.category] || '#00e676';
      const pct = Math.round((det.confidence || 0) * 1000) / 10;
      const labelText = `${det.label} ${pct.toFixed(1)}%`;

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(x, y, w, h);

      ctx.fillStyle = `${color}18`;
      ctx.fillRect(x, y, w, h);

      const padX = 7;
      const textW = ctx.measureText(labelText).width;
      const pillW = textW + padX * 2;
      const pillH = 20;
      const pillY = y >= pillH + 2 ? y - pillH : y + 2;

      ctx.fillStyle = color;
      ctx.fillRect(x, pillY, pillW, pillH);

      ctx.fillStyle = det.category === 'humans' || det.category === 'general' ? '#ffffff' : '#04150c';
      ctx.fillText(labelText, x + padX, pillY + pillH / 2 + 0.5);
    });
  },

  async connectStream({ name, url }) {
    const res = await fetch(`${this.apiBase}/api/stream/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, url })
    });
    const data = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
    if (!res.ok) {
      throw new Error(data.detail || data.error || 'Failed to connect to CCTV stream.');
    }
    return data;
  },

  async disconnectStream() {
    const res = await fetch(`${this.apiBase}/api/stream/disconnect`, { method: 'POST' });
    return res.json().catch(() => ({ connected: false }));
  },

  async fetchStreamFrame({ detect = false, conf = 0.35, category = 'multi' } = {}) {
    const qs = `detect=${detect ? 'true' : 'false'}&conf=${encodeURIComponent(conf)}&category=${encodeURIComponent(category)}`;
    const res = await fetch(`${this.apiBase}/api/stream/frame?${qs}`);
    const data = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
    if (!res.ok) {
      throw new Error(data.detail || data.error || 'Failed to read stream frame.');
    }
    return data;
  }
};
