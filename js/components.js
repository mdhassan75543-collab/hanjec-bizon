/* ==========================================================================
   HANJEC BIZON — Reusable UI Components & Toast Notifications
   ========================================================================== */

window.HB_UI = {
  showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'is-error' : ''}`;
    toast.innerHTML = `
      ${type === 'error' ? HB_ICONS.alert : HB_ICONS.check}
      <span>${message}</span>
    `;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all 220ms ease';
      setTimeout(() => toast.remove(), 240);
    }, 3400);
  },

  renderBoundingBoxes(containerEl, boxes, { showOverlay = true, category = 'multi' } = {}) {
    if (!containerEl) return;
    containerEl.classList.toggle('hidden', !showOverlay);

    const filtered = boxes.filter((box) => {
      if (category === 'multi' || category === 'general' || category === 'custom') return true;
      return box.category === category;
    });

    containerEl.innerHTML = filtered
      .map(
        (box) => `
        <div class="bbox ${box.cssClass}" style="left:${box.left}%; top:${box.top}%; width:${box.width}%; height:${box.height}%;">
          <span class="bbox-label">${box.label}</span>
        </div>`
      )
      .join('');
  },

  renderStatsGrid(containerEl, stats) {
    if (!containerEl || !stats) return;
    const items = [
      { label: 'Objects Detected', icon: HB_ICONS.cube, data: stats.objects },
      { label: 'Vehicles', icon: HB_ICONS.car, data: stats.vehicles },
      { label: 'Animals', icon: HB_ICONS.paw, data: stats.animals },
      { label: 'People', icon: HB_ICONS.users, data: stats.people }
    ];

    containerEl.innerHTML = items
      .map(
        (item) => `
        <article class="stat-tile">
          <div class="stat-icon">${item.icon}</div>
          <div class="stat-label">${item.label}</div>
          <div class="stat-value">${item.data.value}</div>
          <div class="stat-trend">${item.data.trend}</div>
        </article>`
      )
      .join('');
  },

  renderNotifications(listEl, badgeEl, items) {
    if (!listEl) return;
    const unreadCount = items.filter((n) => n.unread).length;

    if (badgeEl) {
      badgeEl.textContent = unreadCount;
      badgeEl.classList.toggle('hidden', unreadCount === 0);
    }

    listEl.innerHTML = items
      .map(
        (n) => `
        <div class="notif-item ${n.unread ? 'unread' : ''} ${n.level === 'warn' ? 'warn' : ''}">
          <span class="notif-dot"></span>
          <div class="notif-body">
            <p>${n.text}</p>
            <time>${n.time}</time>
          </div>
        </div>`
      )
      .join('');
  }
};
