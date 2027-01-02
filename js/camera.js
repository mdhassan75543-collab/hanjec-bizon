/* ==========================================================================
   HANJEC BIZON — Camera, Webcam (getUserMedia), Upload Preview & Fullscreen
   ========================================================================== */

window.HB_CAMERA = {
  activeStream: null,
  activeObjectUrl: null,

  stopStream() {
    if (this.activeStream) {
      this.activeStream.getTracks().forEach((track) => track.stop());
      this.activeStream = null;
    }
  },

  revokeObjectUrl() {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  },

  async startWebcam(videoEl, { facingMode = 'user', onSuccess, onError } = {}) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg = 'Camera API is not supported in this browser or requires localhost/HTTPS.';
      if (onError) onError(msg);
      return;
    }

    try {
      this.stopStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      this.activeStream = stream;
      videoEl.srcObject = stream;
      await videoEl.play();
      if (onSuccess) onSuccess(stream);
    } catch (err) {
      let msg = 'Unable to access camera. Check browser permissions.';
      if (err && err.name === 'NotAllowedError') {
        msg = 'Camera permission was denied. Please allow access in your browser settings.';
      } else if (err && err.name === 'NotFoundError') {
        msg = 'No camera device was found on this system.';
      }
      if (onError) onError(msg);
    }
  },

  previewImageFile(file, imgEl, { onReady } = {}) {
    if (!file || !imgEl) return;
    this.stopStream();
    this.revokeObjectUrl();
    const url = URL.createObjectURL(file);
    this.activeObjectUrl = url;
    imgEl.src = url;
    if (onReady) onReady(file);
  },

  previewVideoFile(file, videoEl, { onReady } = {}) {
    if (!file || !videoEl) return;
    this.stopStream();
    this.revokeObjectUrl();
    const url = URL.createObjectURL(file);
    this.activeObjectUrl = url;
    videoEl.srcObject = null;
    videoEl.src = url;
    videoEl.controls = true;
    videoEl.loop = true;
    videoEl.play().catch(() => {});
    if (onReady) onReady(file);
  },

  toggleFullscreen(element) {
    if (!element) return;
    if (!document.fullscreenElement) {
      element.requestFullscreen().catch(() => {
        HB_UI.showToast('Fullscreen is not available in this context.', 'error');
      });
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }
};
