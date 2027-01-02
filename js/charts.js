/* ==========================================================================
   HANJEC BIZON — Lightweight Interactive SVG Charts (Zero CDN dependency)
   ========================================================================== */

window.HB_CHARTS = {
  renderAreaChart(containerEl, labels, values) {
    if (!containerEl || !values.length) return;
    const width = 640;
    const height = 240;
    const pad = { top: 20, right: 20, bottom: 34, left: 48 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxVal = Math.max(...values) * 1.15;
    const stepX = plotW / Math.max(values.length - 1, 1);

    const points = values.map((v, i) => ({
      x: pad.left + i * stepX,
      y: pad.top + plotH - (v / maxVal) * plotH,
      v,
      label: labels[i]
    }));

    const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

    const gridLines = [0, 0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const y = pad.top + plotH - ratio * plotH;
        const val = Math.round(maxVal * ratio);
        return `
          <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 4"/>
          <text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" fill="#6c7d77" font-size="11" font-family="Inter, sans-serif">${val.toLocaleString()}</text>
        `;
      })
      .join('');

    const dots = points
      .map(
        (p) => `
        <g>
          <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#00e676" stroke="#06120c" stroke-width="2">
            <title>${p.label}: ${p.v.toLocaleString()} (Sample)</title>
          </circle>
          <text x="${p.x}" y="${height - 10}" text-anchor="middle" fill="#a1b0ab" font-size="11" font-family="Inter, sans-serif">${p.label}</text>
        </g>`
      )
      .join('');

    containerEl.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Detection trend chart (sample data)">
        <defs>
          <linearGradient id="hbAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#00e676" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="#00e676" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${gridLines}
        <path d="${areaPath}" fill="url(#hbAreaGrad)"/>
        <path d="${linePath}" fill="none" stroke="#00e676" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
        ${dots}
      </svg>
    `;
  },

  renderDonutChart(containerEl, legendEl, breakdown) {
    if (!containerEl || !breakdown.length) return;
    const size = 200;
    const radius = 72;
    const strokeW = 20;
    const circ = 2 * Math.PI * radius;
    let offset = 0;

    const total = breakdown.reduce((sum, item) => sum + item.value, 0);

    const circles = breakdown
      .map((item) => {
        const dash = (item.pct / 100) * circ;
        const segment = `
          <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none"
            stroke="${item.color}" stroke-width="${strokeW}"
            stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}"
            stroke-dashoffset="${(-offset).toFixed(2)}"
            transform="rotate(-90 ${size / 2} ${size / 2})">
            <title>${item.name}: ${item.value.toLocaleString()} (${item.pct}%)</title>
          </circle>`;
        offset += dash;
        return segment;
      })
      .join('');

    containerEl.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${size} ${size}" style="max-height:200px;margin:0 auto;" role="img" aria-label="Object category breakdown">
        <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="${strokeW}"/>
        ${circles}
        <text x="50%" y="48%" text-anchor="middle" fill="#f2f7f4" font-size="20" font-weight="700" font-family="Space Grotesk, sans-serif">${total.toLocaleString()}</text>
        <text x="50%" y="60%" text-anchor="middle" fill="#6c7d77" font-size="11" font-family="Inter, sans-serif">Sample Total</text>
      </svg>
    `;

    if (legendEl) {
      legendEl.innerHTML = breakdown
        .map(
          (item) => `
          <div class="legend-item">
            <div class="legend-left">
              <span class="legend-swatch" style="background:${item.color}"></span>
              <span>${item.name}</span>
            </div>
            <strong class="tabular-nums">${item.value.toLocaleString()} (${item.pct}%)</strong>
          </div>`
        )
        .join('');
    }
  }
};
