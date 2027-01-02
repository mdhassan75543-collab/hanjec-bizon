/* ==========================================================================
   HANJEC BIZON — Main Application Controller
   ========================================================================== */

(function () {
  const STORAGE_KEY = 'hanjec_bizon_settings_v1';

  const state = {
    currentPage: 'dashboard',
    dashboardRange: 'today',
    analyticsRange: 'today',
    dashboardSource: 'webcam',
    cameraStatus: 'idle',
    aiActive: false,
    backendOnline: false,
    selectedDeviceId: '',
    availableCameras: [],
    selectedCategory: 'multi',
    selectedSource: 'webcam',
    mobileFacing: 'environment',
    detAiActive: false,
    detImageFile: null,
    detVideoLoaded: false,
    detCctvConnected: false,
    detCctvAiActive: false,
    detCctvTimer: null,
    customLabels: '',
    showDemoBoxes: false,
    notifications: HB_DATA.notifications.map((n) => ({ ...n })),
    settings: loadSettings()
  };

  function loadSettings() {
    const defaults = {
      confidence: 65,
      fpsLimit: 30,
      showOverlay: true,
      soundAlerts: false,
      autoSaveConfig: true,
      privacyMask: true,
      themeGlow: true
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
    } catch {
      return defaults;
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
    } catch {
      // Ignore storage quota errors
    }
  }

  /* ------------------------------------------------------------------------
     Navigation & Mobile Sidebar
     ------------------------------------------------------------------------ */
  function navigateTo(page, opts = {}) {
    state.currentPage = page;

    document.querySelectorAll('.page-view').forEach((view) => {
      view.classList.toggle('active', view.dataset.page === page);
    });

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === page);
    });

    if (page === 'detection') {
      if (opts.category) state.selectedCategory = opts.category;
      if (opts.source) state.selectedSource = opts.source;
      syncDetectionUI();
    }

    if (page === 'analytics') {
      renderAnalyticsPage();
    }

    closeMobileSidebar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openMobileSidebar() {
    document.getElementById('sidebar')?.classList.add('open');
    document.getElementById('sidebarBackdrop')?.classList.add('open');
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar')?.classList.remove('open');
    document.getElementById('sidebarBackdrop')?.classList.remove('open');
  }

  /* ------------------------------------------------------------------------
     Dashboard Initialization
     ------------------------------------------------------------------------ */
  function renderDashboard() {
    // Stats
    const stats = HB_DATA.statsByRange[state.dashboardRange];
    HB_UI.renderStatsGrid(document.getElementById('dashboardStatsGrid'), stats);

    // Keep fake bounding boxes hidden on Live Detection Feed
    const dashBboxLayer = document.getElementById('dashBboxLayer');
    if (dashBboxLayer) {
      dashBboxLayer.innerHTML = '';
      dashBboxLayer.classList.add('hidden');
    }

    // Features Grid
    const featuresEl = document.getElementById('featuresGrid');
    if (featuresEl) {
      featuresEl.innerHTML = HB_DATA.features
        .map(
          (f) => `
          <button type="button" class="feature-tile" data-feature-page="${f.targetPage}" data-feature-cat="${f.category || ''}" data-feature-src="${f.source || ''}">
            ${HB_ICONS[f.icon] || HB_ICONS.cube}
            <span>${f.label.replace('\n', '<br>')}</span>
          </button>`
        )
        .join('');

      featuresEl.querySelectorAll('.feature-tile').forEach((btn) => {
        btn.addEventListener('click', () => {
          navigateTo(btn.dataset.featurePage, {
            category: btn.dataset.featureCat || undefined,
            source: btn.dataset.featureSrc || undefined
          });
        });
      });
    }
  }

  function setDashboardCameraUI(status, { title, detail, badgeText, statusText, fpsText } = {}) {
    state.cameraStatus = status;
    const img = document.getElementById('dashFeedImg');
    const video = document.getElementById('dashFeedVideo');
    const empty = document.getElementById('dashFeedEmpty');
    const spinner = document.getElementById('dashStateSpinner');
    const stateIcon = document.getElementById('dashStateIcon');
    const emptyTitle = document.getElementById('dashEmptyTitle');
    const emptyText = document.getElementById('dashEmptyText');
    const heroStartBtn = document.getElementById('dashHeroStartBtn');
    const switchDemoBtn = document.getElementById('dashSwitchDemoBtn');
    const badge = document.getElementById('dashLiveBadge');
    const badgeLabel = document.getElementById('dashLiveBadgeText');
    const statusLabel = document.getElementById('dashStatusText');
    const fpsEl = document.getElementById('dashFpsValue');
    const scanline = document.getElementById('dashScanline');
    const bboxLayer = document.getElementById('dashBboxLayer');
    const startBtn = document.getElementById('dashStartCamBtn');
    const stopBtn = document.getElementById('dashStopCamBtn');
    const restartBtn = document.getElementById('dashRestartCamBtn');
    const modeBadge = document.getElementById('dashFeedModeBadge');
    const feedNote = document.getElementById('dashFeedNote');

    // Always keep fake bounding boxes hidden on Live Detection Feed
    if (bboxLayer) {
      bboxLayer.innerHTML = '';
      bboxLayer.classList.add('hidden');
    }

    if (video) video.classList.add('hidden');
    if (img) img.classList.add('hidden');
    if (empty) empty.classList.add('hidden');
    if (spinner) spinner.classList.add('hidden');
    if (stateIcon) stateIcon.classList.remove('hidden');
    if (scanline) scanline.classList.add('hidden');
    if (badge) badge.classList.remove('is-demo', 'is-offline');

    if (status === 'live') {
      video?.classList.remove('hidden');
      scanline?.classList.remove('hidden');
      if (badgeLabel) badgeLabel.textContent = badgeText || 'LIVE';
      if (statusLabel) statusLabel.textContent = statusText || 'Live Camera Active (AI detection not yet integrated)';
      if (fpsEl) fpsEl.textContent = fpsText || 'FPS: --';
      if (startBtn) startBtn.disabled = true;
      if (stopBtn) stopBtn.disabled = false;
      if (restartBtn) restartBtn.disabled = false;
      if (modeBadge) {
        modeBadge.className = 'badge badge-emerald';
        modeBadge.textContent = 'Live Webcam';
      }
      if (feedNote) {
        feedNote.innerHTML = 'Live webcam stream active via <code>getUserMedia()</code>. Object detection is not yet active — AI inference will be integrated separately.';
      }
      return;
    }

    if (status === 'demo') {
      img?.classList.remove('hidden');
      badge?.classList.add('is-demo');
      if (badgeLabel) badgeLabel.textContent = 'DEMO MODE';
      if (statusLabel) statusLabel.textContent = 'Optional Demo Footage (No AI detection active)';
      if (fpsEl) fpsEl.textContent = 'FPS: --';
      if (startBtn) startBtn.disabled = false;
      if (stopBtn) stopBtn.disabled = true;
      if (restartBtn) restartBtn.disabled = true;
      if (modeBadge) {
        modeBadge.className = 'badge badge-sample';
        modeBadge.textContent = 'Demo Footage';
      }
      if (feedNote) {
        feedNote.textContent = 'Showing optional static demo footage. Switch back to Live Webcam to use your camera.';
      }
      return;
    }

    // Empty / loading / error / idle states
    empty?.classList.remove('hidden');
    badge?.classList.add('is-offline');
    if (fpsEl) fpsEl.textContent = fpsText || 'FPS: --';

    if (status === 'loading') {
      spinner?.classList.remove('hidden');
      stateIcon?.classList.add('hidden');
      if (emptyTitle) emptyTitle.textContent = title || 'Starting Camera...';
      if (emptyText) emptyText.textContent = detail || 'Waiting for browser camera permission...';
      if (heroStartBtn) heroStartBtn.classList.add('hidden');
      if (switchDemoBtn) switchDemoBtn.classList.add('hidden');
      if (badgeLabel) badgeLabel.textContent = 'LOADING';
      if (statusLabel) statusLabel.textContent = 'Requesting camera access...';
      if (startBtn) startBtn.disabled = true;
      if (stopBtn) stopBtn.disabled = false;
      if (restartBtn) restartBtn.disabled = true;
      return;
    }

    if (heroStartBtn) {
      heroStartBtn.classList.remove('hidden');
      heroStartBtn.textContent = status === 'idle' ? 'Start Camera' : 'Retry Camera';
    }
    if (switchDemoBtn) switchDemoBtn.classList.remove('hidden');
    if (emptyTitle) emptyTitle.textContent = title || 'Webcam Ready';
    if (emptyText) emptyText.textContent = detail || 'Click Start Camera to enable your live webcam preview directly inside this feed.';
    if (badgeLabel) badgeLabel.textContent = badgeText || 'CAMERA OFF';
    if (statusLabel) statusLabel.textContent = statusText || 'Camera Off — AI Detection Not Active';
    if (startBtn) startBtn.disabled = false;
    if (stopBtn) stopBtn.disabled = true;
    if (restartBtn) restartBtn.disabled = false;
    if (modeBadge) {
      modeBadge.className = 'badge badge-info';
      modeBadge.textContent = 'Webcam Mode';
    }
  }

  async function refreshCameraDevices(selectedId = '') {
    const select = document.getElementById('dashCameraDeviceSelect');
    if (!select) return;

    const devices = await HB_CAMERA.getVideoDevices();
    state.availableCameras = devices;

    if (!devices.length) {
      select.innerHTML = '<option value="">Default Camera</option>';
      select.disabled = true;
      return;
    }

    select.disabled = false;
    select.innerHTML = devices
      .map((dev, index) => {
        const label = dev.label || `Camera ${index + 1}`;
        const isSelected = selectedId ? dev.deviceId === selectedId : index === 0;
        return `<option value="${dev.deviceId}" ${isSelected ? 'selected' : ''}>${label}</option>`;
      })
      .join('');

    if (selectedId && devices.some((d) => d.deviceId === selectedId)) {
      state.selectedDeviceId = selectedId;
    } else {
      state.selectedDeviceId = devices[0].deviceId || '';
    }
  }

  async function startDashboardCamera(deviceIdOverride) {
    const sourceSelect = document.getElementById('dashSourceSelect');
    if (sourceSelect && sourceSelect.value !== 'webcam') {
      sourceSelect.value = 'webcam';
    }
    state.dashboardSource = 'webcam';

    const video = document.getElementById('dashFeedVideo');
    if (!video) return;

    const targetDeviceId = typeof deviceIdOverride === 'string' ? deviceIdOverride : state.selectedDeviceId;

    setDashboardCameraUI('loading', {
      title: 'Requesting Camera Access',
      detail: 'Please allow camera permission in your browser prompt to start the live preview.'
    });

    await HB_CAMERA.startWebcam(video, {
      deviceId: targetDeviceId,
      facingMode: 'user',
      onSuccess: async (_stream, info) => {
        state.selectedDeviceId = info.deviceId || targetDeviceId || '';
        const fpsLabel = info.frameRate ? `FPS: ${info.frameRate}` : 'FPS: LIVE';
        const resText = info.width && info.height ? ` (${info.width}×${info.height})` : '';
        setDashboardCameraUI('live', {
          badgeText: 'LIVE',
          statusText: `${info.label}${resText} • Click AI Detection to analyze`,
          fpsText: fpsLabel
        });
        updateAiButtonUI();
        await refreshCameraDevices(state.selectedDeviceId);
        HB_UI.showToast(`Live camera started: ${info.label}`);
      },
      onError: (msg, errInfo) => {
        const code = errInfo && errInfo.code ? errInfo.code : 'error';
        const badgeText =
          code === 'permission-denied' ? 'PERMISSION DENIED' :
          code === 'camera-unavailable' ? 'NO CAMERA' :
          code === 'camera-busy' ? 'CAMERA BUSY' :
          'UNAVAILABLE';
        setDashboardCameraUI(code, {
          title: (errInfo && errInfo.title) || 'Camera Unavailable',
          detail: msg,
          badgeText,
          statusText: (errInfo && errInfo.title) || 'Camera unavailable'
        });
        HB_UI.showToast(msg, 'error');
      }
    });
  }

  function updateLiveCounts(counts = { humans: 0, vehicles: 0, animals: 0, general: 0 }, total = 0, inferenceMs = null) {
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };
    set('liveCountTotal', total);
    set('liveCountHumans', counts.humans ?? 0);
    set('liveCountVehicles', counts.vehicles ?? 0);
    set('liveCountAnimals', counts.animals ?? 0);
    set('liveCountGeneral', counts.general ?? 0);
    set('liveInferenceMs', inferenceMs !== null && inferenceMs !== undefined ? `${inferenceMs} ms` : '-- ms');
  }

  function updateAiButtonUI() {
    const aiBtn = document.getElementById('dashAiToggleBtn');
    if (!aiBtn) return;
    aiBtn.disabled = state.cameraStatus !== 'live';
    aiBtn.textContent = state.aiActive ? 'AI Detection: ON' : 'AI Detection: OFF';
    aiBtn.classList.toggle('btn-primary', state.aiActive);
    aiBtn.classList.toggle('btn-secondary', !state.aiActive);
  }

  async function refreshBackendStatus() {
    const badge = document.getElementById('dashBackendBadge');
    if (!badge || !window.HB_DETECTOR) return;
    const info = await HB_DETECTOR.checkHealth();
    state.backendOnline = info.online;
    if (info.online) {
      const eng = info.detection_engine === 'ready' ? 'YOLO Ready' : 'Backend Online';
      badge.className = 'badge badge-emerald';
      badge.textContent = eng;
      const detBadge = document.getElementById('detEngineBadge');
      const sumEng = document.getElementById('sumEngineStatus');
      if (detBadge) {
        detBadge.className = 'badge badge-emerald';
        detBadge.textContent = `${info.model_name || 'YOLO'} • ${info.device || 'ready'}`;
      }
      if (sumEng) {
        sumEng.style.color = 'var(--emerald-400)';
        sumEng.textContent = `${eng} (${info.model_name || 'yolov8n.pt'})`;
      }
    } else {
      badge.className = 'badge badge-danger';
      badge.textContent = 'Backend Offline';
      const detBadge = document.getElementById('detEngineBadge');
      const sumEng = document.getElementById('sumEngineStatus');
      if (detBadge) {
        detBadge.className = 'badge badge-danger';
        detBadge.textContent = 'Backend Offline';
      }
      if (sumEng) {
        sumEng.style.color = '#ff4757';
        sumEng.textContent = 'Offline (Webcam still works)';
      }
    }
  }

  function startDashboardAiDetection() {
    const video = document.getElementById('dashFeedVideo');
    const canvas = document.getElementById('dashDetectionCanvas');
    const statusLabel = document.getElementById('dashStatusText');
    const badgeLabel = document.getElementById('dashLiveBadgeText');
    if (state.cameraStatus !== 'live' || !window.HB_DETECTOR) return;

    state.aiActive = true;
    updateAiButtonUI();

    HB_DETECTOR.start({
      videoEl: video,
      canvasEl: canvas,
      conf: (state.settings.confidence || 35) / 100,
      category: 'multi',
      onStatus: (status, msg) => {
        if (status === 'connected') {
          state.backendOnline = true;
          if (badgeLabel) badgeLabel.textContent = 'LIVE • AI';
          if (statusLabel) statusLabel.textContent = 'Real-Time YOLO Detection Active';
          refreshBackendStatus();
        } else if (status === 'offline') {
          state.aiActive = false;
          state.backendOnline = false;
          updateAiButtonUI();
          updateLiveCounts();
          if (state.cameraStatus === 'live') {
            if (badgeLabel) badgeLabel.textContent = 'LIVE';
            if (statusLabel) statusLabel.textContent = 'Webcam Live • AI Backend Offline';
          }
          refreshBackendStatus();
        } else if (statusLabel) {
          statusLabel.textContent = msg;
        }
      },
      onResult: (payload) => {
        updateLiveCounts(payload.counts, payload.total, payload.inference_ms);
        const fpsEl = document.getElementById('dashFpsValue');
        if (fpsEl && payload.inference_ms > 0) {
          const eff = Math.min(60, 1000 / payload.inference_ms).toFixed(1);
          fpsEl.textContent = `AI: ${eff} fps`;
        }
      },
      onError: (msg) => {
        HB_UI.showToast(msg, 'error');
      }
    });
  }

  function stopDashboardAiDetection() {
    const canvas = document.getElementById('dashDetectionCanvas');
    state.aiActive = false;
    if (window.HB_DETECTOR) HB_DETECTOR.stop(canvas);
    updateAiButtonUI();
    updateLiveCounts();
    if (state.cameraStatus === 'live') {
      const badgeLabel = document.getElementById('dashLiveBadgeText');
      const statusLabel = document.getElementById('dashStatusText');
      if (badgeLabel) badgeLabel.textContent = 'LIVE';
      if (statusLabel) statusLabel.textContent = 'Webcam Live • AI Detection Off';
    }
  }

  function stopDashboardCamera() {
    stopDashboardAiDetection();
    const video = document.getElementById('dashFeedVideo');
    HB_CAMERA.stopStream(video);
    if (state.dashboardSource === 'demo') {
      setDashboardCameraUI('demo');
      updateAiButtonUI();
      return;
    }
    setDashboardCameraUI('idle', {
      title: 'Camera Stopped',
      detail: 'All camera tracks have been released. Click Start Camera to resume your live preview.',
      badgeText: 'CAMERA OFF',
      statusText: 'Camera stopped — tracks released'
    });
    updateAiButtonUI();
    HB_UI.showToast('Camera stopped.');
  }

  async function restartDashboardCamera() {
    const video = document.getElementById('dashFeedVideo');
    HB_CAMERA.stopStream(video);
    await startDashboardCamera(state.selectedDeviceId);
  }

  function handleDashboardSourceChange(source) {
    state.dashboardSource = source;
    const video = document.getElementById('dashFeedVideo');
    HB_CAMERA.stopStream(video);

    if (source === 'demo') {
      setDashboardCameraUI('demo');
      return;
    }

    setDashboardCameraUI('idle', {
      title: 'Webcam Ready',
      detail: 'Click Start Camera to enable your live webcam preview directly inside this feed.',
      badgeText: 'CAMERA OFF',
      statusText: 'Camera Off — AI Detection Not Active'
    });
  }

  /* ------------------------------------------------------------------------
     Detection Workspace Page
     ------------------------------------------------------------------------ */
  function renderDetectionSelectors() {
    const catGrid = document.getElementById('detectionCategoryGrid');
    const srcGrid = document.getElementById('cameraSourceGrid');

    if (catGrid) {
      catGrid.innerHTML = HB_DATA.detectionCategories
        .map(
          (cat) => `
          <button type="button" class="option-card ${state.selectedCategory === cat.id ? 'active' : ''}" data-category="${cat.id}">
            ${HB_ICONS[cat.icon]}
            <strong>${cat.title}</strong>
            <span>${cat.desc}</span>
          </button>`
        )
        .join('');

      catGrid.querySelectorAll('.option-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.selectedCategory = btn.dataset.category;
          syncDetectionUI();
        });
      });
    }

    if (srcGrid) {
      srcGrid.innerHTML = HB_DATA.cameraSources
        .map(
          (src) => `
          <button type="button" class="option-card ${state.selectedSource === src.id ? 'active' : ''}" data-source="${src.id}">
            ${HB_ICONS[src.icon]}
            <strong>${src.title}</strong>
            <span>${src.desc}</span>
          </button>`
        )
        .join('');

      srcGrid.querySelectorAll('.option-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (state.selectedSource !== btn.dataset.source) {
            resetDetectionPreview();
          }
          state.selectedSource = btn.dataset.source;
          syncDetectionUI();
        });
      });
    }
  }

  function syncDetectionUI() {
    document.querySelectorAll('#detectionCategoryGrid .option-card').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.category === state.selectedCategory);
    });
    document.querySelectorAll('#cameraSourceGrid .option-card').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.source === state.selectedSource);
    });

    const customWrap = document.getElementById('customCategoryPanel');
    if (customWrap) {
      customWrap.classList.toggle('hidden', state.selectedCategory !== 'custom');
    }

    // Source panels
    document.querySelectorAll('.source-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.dataset.sourcePanel !== state.selectedSource);
    });

    // Summary
    const catObj = HB_DATA.detectionCategories.find((c) => c.id === state.selectedCategory);
    const srcObj = HB_DATA.cameraSources.find((s) => s.id === state.selectedSource);
    const sumCat = document.getElementById('sumCategory');
    const sumSrc = document.getElementById('sumSource');
    const sumConf = document.getElementById('sumConfidence');
    if (sumCat) sumCat.textContent = catObj ? catObj.title : 'Multiple Objects';
    if (sumSrc) sumSrc.textContent = srcObj ? srcObj.title : 'Laptop Webcam';
    if (sumConf) sumConf.textContent = `${state.settings.confidence}%`;

    // Keep fake bounding boxes off
    const detBbox = document.getElementById('detBboxLayer');
    if (detBbox) {
      detBbox.innerHTML = '';
      detBbox.classList.add('hidden');
    }

    // Live push category filter if WebSocket is active
    if (state.detAiActive && window.HB_DETECTOR) {
      HB_DETECTOR.sendConfig({ category: state.selectedCategory });
    }
  }

  function updateDetCounts(counts = { humans: 0, vehicles: 0, animals: 0, general: 0 }, total = 0, inferenceMs = null) {
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };
    set('detCountTotal', total);
    set('detCountHumans', counts.humans ?? 0);
    set('detCountVehicles', counts.vehicles ?? 0);
    set('detCountAnimals', counts.animals ?? 0);
    set('detCountGeneral', counts.general ?? 0);
    set('detInferenceMs', inferenceMs !== null && inferenceMs !== undefined ? `${inferenceMs} ms` : '-- ms');
  }

  function stopDetCctvPolling() {
    if (state.detCctvTimer) {
      clearTimeout(state.detCctvTimer);
      state.detCctvTimer = null;
    }
  }

  function syncDetAiButtons(streamReady = false) {
    const webBtn = document.getElementById('detAiToggleBtn');
    const mobBtn = document.getElementById('detMobileAiBtn');
    const vidBtn = document.getElementById('detVideoAiBtn');
    const cctvAiBtn = document.getElementById('cctvAiToggleBtn');
    if (webBtn) {
      webBtn.disabled = !(streamReady && state.selectedSource === 'webcam');
      webBtn.textContent = state.detAiActive && state.selectedSource === 'webcam' ? 'AI Detection: ON' : 'AI Detection: OFF';
    }
    if (mobBtn) {
      mobBtn.disabled = !(streamReady && state.selectedSource === 'mobile');
      mobBtn.textContent = state.detAiActive && state.selectedSource === 'mobile' ? 'AI Detection: ON' : 'AI Detection: OFF';
    }
    if (vidBtn) {
      vidBtn.disabled = !state.detVideoLoaded;
      vidBtn.textContent = state.detAiActive && state.selectedSource === 'video' ? 'Stop Video AI Detection' : 'Start Video AI Detection';
    }
    if (cctvAiBtn) {
      cctvAiBtn.disabled = !state.detCctvConnected;
      cctvAiBtn.textContent = state.detCctvAiActive ? 'AI Detection: ON' : 'AI Detection: OFF';
    }
  }

  function stopDetAiDetection() {
    state.detAiActive = false;
    state.detCctvAiActive = false;
    const canvas = document.getElementById('detDetectionCanvas');
    if (window.HB_DETECTOR) HB_DETECTOR.stop(canvas);
    updateDetCounts();
    syncDetAiButtons(Boolean(HB_CAMERA.activeStream));
  }

  function startDetWsDetection(modeLabel) {
    const video = document.getElementById('detPreviewVideo');
    const canvas = document.getElementById('detDetectionCanvas');
    const status = document.getElementById('detStatusText');
    const badge = document.getElementById('detLiveBadge');
    const badgeText = document.getElementById('detLiveBadgeText');
    if (!video || !canvas || !window.HB_DETECTOR) return;

    state.detAiActive = true;
    syncDetAiButtons(true);

    HB_DETECTOR.start({
      videoEl: video,
      canvasEl: canvas,
      conf: (state.settings.confidence || 35) / 100,
      category: state.selectedCategory,
      onStatus: (st, msg) => {
        if (st === 'connected') {
          badge?.classList.remove('is-demo', 'is-offline');
          if (badgeText) badgeText.textContent = `${modeLabel} • AI`;
          if (status) status.textContent = `Real-Time YOLO Detection (${modeLabel})`;
        } else if (st === 'offline') {
          state.detAiActive = false;
          syncDetAiButtons(Boolean(HB_CAMERA.activeStream));
          if (badgeText) badgeText.textContent = modeLabel;
          if (status) status.textContent = `${modeLabel} • AI Backend Offline`;
          updateDetCounts();
        } else if (status) {
          status.textContent = msg;
        }
      },
      onResult: (payload) => {
        updateDetCounts(payload.counts, payload.total, payload.inference_ms);
        const fpsEl = document.getElementById('detFpsValue');
        if (fpsEl && payload.inference_ms > 0) {
          fpsEl.textContent = `AI: ${Math.min(60, 1000 / payload.inference_ms).toFixed(1)} fps`;
        }
      },
      onError: (msg) => {
        HB_UI.showToast(msg, 'error');
      }
    });
  }

  function resetDetectionPreview() {
    stopDetAiDetection();
    stopDetCctvPolling();
    if (state.detCctvConnected && window.HB_DETECTOR) {
      HB_DETECTOR.disconnectStream().catch(() => {});
      state.detCctvConnected = false;
      const badge = document.getElementById('cctvStatusBadge');
      const disc = document.getElementById('cctvDisconnectBtn');
      if (badge) { badge.className = 'badge badge-danger'; badge.textContent = 'Disconnected'; }
      if (disc) disc.disabled = true;
    }

    const video = document.getElementById('detPreviewVideo');
    const img = document.getElementById('detPreviewImg');
    const demoImg = document.getElementById('detDemoImg');
    const empty = document.getElementById('detEmptyState');
    const bbox = document.getElementById('detBboxLayer');
    const canvas = document.getElementById('detDetectionCanvas');
    const badge = document.getElementById('detLiveBadge');
    const badgeText = document.getElementById('detLiveBadgeText');
    const status = document.getElementById('detStatusText');
    const fpsEl = document.getElementById('detFpsValue');

    HB_CAMERA.stopStream(video);
    HB_CAMERA.revokeObjectUrl();
    if (window.HB_DETECTOR) HB_DETECTOR.clearCanvas(canvas);

    state.detVideoLoaded = false;
    video?.classList.add('hidden');
    video?.removeAttribute('src');
    if (video) {
      video.srcObject = null;
      video.controls = false;
    }
    img?.classList.add('hidden');
    demoImg?.classList.add('hidden');
    empty?.classList.remove('hidden');
    bbox?.classList.add('hidden');
    badge?.classList.add('is-offline');
    badge?.classList.remove('is-demo');
    if (badgeText) badgeText.textContent = 'IDLE';
    if (status) status.textContent = 'Ready — choose a source';
    if (fpsEl) fpsEl.textContent = 'FPS: --';
    updateDetCounts();
    syncDetAiButtons(false);
  }

  /* ------------------------------------------------------------------------
     Analytics Page
     ------------------------------------------------------------------------ */
  function renderAnalyticsPage() {
    const stats = HB_DATA.statsByRange[state.analyticsRange];
    const series = HB_DATA.analyticsSeries[state.analyticsRange];

    const kpiEl = document.getElementById('analyticsKpiRow');
    if (kpiEl && stats) {
      kpiEl.innerHTML = `
        <div class="stat-tile"><div class="stat-label">Total Detections (Sample)</div><div class="stat-value">${stats.objects.value}</div><div class="stat-trend">${stats.objects.trend}</div></div>
        <div class="stat-tile"><div class="stat-label">Avg. Confidence (Sample)</div><div class="stat-value">${stats.avgConfidence}</div><div class="stat-trend">↑ +1.2%</div></div>
        <div class="stat-tile"><div class="stat-label">Target Frame Latency</div><div class="stat-value">${stats.latency}</div><div class="stat-trend">30 FPS goal</div></div>
        <div class="stat-tile"><div class="stat-label">Sample System Uptime</div><div class="stat-value">${stats.uptime}</div><div class="stat-trend">Healthy</div></div>
      `;
    }

    HB_CHARTS.renderAreaChart(document.getElementById('trendChart'), series.labels, series.values);
    HB_CHARTS.renderDonutChart(
      document.getElementById('breakdownChart'),
      document.getElementById('breakdownLegend'),
      series.breakdown
    );

    const tbody = document.getElementById('recentEventsBody');
    if (tbody) {
      tbody.innerHTML = HB_DATA.recentEvents
        .map(
          (row) => `
          <tr>
            <td class="font-mono">${row.time}</td>
            <td>${row.source}</td>
            <td><strong>${row.object}</strong></td>
            <td class="tabular-nums text-emerald">${row.conf}</td>
            <td><span class="badge badge-sample">${row.status}</span></td>
          </tr>`
        )
        .join('');
    }
  }

  /* ------------------------------------------------------------------------
     Security & Settings Pages
     ------------------------------------------------------------------------ */
  function renderSecurityLogs() {
    const body = document.getElementById('securityLogBody');
    if (!body) return;
    body.innerHTML = HB_DATA.securityLogs
      .map(
        (log) => `
        <tr>
          <td class="font-mono">${log.time}</td>
          <td>${log.event}</td>
          <td>${log.severity}</td>
          <td><span class="badge ${log.status === 'Pending' ? 'badge-sample' : 'badge-emerald'}">${log.status}</span></td>
        </tr>`
      )
      .join('');
  }

  function syncSettingsControls() {
    const conf = document.getElementById('settingConfidence');
    const confVal = document.getElementById('settingConfidenceVal');
    const fps = document.getElementById('settingFps');
    const overlay = document.getElementById('settingOverlay');
    const sound = document.getElementById('settingSound');
    const privacy = document.getElementById('settingPrivacy');

    if (conf) conf.value = state.settings.confidence;
    if (confVal) confVal.textContent = `${state.settings.confidence}%`;
    if (fps) fps.value = String(state.settings.fpsLimit);
    if (overlay) overlay.checked = state.settings.showOverlay;
    if (sound) sound.checked = state.settings.soundAlerts;
    if (privacy) privacy.checked = state.settings.privacyMask;
  }

  /* ------------------------------------------------------------------------
     Event Wiring
     ------------------------------------------------------------------------ */
  function bindEvents() {
    // Sidebar navigation
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
    });

    document.getElementById('mobileMenuBtn')?.addEventListener('click', openMobileSidebar);
    document.getElementById('sidebarCloseBtn')?.addEventListener('click', closeMobileSidebar);
    document.getElementById('sidebarBackdrop')?.addEventListener('click', closeMobileSidebar);

    // Search
    const searchInput = document.getElementById('globalSearchInput');
    const searchResults = document.getElementById('searchResults');
    if (searchInput && searchResults) {
      searchInput.addEventListener('input', () => {
        const q = searchInput.value.trim().toLowerCase();
        if (!q) {
          searchResults.classList.remove('open');
          searchResults.innerHTML = '';
          return;
        }
        const matches = HB_DATA.searchIndex.filter(
          (item) => item.title.toLowerCase().includes(q) || item.tag.toLowerCase().includes(q)
        );
        if (!matches.length) {
          searchResults.innerHTML = `<div class="search-result-item"><span>No matching features</span></div>`;
        } else {
          searchResults.innerHTML = matches
            .map(
              (m) => `
              <button type="button" class="search-result-item" data-page="${m.page}" data-src="${m.source || ''}" data-cat="${m.category || ''}">
                <span>${m.title}</span>
                <small>${m.tag}</small>
              </button>`
            )
            .join('');
          searchResults.querySelectorAll('.search-result-item').forEach((btn) => {
            btn.addEventListener('click', () => {
              navigateTo(btn.dataset.page, {
                source: btn.dataset.src || undefined,
                category: btn.dataset.cat || undefined
              });
              searchInput.value = '';
              searchResults.classList.remove('open');
            });
          });
        }
        searchResults.classList.add('open');
      });

      document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-box')) searchResults.classList.remove('open');
      });
    }

    // Notifications
    const notifBtn = document.getElementById('notifBtn');
    const notifPanel = document.getElementById('notifPanel');
    notifBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      notifPanel?.classList.toggle('open');
    });
    document.getElementById('markAllReadBtn')?.addEventListener('click', () => {
      state.notifications.forEach((n) => (n.unread = false));
      HB_UI.renderNotifications(document.getElementById('notifList'), document.getElementById('notifBadge'), state.notifications);
      HB_UI.showToast('All notifications marked as read.');
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.popover-wrapper')) notifPanel?.classList.remove('open');
    });

    // Dashboard controls
    document.getElementById('dashRangeSelect')?.addEventListener('change', (e) => {
      state.dashboardRange = e.target.value;
      HB_UI.renderStatsGrid(document.getElementById('dashboardStatsGrid'), HB_DATA.statsByRange[state.dashboardRange]);
    });

    document.getElementById('dashSourceSelect')?.addEventListener('change', (e) => {
      handleDashboardSourceChange(e.target.value);
    });

    document.getElementById('dashFullscreenBtn')?.addEventListener('click', () => {
      HB_CAMERA.toggleFullscreen(document.getElementById('dashFeedViewport'));
    });

    // Live Detection Feed real webcam controls
    document.getElementById('dashStartCamBtn')?.addEventListener('click', () => startDashboardCamera());
    document.getElementById('dashHeroStartBtn')?.addEventListener('click', () => startDashboardCamera());
    document.getElementById('dashStopCamBtn')?.addEventListener('click', stopDashboardCamera);
    document.getElementById('dashRestartCamBtn')?.addEventListener('click', restartDashboardCamera);
    document.getElementById('dashAiToggleBtn')?.addEventListener('click', () => {
      if (state.aiActive) {
        stopDashboardAiDetection();
      } else {
        startDashboardAiDetection();
      }
    });
    document.getElementById('dashSwitchDemoBtn')?.addEventListener('click', () => {
      const sel = document.getElementById('dashSourceSelect');
      if (sel) sel.value = 'demo';
      handleDashboardSourceChange('demo');
    });
    document.getElementById('dashCameraDeviceSelect')?.addEventListener('change', (e) => {
      const deviceId = e.target.value;
      state.selectedDeviceId = deviceId;
      if (state.cameraStatus === 'live') {
        startDashboardCamera(deviceId);
      }
    });

    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', () => {
        refreshCameraDevices(state.selectedDeviceId);
      });
    }

    // Detection page camera actions (Laptop Webcam)
    document.getElementById('startWebcamBtn')?.addEventListener('click', () => {
      resetDetectionPreview();
      const video = document.getElementById('detPreviewVideo');
      const status = document.getElementById('detStatusText');
      const badge = document.getElementById('detLiveBadge');
      const empty = document.getElementById('detEmptyState');
      status.textContent = 'Requesting laptop webcam...';
      HB_CAMERA.startWebcam(video, {
        facingMode: 'user',
        onSuccess: (_stream, info) => {
          empty.classList.add('hidden');
          video.classList.remove('hidden');
          badge.classList.remove('is-demo', 'is-offline');
          document.getElementById('detLiveBadgeText').textContent = 'WEBCAM LIVE';
          status.textContent = `${info.label} • Toggle AI Detection to run YOLO`;
          if (info.frameRate) document.getElementById('detFpsValue').textContent = `FPS: ${info.frameRate}`;
          syncDetAiButtons(true);
          HB_UI.showToast('Laptop webcam activated.');
        },
        onError: (msg) => {
          empty.classList.remove('hidden');
          document.getElementById('detEmptyText').textContent = msg;
          status.textContent = 'Permission denied or camera unavailable';
          syncDetAiButtons(false);
          HB_UI.showToast(msg, 'error');
        }
      });
    });

    document.getElementById('detAiToggleBtn')?.addEventListener('click', () => {
      if (state.detAiActive) stopDetAiDetection();
      else startDetWsDetection('WEBCAM');
    });

    // Mobile Camera + Front/Rear switching
    async function openDetMobileCamera() {
      resetDetectionPreview();
      const video = document.getElementById('detPreviewVideo');
      const status = document.getElementById('detStatusText');
      const badge = document.getElementById('detLiveBadge');
      const empty = document.getElementById('detEmptyState');
      status.textContent = `Requesting mobile ${state.mobileFacing === 'environment' ? 'rear' : 'front'} camera...`;
      HB_CAMERA.startWebcam(video, {
        facingMode: state.mobileFacing,
        onSuccess: (_stream, info) => {
          empty.classList.add('hidden');
          video.classList.remove('hidden');
          badge.classList.remove('is-demo', 'is-offline');
          document.getElementById('detLiveBadgeText').textContent = 'MOBILE LIVE';
          status.textContent = `Mobile (${state.mobileFacing === 'environment' ? 'Rear' : 'Front'}) • ${info.label}`;
          if (info.frameRate) document.getElementById('detFpsValue').textContent = `FPS: ${info.frameRate}`;
          syncDetAiButtons(true);
          HB_UI.showToast('Mobile camera activated.');
        },
        onError: (msg) => {
          empty.classList.remove('hidden');
          document.getElementById('detEmptyText').textContent = msg;
          status.textContent = 'Mobile camera unavailable (HTTPS required remotely)';
          syncDetAiButtons(false);
          HB_UI.showToast(msg, 'error');
        }
      });
    }

    document.getElementById('startMobileCamBtn')?.addEventListener('click', openDetMobileCamera);
    document.getElementById('switchMobileFacingBtn')?.addEventListener('click', () => {
      state.mobileFacing = state.mobileFacing === 'environment' ? 'user' : 'environment';
      const btn = document.getElementById('switchMobileFacingBtn');
      if (btn) btn.textContent = `Switch: ${state.mobileFacing === 'environment' ? 'Rear' : 'Front'}`;
      if (HB_CAMERA.activeStream && state.selectedSource === 'mobile') {
        openDetMobileCamera();
      }
    });
    document.getElementById('stopMobileCamBtn')?.addEventListener('click', resetDetectionPreview);
    document.getElementById('detMobileAiBtn')?.addEventListener('click', () => {
      if (state.detAiActive) stopDetAiDetection();
      else startDetWsDetection('MOBILE');
    });

    document.getElementById('stopCameraBtn')?.addEventListener('click', resetDetectionPreview);
    document.getElementById('clearDetViewportBtn')?.addEventListener('click', resetDetectionPreview);

    document.getElementById('detFullscreenBtn')?.addEventListener('click', () => {
      HB_CAMERA.toggleFullscreen(document.getElementById('detFeedViewport'));
    });

    // Image Upload + REAL YOLO Detection
    const imageInput = document.getElementById('imageUploadInput');
    document.getElementById('imageDropzone')?.addEventListener('click', () => imageInput?.click());
    imageInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        HB_UI.showToast('Please select a valid image file (JPG, PNG, WEBP, BMP).', 'error');
        return;
      }
      resetDetectionPreview();
      state.detImageFile = file;
      const img = document.getElementById('detPreviewImg');
      const runBtn = document.getElementById('runImageDetectBtn');
      const meta = document.getElementById('imageUploadMeta');
      HB_CAMERA.previewImageFile(file, img, {
        onReady: () => {
          document.getElementById('detEmptyState').classList.add('hidden');
          img.classList.remove('hidden');
          document.getElementById('detLiveBadge').classList.remove('is-offline');
          document.getElementById('detLiveBadge').classList.add('is-demo');
          document.getElementById('detLiveBadgeText').textContent = 'IMAGE LOADED';
          document.getElementById('detStatusText').textContent = `Loaded: ${file.name} — click Run YOLO Detection`;
          if (meta) meta.textContent = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
          if (runBtn) runBtn.disabled = false;
        }
      });
    });

    document.getElementById('runImageDetectBtn')?.addEventListener('click', async () => {
      if (!state.detImageFile) return;
      const status = document.getElementById('detStatusText');
      const btn = document.getElementById('runImageDetectBtn');
      const img = document.getElementById('detPreviewImg');
      const canvas = document.getElementById('detDetectionCanvas');
      btn.disabled = true;
      status.textContent = 'Running YOLO inference on image...';
      try {
        const res = await HB_DETECTOR.detectImageFile(state.detImageFile, {
          conf: (state.settings.confidence || 35) / 100,
          category: state.selectedCategory
        });
        HB_DETECTOR.drawImageDetections(canvas, img, res.detections || [], 'contain');
        updateDetCounts(res.counts, res.total, res.inference_ms);
        document.getElementById('detLiveBadge').classList.remove('is-demo', 'is-offline');
        document.getElementById('detLiveBadgeText').textContent = 'YOLO RESULT';
        document.getElementById('detFpsValue').textContent = `${res.inference_ms} ms`;
        status.textContent = `${res.total} object(s) detected via ${res.model} (${res.device})`;
        HB_UI.showToast(`Detected ${res.total} object(s) in ${res.inference_ms} ms.`);
      } catch (err) {
        status.textContent = `Detection failed: ${err.message}`;
        HB_UI.showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    // Video Upload + Frame-by-Frame REAL YOLO Detection via WebSocket
    const videoInput = document.getElementById('videoUploadInput');
    document.getElementById('videoDropzone')?.addEventListener('click', () => videoInput?.click());
    videoInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('video/')) {
        HB_UI.showToast('Please select a valid video file (MP4, WEBM, MOV).', 'error');
        return;
      }
      resetDetectionPreview();
      const video = document.getElementById('detPreviewVideo');
      const meta = document.getElementById('videoUploadMeta');
      HB_CAMERA.previewVideoFile(file, video, {
        onReady: () => {
          state.detVideoLoaded = true;
          document.getElementById('detEmptyState').classList.add('hidden');
          video.classList.remove('hidden');
          document.getElementById('detLiveBadge').classList.remove('is-offline');
          document.getElementById('detLiveBadge').classList.add('is-demo');
          document.getElementById('detLiveBadgeText').textContent = 'VIDEO READY';
          document.getElementById('detStatusText').textContent = `Playing: ${file.name} — start AI to analyze frames`;
          if (meta) meta.textContent = `${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`;
          syncDetAiButtons(false);
        }
      });
    });

    document.getElementById('detVideoAiBtn')?.addEventListener('click', () => {
      if (state.detAiActive) {
        stopDetAiDetection();
        const badgeText = document.getElementById('detLiveBadgeText');
        if (badgeText) badgeText.textContent = 'VIDEO READY';
      } else {
        startDetWsDetection('VIDEO');
      }
    });

    // CCTV / IP Camera (Backend OpenCV Stream Proxy — credentials redacted)
    async function pollCctvFrame() {
      if (!state.detCctvConnected) return;
      const img = document.getElementById('detPreviewImg');
      const canvas = document.getElementById('detDetectionCanvas');
      const status = document.getElementById('detStatusText');
      try {
        const data = await HB_DETECTOR.fetchStreamFrame({
          detect: state.detCctvAiActive,
          conf: (state.settings.confidence || 35) / 100,
          category: state.selectedCategory
        });
        if (!state.detCctvConnected) return;
        img.onload = () => {
          if (data.detection) {
            HB_DETECTOR.drawImageDetections(canvas, img, data.detection.detections || [], 'contain');
            updateDetCounts(data.detection.counts, data.detection.total, data.detection.inference_ms);
            document.getElementById('detFpsValue').textContent = `${data.detection.inference_ms} ms`;
            status.textContent = `CCTV AI • ${data.detection.total} object(s) (${data.name})`;
          } else {
            HB_DETECTOR.clearCanvas(canvas);
            status.textContent = `CCTV Live • ${data.name}`;
          }
        };
        img.src = data.frame;
        img.classList.remove('hidden');
        document.getElementById('detEmptyState').classList.add('hidden');
      } catch (err) {
        status.textContent = `CCTV stream error: ${err.message}`;
      }
      if (state.detCctvConnected) {
        state.detCctvTimer = setTimeout(pollCctvFrame, state.detCctvAiActive ? 180 : 120);
      }
    }

    document.getElementById('cctvConfigForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('cctvName').value.trim() || 'CCTV Camera';
      const url = document.getElementById('cctvUrl').value.trim();
      const statusEl = document.getElementById('cctvConfigStatus');
      const badge = document.getElementById('cctvStatusBadge');
      const discBtn = document.getElementById('cctvDisconnectBtn');
      const connBtn = document.getElementById('cctvConnectBtn');

      if (!url) {
        HB_UI.showToast('Please enter a valid RTSP or HTTP stream URL.', 'error');
        return;
      }

      connBtn.disabled = true;
      badge.className = 'badge badge-sample';
      badge.textContent = 'Connecting...';
      statusEl.textContent = 'Opening stream via Python/OpenCV backend proxy...';

      try {
        resetDetectionPreview();
        const res = await HB_DETECTOR.connectStream({ name, url });
        state.detCctvConnected = true;
        badge.className = 'badge badge-emerald';
        badge.textContent = 'Connected';
        discBtn.disabled = false;
        statusEl.innerHTML = `Connected to <strong>${res.name}</strong> at <code>${res.url}</code> (${res.width}×${res.height}). Credentials are redacted.`;
        document.getElementById('detLiveBadge').classList.remove('is-demo', 'is-offline');
        document.getElementById('detLiveBadgeText').textContent = 'CCTV LIVE';
        syncDetAiButtons(false);
        pollCctvFrame();
        HB_UI.showToast(`Connected to ${res.name}.`);
      } catch (err) {
        badge.className = 'badge badge-danger';
        badge.textContent = 'Error';
        statusEl.textContent = err.message;
        HB_UI.showToast(err.message, 'error');
      } finally {
        connBtn.disabled = false;
      }
    });

    document.getElementById('cctvDisconnectBtn')?.addEventListener('click', () => {
      resetDetectionPreview();
      document.getElementById('cctvConfigStatus').textContent = 'Stream disconnected.';
      HB_UI.showToast('CCTV stream disconnected.');
    });

    document.getElementById('cctvAiToggleBtn')?.addEventListener('click', () => {
      state.detCctvAiActive = !state.detCctvAiActive;
      if (!state.detCctvAiActive) {
        HB_DETECTOR.clearCanvas(document.getElementById('detDetectionCanvas'));
        updateDetCounts();
      }
      syncDetAiButtons(false);
    });

    // Analytics Filter
    document.getElementById('analyticsRangeSelect')?.addEventListener('change', (e) => {
      state.analyticsRange = e.target.value;
      renderAnalyticsPage();
    });

    // Settings
    document.getElementById('settingConfidence')?.addEventListener('input', (e) => {
      state.settings.confidence = Number(e.target.value);
      document.getElementById('settingConfidenceVal').textContent = `${state.settings.confidence}%`;
    });
    document.getElementById('saveSettingsBtn')?.addEventListener('click', () => {
      state.settings.fpsLimit = Number(document.getElementById('settingFps').value);
      state.settings.showOverlay = document.getElementById('settingOverlay').checked;
      state.settings.soundAlerts = document.getElementById('settingSound').checked;
      state.settings.privacyMask = document.getElementById('settingPrivacy').checked;
      saveSettings();
      renderDashboard();
      syncDetectionUI();
      HB_UI.showToast('Preferences saved locally.');
    });
    document.getElementById('resetSettingsBtn')?.addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEY);
      state.settings = loadSettings();
      syncSettingsControls();
      renderDashboard();
      HB_UI.showToast('Settings reset to defaults.');
    });
  }

  /* ------------------------------------------------------------------------
     Real Track FPS Readout (never fakes FPS when camera is off)
     ------------------------------------------------------------------------ */
  function startFpsTicker() {
    setInterval(() => {
      const dashFps = document.getElementById('dashFpsValue');
      if (dashFps && state.cameraStatus === 'live' && HB_CAMERA.activeStream) {
        const track = HB_CAMERA.activeStream.getVideoTracks()[0];
        const fps = track && track.getSettings ? track.getSettings().frameRate : null;
        if (fps) dashFps.textContent = `FPS: ${Math.round(fps)}`;
      }
    }, 2000);
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', () => {
    // Inject brand logo & AI brain SVGs
    const logoSlot = document.getElementById('brandLogoSlot');
    const brainSlot = document.getElementById('aiBrainSlot');
    if (logoSlot) logoSlot.innerHTML = HB_ICONS.eagleLogo;
    if (brainSlot) brainSlot.innerHTML = HB_ICONS.aiBrain;

    HB_UI.renderNotifications(
      document.getElementById('notifList'),
      document.getElementById('notifBadge'),
      state.notifications
    );

    renderDashboard();
    setDashboardCameraUI('idle');
    updateAiButtonUI();
    refreshCameraDevices();
    refreshBackendStatus();
    renderDetectionSelectors();
    syncDetectionUI();
    renderAnalyticsPage();
    renderSecurityLogs();
    syncSettingsControls();
    bindEvents();
    startFpsTicker();
  });
})();
