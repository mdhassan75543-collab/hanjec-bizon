/* ==========================================================================
   HANJEC BIZON — Camera, Webcam (getUserMedia), Device Switching & Fullscreen
   ========================================================================== */

window.HB_CAMERA = {
  activeStream: null,
  activeObjectUrl: null,
  activeVideoEl: null,

  isSupported() {
    return Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  },

  stopStream(videoEl) {
    if (this.activeStream) {
      this.activeStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      this.activeStream = null;
    }

    const target = videoEl || this.activeVideoEl;
    if (target && target.srcObject) {
      target.pause();
      target.srcObject = null;
    }
    if (!videoEl || videoEl === this.activeVideoEl) {
      this.activeVideoEl = null;
    }
  },

  revokeObjectUrl() {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  },

  async getVideoDevices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((d) => d.kind === 'videoinput');
    } catch {
      return [];
    }
  },

  mapError(err) {
    const name = err && err.name ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        code: 'permission-denied',
        title: 'Camera Permission Denied',
        message: 'Access to your camera was blocked. Allow camera permission in your browser address bar, then click Restart.'
      };
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        code: 'camera-unavailable',
        title: 'No Camera Found',
        message: 'No webcam or video input device was detected on this system. Connect a camera and click Restart.'
      };
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return {
        code: 'camera-busy',
        title: 'Camera In Use',
        message: 'Your camera appears to be in use by another app or tab. Close the other app and click Restart.'
      };
    }
    if (name === 'OverconstrainedError') {
      return {
        code: 'overconstrained',
        title: 'Camera Unavailable',
        message: 'The selected camera could not be opened with the requested settings. Try another camera from the dropdown.'
      };
    }
    return {
      code: 'error',
      title: 'Camera Error',
      message: (err && err.message) || 'Unable to start the camera. Check browser permissions and try again.'
    };
  },

  async startWebcam(videoEl, { deviceId = '', facingMode = 'user', onSuccess, onError } = {}) {
    if (!this.isSupported()) {
      const errInfo = {
        code: 'unsupported',
        title: 'Camera API Unsupported',
        message: 'This browser does not support webcam access here. Open the app via http://localhost or HTTPS in a modern browser.'
      };
      if (onError) onError(errInfo.message, errInfo);
      return null;
    }

    const buildVideoConstraints = (useExactDevice) => {
      const base = { width: { ideal: 1280 }, height: { ideal: 720 } };
      if (deviceId) {
        return { ...base, deviceId: useExactDevice ? { exact: deviceId } : deviceId };
      }
      return { ...base, facingMode };
    };

    try {
      this.stopStream(videoEl);
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: buildVideoConstraints(true),
          audio: false
        });
      } catch (innerErr) {
        // Fallback if a previously selected deviceId is no longer available
        if (deviceId && innerErr && (innerErr.name === 'OverconstrainedError' || innerErr.name === 'NotFoundError')) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode },
            audio: false
          });
        } else {
          throw innerErr;
        }
      }

      this.activeStream = stream;
      this.activeVideoEl = videoEl;
      videoEl.srcObject = stream;
      videoEl.muted = true;
      await videoEl.play();

      const track = stream.getVideoTracks()[0];
      const settings = track && track.getSettings ? track.getSettings() : {};
      const info = {
        stream,
        track,
        label: (track && track.label) || 'Default Camera',
        deviceId: settings.deviceId || deviceId || '',
        width: settings.width || 0,
        height: settings.height || 0,
        frameRate: settings.frameRate ? Math.round(settings.frameRate) : null
      };

      if (onSuccess) onSuccess(stream, info);
      return info;
    } catch (err) {
      const errInfo = this.mapError(err);
      if (onError) onError(errInfo.message, errInfo);
      return null;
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

// Always release active camera tracks when the page is closed or refreshed
window.addEventListener('beforeunload', () => window.HB_CAMERA.stopStream());
window.addEventListener('pagehide', () => window.HB_CAMERA.stopStream());
