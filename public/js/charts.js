/* Native SVG Visualization Module for AHP Studio (Modern Light Dashboard Palette, 100% Offline) */
(function (root) {
  'use strict';

  const FONT_STACK = "'Plus Jakarta Sans', 'Inter', 'Segoe UI', Roboto, Arial, sans-serif";
  const ALT_COLORS = {
    Grab: '#f97316',   // Vibrant Orange (#1 on Landing Page)
    Gojek: '#06b6d4',  // Vibrant Cyan (#2 on Landing Page)
    Maxim: '#0369a1'   // Primary Cobalt Blue (#3 on Landing Page)
  };
  const PALETTE = ['#f97316', '#06b6d4', '#0369a1', '#1e293b', '#ea580c', '#0891b2', '#fb923c', '#0284c7'];

  function escapeXml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getAltColor(name, idx) {
    if (ALT_COLORS[name]) return ALT_COLORS[name];
    return PALETTE[idx % PALETTE.length];
  }

  function truncateText(text, maxLen) {
    const s = String(text || '');
    return s.length > maxLen ? s.slice(0, maxLen - 1) + '…' : s;
  }

  function wrapLines(text, maxChars) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= maxChars) {
        current += ' ' + w;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, 2);
  }

  /**
   * 1. Exportable Hierarchy Tree SVG (for Journal PNG/SVG export)
   */
  function renderHierarchyCanvas(container, opts) {
    if (!container) return;
    const goalLabel = opts.goalLabel || 'Goal';
    const criteriaNames = opts.criteriaNames || [];
    const criteriaWeights = opts.criteriaWeights || [];
    const altNames = opts.altNames || [];
    const altNormals = opts.altNormals || [];

    const nC = Math.max(1, criteriaNames.length);
    const nA = Math.max(1, altNames.length);
    const width = Math.max(880, nC * 165 + 80, nA * 210 + 80);
    const height = 450;

    const goalBox = { x: width / 2 - 175, y: 26, w: 350, h: 60 };
    const critY = 170;
    const critW = Math.min(148, (width - 80) / nC - 16);
    const critH = 72;
    const critGap = (width - 80 - nC * critW) / Math.max(1, nC - 1);

    const critCoords = criteriaNames.map(function (_, i) {
      const x = nC === 1 ? width / 2 - critW / 2 : 40 + i * (critW + critGap);
      return { x: x, y: critY, w: critW, h: critH, cx: x + critW / 2, cy: critY + critH / 2 };
    });

    const altY = 330;
    const altW = Math.min(185, (width - 140) / nA - 24);
    const altH = 74;
    const totalAltSpan = nA * altW + (nA - 1) * 44;
    const altStartX = (width - totalAltSpan) / 2;

    const altCoords = altNames.map(function (_, i) {
      const x = nA === 1 ? width / 2 - altW / 2 : altStartX + i * (altW + 44);
      return { x: x, y: altY, w: altW, h: altH, cx: x + altW / 2, cy: altY + altH / 2 };
    });

    let bestAltIdx = 0;
    for (let i = 1; i < altNormals.length; i++) {
      if ((altNormals[i] || 0) > (altNormals[bestAltIdx] || 0)) bestAltIdx = i;
    }

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:${FONT_STACK};max-width:100%;height:auto;" data-chart-id="hierarchy">`);
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
    parts.push(`
      <defs>
        <marker id="arrow-charcoal" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <polygon points="0 0, 7 3.5, 0 7" fill="#0369a1"/>
        </marker>
        <marker id="arrow-muted" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <polygon points="0 0, 7 3.5, 0 7" fill="#cbd5e1"/>
        </marker>
      </defs>
    `);

    const gx = width / 2;
    const gy = goalBox.y + goalBox.h;
    critCoords.forEach(function (c, i) {
      const sw = (1.1 + (criteriaWeights[i] || 0) * 4).toFixed(2);
      const midY = (gy + c.y) / 2;
      parts.push(`<path d="M ${gx} ${gy} C ${gx} ${midY}, ${c.cx} ${midY}, ${c.cx} ${c.y - 3}" fill="none" stroke="#0369a1" stroke-width="${sw}" opacity="0.78" marker-end="url(#arrow-charcoal)"/>`);
    });

    critCoords.forEach(function (c) {
      altCoords.forEach(function (a) {
        const startY = c.y + c.h;
        const endY = a.y - 3;
        const midY = (startY + endY) / 2;
        parts.push(`<path d="M ${c.cx} ${startY} C ${c.cx} ${midY}, ${a.cx} ${midY}, ${a.cx} ${endY}" fill="none" stroke="#cbd5e1" stroke-width="1.15" marker-end="url(#arrow-muted)"/>`);
      });
    });

    parts.push(`<rect x="${goalBox.x}" y="${goalBox.y}" width="${goalBox.w}" height="${goalBox.h}" rx="14" fill="#1e293b"/>`);
    parts.push(`<text x="${width / 2}" y="${goalBox.y + 24}" text-anchor="middle" font-size="10" font-weight="700" fill="#22d3ee" letter-spacing="0.06em">GOAL</text>`);
    parts.push(`<text x="${width / 2}" y="${goalBox.y + 44}" text-anchor="middle" font-size="13.5" font-weight="700" fill="#ffffff">${escapeXml(truncateText(goalLabel, 42))}</text>`);

    critCoords.forEach(function (c, i) {
      const lines = wrapLines(criteriaNames[i], 18);
      const pct = ((criteriaWeights[i] || 0) * 100).toFixed(2) + '%';
      parts.push(`<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="12" fill="#ffffff" stroke="#bae6fd" stroke-width="1.4"/>`);
      if (lines.length === 1) {
        parts.push(`<text x="${c.cx}" y="${c.y + 28}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">${escapeXml(lines[0])}</text>`);
      } else {
        parts.push(`<text x="${c.cx}" y="${c.y + 22}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">${escapeXml(lines[0])}</text>`);
        parts.push(`<text x="${c.cx}" y="${c.y + 36}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">${escapeXml(lines[1])}</text>`);
      }
      parts.push(`<rect x="${c.cx - 34}" y="${c.y + 44}" width="68" height="19" rx="9" fill="#ecfeff"/>`);
      parts.push(`<text x="${c.cx}" y="${c.y + 57}" text-anchor="middle" font-size="11" font-weight="700" fill="#155e75">${pct}</text>`);
    });

    altCoords.forEach(function (a, i) {
      const isBest = i === bestAltIdx && altNormals.length > 0;
      const color = getAltColor(altNames[i], i);
      const pct = ((altNormals[i] || 0) * 100).toFixed(2) + '%';
      parts.push(`<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="12" fill="${isBest ? '#fff7ed' : '#ffffff'}" stroke="${isBest ? '#f97316' : '#e2e8f0'}" stroke-width="${isBest ? '2' : '1.4'}"/>`);
      if (isBest) {
        parts.push(`<rect x="${a.x + a.w - 42}" y="${a.y - 10}" width="36" height="19" rx="9" fill="#ea580c"/>`);
        parts.push(`<text x="${a.x + a.w - 24}" y="${a.y + 3}" text-anchor="middle" font-size="10" font-weight="800" fill="#ffffff">#1</text>`);
      }
      parts.push(`<text x="${a.cx}" y="${a.y + 30}" text-anchor="middle" font-size="14" font-weight="700" fill="#111827">${escapeXml(truncateText(altNames[i], 20))}</text>`);
      parts.push(`<text x="${a.cx}" y="${a.y + 50}" text-anchor="middle" font-size="12" font-weight="700" fill="${color}">${pct}</text>`);
      parts.push(`<text x="${a.cx}" y="${a.y + 65}" text-anchor="middle" font-size="10" fill="#6b7280">Normal: ${(altNormals[i] || 0).toFixed(4)}</text>`);
    });

    parts.push(`</svg>`);
    container.innerHTML = parts.join('');
  }

  /**
   * 2. Radar / Spider Profile Chart (Comparison of Alternatives Across Criteria)
   */
  function renderRadarProfileChart(container, criteriaNames, altNames, altLocalMatrix) {
    if (!container) return;
    const width = 640;
    const legCols = Math.min(3, Math.max(1, altNames.length));
    const legRows = Math.ceil(altNames.length / legCols);
    const height = 376 + legRows * 26;
    const cx = width / 2;
    const cy = 192;
    const radius = 124;

    // Determine max value for nice radial scaling
    let maxVal = 0.42;
    for (let c = 0; c < criteriaNames.length; c++) {
      for (let a = 0; a < altNames.length; a++) {
        const v = (altLocalMatrix[c] && altLocalMatrix[c][a]) || 0;
        if (v > maxVal) maxVal = v;
      }
    }
    maxVal = Math.min(1, Math.ceil(maxVal * 20) / 20 + 0.03);

    function pointAt(idx, valRatio) {
      const angle = -Math.PI / 2 + (2 * Math.PI * idx) / criteriaNames.length;
      const r = radius * valRatio;
      return {
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
        angle: angle
      };
    }

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:${FONT_STACK};max-width:100%;height:auto;" data-chart-id="radar-profile">`);
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
    parts.push(`<text x="16" y="24" font-size="13" font-weight="700" fill="#111827">Profil Prioritas Lokal</text>`);

    // Concentric rings
    [0.25, 0.5, 0.75, 1.0].forEach(function (ring) {
      const ringPts = [];
      for (let i = 0; i < criteriaNames.length; i++) {
        const p = pointAt(i, ring);
        ringPts.push(p.x.toFixed(1) + ',' + p.y.toFixed(1));
      }
      parts.push(`<polygon points="${ringPts.join(' ')}" fill="none" stroke="#e5e7eb" stroke-width="1"/>`);
      const labelY = cy - radius * ring;
      parts.push(`<text x="${cx + 4}" y="${(labelY - 3).toFixed(1)}" font-size="9.5" fill="#9ca3af">${(maxVal * ring * 100).toFixed(0)}%</text>`);
    });

    // Spokes & criterion labels
    criteriaNames.forEach(function (name, i) {
      const outer = pointAt(i, 1);
      parts.push(`<line x1="${cx}" y1="${cy}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}" stroke="#e5e7eb" stroke-width="1"/>`);

      const lblPt = pointAt(i, 1.17);
      const cos = Math.cos(lblPt.angle);
      const anchor = Math.abs(cos) < 0.2 ? 'middle' : (cos > 0 ? 'start' : 'end');
      parts.push(`<text x="${lblPt.x.toFixed(1)}" y="${(lblPt.y + 4).toFixed(1)}" text-anchor="${anchor}" font-size="11.5" font-weight="600" fill="#111827">${escapeXml(truncateText(name, 22))}</text>`);
    });

    // Polygons per alternative
    altNames.forEach(function (altName, aIdx) {
      const color = getAltColor(altName, aIdx);
      const pts = [];
      const dots = [];
      for (let c = 0; c < criteriaNames.length; c++) {
        const v = (altLocalMatrix[c] && altLocalMatrix[c][aIdx]) || 0;
        const p = pointAt(c, Math.min(1, v / maxVal));
        pts.push(p.x.toFixed(1) + ',' + p.y.toFixed(1));
        dots.push(p);
      }
      parts.push(`<polygon points="${pts.join(' ')}" fill="${color}" fill-opacity="0.12" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"/>`);
      dots.forEach(function (d) {
        parts.push(`<circle cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="3.8" fill="#ffffff" stroke="${color}" stroke-width="2"/>`);
      });
    });

    // Bottom Centered Legend
    const colW = Math.min(190, (width - 48) / legCols);
    const startLegX = (width - colW * legCols) / 2 + 12;
    altNames.forEach(function (altName, aIdx) {
      const color = getAltColor(altName, aIdx);
      const col = aIdx % legCols;
      const row = Math.floor(aIdx / legCols);
      const lx = startLegX + col * colW;
      const ly = 362 + row * 24;
      parts.push(`<rect x="${lx.toFixed(1)}" y="${ly}" width="12" height="12" rx="3" fill="${color}"/>`);
      parts.push(`<text x="${(lx + 18).toFixed(1)}" y="${ly + 10}" font-size="12" font-weight="700" fill="#111827">${escapeXml(truncateText(altName, 20))}</text>`);
    });

    parts.push(`</svg>`);
    container.innerHTML = parts.join('');
  }

  /**
   * 3. Grouped Criteria Score Bar Chart (Ratings 1-5 or Local Priority %)
   */
  function renderGroupedCriteriaScoreChart(container, criteriaNames, altNames, matrixOrMeans, isRatings) {
    if (!container) return;
    const width = 680;
    const legCols = Math.min(4, Math.max(1, altNames.length));
    const legRows = Math.ceil(altNames.length / legCols);
    const leftPad = 56;
    const rightPad = 24;
    const topPad = 52;
    const bottomPad = 62 + legRows * 22;
    const height = 345 + legRows * 22;
    const plotW = width - leftPad - rightPad;
    const plotH = height - topPad - bottomPad;

    const maxY = isRatings ? 5.0 : 0.5;
    const ticks = isRatings ? [0, 1, 2, 3, 4, 5] : [0, 0.1, 0.2, 0.3, 0.4, 0.5];

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:${FONT_STACK};max-width:100%;height:auto;" data-chart-id="grouped-criteria">`);
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
    parts.push(`<text x="16" y="24" font-size="13" font-weight="700" fill="#111827">${isRatings ? 'Skor Rata-Rata per Kriteria (1–5)' : 'Prioritas Lokal per Kriteria'}</text>`);

    // Bottom Legend (supports arbitrary number of alternatives cleanly)
    const legColW = plotW / legCols;
    altNames.forEach(function (a, i) {
      const col = i % legCols;
      const row = Math.floor(i / legCols);
      const lx = leftPad + col * legColW + 6;
      const ly = topPad + plotH + 52 + row * 22;
      const color = getAltColor(a, i);
      parts.push(`<circle cx="${lx}" cy="${ly}" r="5" fill="${color}"/>`);
      parts.push(`<text x="${lx + 11}" y="${ly + 4}" font-size="11.5" font-weight="600" fill="#374151">${escapeXml(truncateText(a, 18))}</text>`);
    });

    ticks.forEach(function (t) {
      const gy = topPad + plotH - (t / maxY) * plotH;
      parts.push(`<line x1="${leftPad}" y1="${gy.toFixed(1)}" x2="${leftPad + plotW}" y2="${gy.toFixed(1)}" stroke="#f1f5f9" stroke-width="1"/>`);
      parts.push(`<text x="${leftPad - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#6b7280">${isRatings ? t.toFixed(1) : Math.round(t * 100) + '%'}</text>`);
    });

    const nC = Math.max(1, criteriaNames.length);
    const groupW = plotW / nC;
    const barW = Math.min(24, (groupW - 22) / Math.max(1, altNames.length));
    const totalBarsW = barW * altNames.length + (altNames.length - 1) * 4;

    criteriaNames.forEach(function (cName, cIdx) {
      const gx = leftPad + cIdx * groupW;
      const startX = gx + (groupW - totalBarsW) / 2;

      altNames.forEach(function (_, aIdx) {
        const val = (matrixOrMeans[cIdx] && matrixOrMeans[cIdx][aIdx]) || 0;
        const bh = Math.max(2, (Math.min(maxY, val) / maxY) * plotH);
        const bx = startX + aIdx * (barW + 4);
        const by = topPad + plotH - bh;
        const color = getAltColor(altNames[aIdx], aIdx);
        parts.push(`<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${color}"/>`);
        parts.push(`<text x="${(bx + barW / 2).toFixed(1)}" y="${(by - 4).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="#374151">${isRatings ? val.toFixed(2) : (val * 100).toFixed(0) + '%'}</text>`);
      });

      const lines = wrapLines(cName, 14);
      lines.forEach(function (ln, li) {
        parts.push(`<text x="${(gx + groupW / 2).toFixed(1)}" y="${topPad + plotH + 18 + li * 13}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#374151">${escapeXml(ln)}</text>`);
      });
    });

    parts.push(`</svg>`);
    container.innerHTML = parts.join('');
  }

  /**
   * 4. Criteria Weights Horizontal Bar Chart
   */
  function renderCriteriaBarChart(container, criteriaNames, weights) {
    if (!container) return;
    const width = 680;
    const barRowH = 44;
    const topPad = 38;
    const bottomPad = 24;
    const height = topPad + criteriaNames.length * barRowH + bottomPad;
    const leftPad = 195;
    const rightPad = 130;
    const plotW = width - leftPad - rightPad;

    const rows = criteriaNames.map(function (name, i) {
      return { name: name, weight: weights[i] || 0, color: i === 0 ? '#10b981' : (i === criteriaNames.length - 1 ? '#0f766e' : '#111827') };
    });
    const maxW = Math.max(0.35, Math.max.apply(null, rows.map(function (r) { return r.weight; })) * 1.15);

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:${FONT_STACK};max-width:100%;height:auto;" data-chart-id="criteria-weights">`);
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
    parts.push(`<text x="16" y="22" font-size="13" font-weight="700" fill="#111827">Bobot Kriteria</text>`);

    [0, 0.1, 0.2, 0.3, 0.4, 0.5].forEach(function (tick) {
      if (tick > maxW) return;
      const gx = leftPad + (tick / maxW) * plotW;
      parts.push(`<line x1="${gx}" y1="${topPad}" x2="${gx}" y2="${height - bottomPad}" stroke="#f1f5f9" stroke-width="1"/>`);
      parts.push(`<text x="${gx}" y="${height - 8}" text-anchor="middle" font-size="10" fill="#6b7280">${Math.round(tick * 100)}%</text>`);
    });

    rows.forEach(function (r, idx) {
      const y = topPad + idx * barRowH + 8;
      const bw = Math.max(2, (r.weight / maxW) * plotW);
      parts.push(`<text x="${leftPad - 12}" y="${y + 18}" text-anchor="end" font-size="12" font-weight="600" fill="#111827">${escapeXml(truncateText(r.name, 26))}</text>`);
      parts.push(`<rect x="${leftPad}" y="${y + 3}" width="${plotW}" height="22" rx="6" fill="#f3f4f6"/>`);
      parts.push(`<rect x="${leftPad}" y="${y + 3}" width="${bw.toFixed(1)}" height="22" rx="6" fill="${PALETTE[idx % PALETTE.length]}"/>`);
      parts.push(`<text x="${leftPad + bw + 8}" y="${y + 18}" font-size="11.5" font-weight="700" fill="#111827">${(r.weight * 100).toFixed(2)}% (${r.weight.toFixed(4)})</text>`);
    });

    parts.push(`</svg>`);
    container.innerHTML = parts.join('');
  }

  /**
   * 5. Stacked Criterion Contribution Chart for Synthesis
   */
  function renderStackedContributionChart(container, synthResult, criteriaNames) {
    if (!container) return;
    const items = synthResult.items || [];
    const width = 680;
    const rowH = 54;
    const topPad = 48;
    const legendRows = Math.ceil(criteriaNames.length / 3);
    const bottomPad = 36 + legendRows * 22;
    const height = topPad + items.length * rowH + bottomPad;
    const leftPad = 115;
    const rightPad = 100;
    const plotW = width - leftPad - rightPad;
    const maxScore = 0.5;

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:${FONT_STACK};max-width:100%;height:auto;" data-chart-id="stacked-synthesis">`);
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
    parts.push(`<text x="16" y="24" font-size="13" font-weight="700" fill="#111827">Kontribusi Kriteria (Normals)</text>`);

    [0, 0.1, 0.2, 0.3, 0.4, 0.5].forEach(function (tick) {
      const gx = leftPad + (tick / maxScore) * plotW;
      parts.push(`<line x1="${gx}" y1="${topPad - 6}" x2="${gx}" y2="${topPad + items.length * rowH}" stroke="#f1f5f9" stroke-width="1"/>`);
      parts.push(`<text x="${gx}" y="${topPad + items.length * rowH + 16}" text-anchor="middle" font-size="10.5" fill="#6b7280">${Math.round(tick * 100)}%</text>`);
    });

    items.forEach(function (item, rIdx) {
      const y = topPad + rIdx * rowH + 10;
      parts.push(`<text x="${leftPad - 12}" y="${y + 20}" text-anchor="end" font-size="12.5" font-weight="700" fill="#111827">#${item.rank} ${escapeXml(item.name)}</text>`);
      let curX = leftPad;
      item.contributions.forEach(function (val, cIdx) {
        const segW = (val / maxScore) * plotW;
        if (segW > 0.5) {
          parts.push(`<rect x="${curX.toFixed(1)}" y="${y + 2}" width="${segW.toFixed(1)}" height="28" fill="${PALETTE[cIdx % PALETTE.length]}" stroke="#ffffff" stroke-width="1.2"/>`);
          if (segW >= 34) {
            parts.push(`<text x="${(curX + segW / 2).toFixed(1)}" y="${y + 20}" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">${(val * 100).toFixed(1)}%</text>`);
          }
        }
        curX += segW;
      });
      parts.push(`<text x="${curX + 8}" y="${y + 20}" font-size="12" font-weight="700" fill="#111827">${(item.normal * 100).toFixed(2)}%</text>`);
    });

    const legY0 = topPad + items.length * rowH + 34;
    criteriaNames.forEach(function (name, i) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const lx = 24 + col * 218;
      const ly = legY0 + row * 22;
      parts.push(`<rect x="${lx}" y="${ly}" width="11" height="11" rx="3" fill="${PALETTE[i % PALETTE.length]}"/>`);
      parts.push(`<text x="${lx + 17}" y="${ly + 10}" font-size="11" fill="#374151">${escapeXml(truncateText(name, 25))}</text>`);
    });

    parts.push(`</svg>`);
    container.innerHTML = parts.join('');
  }

  /**
   * 6. Gradient Sensitivity Line Chart (Clean Curve Style + Interactive Hover Tooltip)
   */
  function renderGradientSensitivityChart(container, sensData, altNames, criterionName, simWeight) {
    if (!container) return;
    const width = 720;
    const legCols = Math.min(3, Math.max(1, altNames.length));
    const legRows = Math.ceil(altNames.length / legCols);
    const leftPad = 60;
    const rightPad = 24;
    const topPad = 52;
    const bottomPad = 62 + legRows * 24;
    const height = 388 + legRows * 24;
    const plotW = width - leftPad - rightPad;
    const plotH = height - topPad - bottomPad;

    const series = sensData.series || [];
    let maxY = 0.45;
    series.forEach(function (pt) {
      pt.scores.forEach(function (s) { if (s > maxY) maxY = s; });
    });
    maxY = Math.min(1, Math.ceil(maxY * 10) / 10 + 0.05);
    const minY = Math.max(0, Math.floor(Math.min.apply(null, series.flatMap(function (p) { return p.scores; })) * 10) / 10 - 0.05);
    const spanY = Math.max(0.1, maxY - minY);

    function mapX(w) { return leftPad + w * plotW; }
    function mapY(s) { return topPad + plotH - ((s - minY) / spanY) * plotH; }

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:${FONT_STACK};max-width:100%;height:auto;" data-chart-id="sensitivity-gradient">`);
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
    parts.push(`<text x="16" y="26" font-size="13" font-weight="700" fill="#111827">Sensitivitas — ${escapeXml(criterionName)}</text>`);

    for (let g = 0; g <= 5; g++) {
      const val = minY + (spanY * g) / 5;
      const gy = mapY(val);
      parts.push(`<line x1="${leftPad}" y1="${gy.toFixed(1)}" x2="${leftPad + plotW}" y2="${gy.toFixed(1)}" stroke="#f1f5f9" stroke-width="1"/>`);
      parts.push(`<text x="${leftPad - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#6b7280">${(val * 100).toFixed(1)}%</text>`);
    }

    [0, 0.2, 0.4, 0.6, 0.8, 1.0].forEach(function (tick) {
      const gx = mapX(tick);
      parts.push(`<text x="${gx.toFixed(1)}" y="${topPad + plotH + 20}" text-anchor="middle" font-size="10.5" fill="#6b7280">${Math.round(tick * 100)}%</text>`);
    });

    parts.push(`<line x1="${leftPad}" y1="${topPad + plotH}" x2="${leftPad + plotW}" y2="${topPad + plotH}" stroke="#e5e7eb"/>`);
    parts.push(`<text x="${leftPad + plotW / 2}" y="${topPad + plotH + 38}" text-anchor="middle" font-size="11" font-weight="600" fill="#374151">Bobot "${escapeXml(criterionName)}" (%)</text>`);

    // Current Base Weight Line
    const baseX = mapX(sensData.baseWeight);
    parts.push(`<line x1="${baseX.toFixed(1)}" y1="${topPad}" x2="${baseX.toFixed(1)}" y2="${topPad + plotH}" stroke="#1e293b" stroke-width="1.4" stroke-dasharray="4 4"/>`);
    const pillX = Math.min(leftPad + plotW - 94, Math.max(leftPad, baseX - 47));
    parts.push(`<rect x="${pillX.toFixed(1)}" y="${topPad + 4}" width="94" height="19" rx="9" fill="#1e293b"/>`);
    parts.push(`<text x="${(pillX + 47).toFixed(1)}" y="${topPad + 17}" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">Basis: ${(sensData.baseWeight * 100).toFixed(1)}%</text>`);

    // Live Simulation Weight Line (synced with Simulasi Bobot sliders)
    if (typeof simWeight === 'number' && isFinite(simWeight) && Math.abs(simWeight - sensData.baseWeight) > 0.0005) {
      const clampedSim = Math.max(0, Math.min(1, simWeight));
      const simX = mapX(clampedSim);
      const simPillW = 106;
      const simPillX = Math.min(leftPad + plotW - simPillW, Math.max(leftPad, simX - simPillW / 2));
      const overlapsBase = Math.abs(simPillX - pillX) < 98;
      const simPillY = overlapsBase ? topPad + 27 : topPad + 4;
      parts.push(`<line x1="${simX.toFixed(1)}" y1="${topPad}" x2="${simX.toFixed(1)}" y2="${topPad + plotH}" stroke="#06b6d4" stroke-width="2"/>`);
      parts.push(`<rect x="${simPillX.toFixed(1)}" y="${simPillY}" width="${simPillW}" height="19" rx="9" fill="#06b6d4"/>`);
      parts.push(`<text x="${(simPillX + simPillW / 2).toFixed(1)}" y="${simPillY + 13}" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">Simulasi: ${(clampedSim * 100).toFixed(1)}%</text>`);
    }

    // Rank Reversal Breakpoints
    (sensData.breakpoints || []).forEach(function (bp, idx) {
      const bx = mapX(bp.weight);
      parts.push(`<line x1="${bx.toFixed(1)}" y1="${topPad}" x2="${bx.toFixed(1)}" y2="${topPad + plotH}" stroke="#ef4444" stroke-width="1.5" stroke-dasharray="3 3"/>`);
      const labelY = topPad + 28 + (idx % 2) * 20;
      const boxX = Math.min(leftPad + plotW - 106, Math.max(leftPad + 2, bx - 53));
      parts.push(`<rect x="${boxX.toFixed(1)}" y="${labelY}" width="106" height="18" rx="6" fill="#fef2f2" stroke="#fecaca"/>`);
      parts.push(`<text x="${(boxX + 53).toFixed(1)}" y="${labelY + 12}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#dc2626">Flip @ ${(bp.weight * 100).toFixed(1)}%</text>`);
    });

    // Alternative Lines & Multi-row Bottom Legend
    const legY0 = topPad + plotH + 62;
    const legStep = plotW / legCols;
    altNames.forEach(function (name, aIdx) {
      const color = getAltColor(name, aIdx);
      const pts = series.map(function (pt) {
        return mapX(pt.weight).toFixed(1) + ',' + mapY(pt.scores[aIdx]).toFixed(1);
      }).join(' ');
      parts.push(`<polyline fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" points="${pts}"/>`);

      const endScore = series.length ? series[series.length - 1].scores[aIdx] : 0;
      const col = aIdx % legCols;
      const row = Math.floor(aIdx / legCols);
      const lx = leftPad + col * legStep;
      const ly = legY0 + row * 22;
      parts.push(`<circle cx="${lx + 6}" cy="${ly}" r="4.5" fill="${color}"/>`);
      parts.push(`<text x="${lx + 16}" y="${ly + 4}" font-size="11.5" font-weight="700" fill="#111827">${escapeXml(truncateText(name, 16))} <tspan font-weight="500" fill="#6b7280">(100%: ${(endScore * 100).toFixed(1)}%)</tspan></text>`);
    });

    // Hover overlay group (hidden until pointer moves over plot)
    parts.push(`<g class="sens-hover-layer" style="display:none;pointer-events:none;">`);
    parts.push(`<rect class="sens-hover-band" x="0" y="${topPad}" width="26" height="${plotH}" fill="#06b6d4" fill-opacity="0.1"/>`);
    parts.push(`<line class="sens-hover-line" x1="0" y1="${topPad}" x2="0" y2="${topPad + plotH}" stroke="#06b6d4" stroke-width="1.3"/>`);
    parts.push(`<rect class="sens-tip-box" x="0" y="${topPad + 6}" width="136" height="${24 + altNames.length * 16}" rx="10" fill="#1e293b" opacity="0.95"/>`);
    parts.push(`<text class="sens-tip-title" x="0" y="${topPad + 22}" font-size="10.5" font-weight="700" fill="#22d3ee"></text>`);
    altNames.forEach(function (_, aIdx) {
      parts.push(`<text class="sens-tip-row-${aIdx}" x="0" y="${topPad + 38 + aIdx * 16}" font-size="10.5" fill="#ffffff"></text>`);
    });
    parts.push(`</g>`);

    parts.push(`<rect class="sens-hit-area" x="${leftPad}" y="${topPad}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>`);
    parts.push(`</svg>`);
    container.innerHTML = parts.join('');

    // Wire interactive hover tooltip
    const svg = container.querySelector('svg');
    const hit = svg && svg.querySelector('.sens-hit-area');
    const hoverLayer = svg && svg.querySelector('.sens-hover-layer');
    if (!svg || !hit || !hoverLayer || series.length === 0) return;

    const band = svg.querySelector('.sens-hover-band');
    const vline = svg.querySelector('.sens-hover-line');
    const tipBox = svg.querySelector('.sens-tip-box');
    const tipTitle = svg.querySelector('.sens-tip-title');

    function showTooltipAtClientX(clientX) {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const scaleX = width / rect.width;
      const svgX = (clientX - rect.left) * scaleX;
      const ratio = Math.max(0, Math.min(1, (svgX - leftPad) / plotW));
      const idx = Math.round(ratio * (series.length - 1));
      const pt = series[idx];
      if (!pt) return;

      const px = mapX(pt.weight);
      hoverLayer.style.display = 'inline';
      band.setAttribute('x', (px - 13).toFixed(1));
      vline.setAttribute('x1', px.toFixed(1));
      vline.setAttribute('x2', px.toFixed(1));

      const boxX = px + 142 > leftPad + plotW ? px - 144 : px + 8;
      tipBox.setAttribute('x', boxX.toFixed(1));
      tipTitle.setAttribute('x', (boxX + 10).toFixed(1));
      tipTitle.textContent = 'Bobot: ' + (pt.weight * 100).toFixed(1) + '%';

      altNames.forEach(function (name, aIdx) {
        const rowEl = svg.querySelector('.sens-tip-row-' + aIdx);
        if (rowEl) {
          rowEl.setAttribute('x', (boxX + 10).toFixed(1));
          rowEl.textContent = name + ': ' + (pt.scores[aIdx] * 100).toFixed(2) + '%';
        }
      });
    }

    hit.addEventListener('mousemove', function (e) {
      showTooltipAtClientX(e.clientX);
    });

    hit.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches[0]) {
        showTooltipAtClientX(e.touches[0].clientX);
      }
    }, { passive: true });

    hit.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches[0]) {
        showTooltipAtClientX(e.touches[0].clientX);
      }
    }, { passive: true });

    hit.addEventListener('mouseleave', function () {
      hoverLayer.style.display = 'none';
    });
  }

  /**
   * 7. Dynamic Sensitivity Live Bars
   */
  function renderDynamicSensitivityBars(container, synthItems) {
    if (!container) return;
    const width = 560;
    const rowH = 44;
    const topPad = 32;
    const height = topPad + synthItems.length * rowH + 14;
    const leftPad = 128;
    const rightPad = 136;
    const plotW = width - leftPad - rightPad;

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:${FONT_STACK};max-width:100%;height:auto;" data-chart-id="sensitivity-dynamic">`);
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
    parts.push(`<text x="12" y="20" font-size="12.5" font-weight="700" fill="#111827">Peringkat Simulasi</text>`);

    synthItems.forEach(function (item, idx) {
      const y = topPad + idx * rowH + 6;
      const color = getAltColor(item.name, item.index);
      const bw = Math.max(4, Math.min(1, item.normal / 0.65) * plotW);
      parts.push(`<text x="${leftPad - 10}" y="${y + 18}" text-anchor="end" font-size="12" font-weight="700" fill="#111827">#${item.rank} ${escapeXml(truncateText(item.name, 14))}</text>`);
      parts.push(`<rect x="${leftPad}" y="${y + 2}" width="${plotW}" height="24" rx="6" fill="#f3f4f6"/>`);
      parts.push(`<rect x="${leftPad}" y="${y + 2}" width="${bw.toFixed(1)}" height="24" rx="6" fill="${color}"/>`);
      parts.push(`<text x="${leftPad + bw + 8}" y="${y + 18}" font-size="11.5" font-weight="700" fill="#111827">${(item.normal * 100).toFixed(2)}% (Ideal ${item.ideal.toFixed(3)})</text>`);
    });

    parts.push(`</svg>`);
    container.innerHTML = parts.join('');
  }

  /**
   * 8. Demographics & Strict Usage Charts
   */
  function renderDemographicsCharts(containerFreq, containerApps, demographics) {
    if (containerFreq && demographics.freqDist) {
      const order = ['1-2 kali', '3-5 kali', '6-10 kali', 'Lebih dari 10 kali'];
      const keys = order.filter(function (k) { return demographics.freqDist[k] !== undefined; });
      Object.keys(demographics.freqDist).forEach(function (k) {
        if (keys.indexOf(k) === -1) keys.push(k);
      });
      const vals = keys.map(function (k) { return demographics.freqDist[k] || 0; });
      const totalFreq = vals.reduce(function (a, b) { return a + b; }, 0);
      renderSimpleBarSvg(containerFreq, 'Frekuensi Pemakaian Ojek Online / Bulan (n=' + totalFreq + ')', keys, vals, '#0369a1', 'demographics-freq');
    }

    if (containerApps && demographics.appUsageStrict) {
      const keys = Object.keys(demographics.appUsageStrict);
      const vals = keys.map(function (k) { return demographics.appUsageStrict[k] || 0; });
      renderSimpleBarSvg(containerApps, 'Responden Valid per Aplikasi (Strict Mode)', keys, vals, '#f97316', 'demographics-apps');
    }
  }

  function renderSimpleBarSvg(container, title, labels, values, defaultColor, chartId) {
    const width = 460;
    const rowH = 38;
    const topPad = 36;
    const height = topPad + Math.max(1, labels.length) * rowH + 14;
    const leftPad = 140;
    const rightPad = 65;
    const plotW = width - leftPad - rightPad;
    const maxVal = Math.max(1, Math.max.apply(null, values) * 1.15);

    const parts = [];
    parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:${FONT_STACK};max-width:100%;height:auto;" data-chart-id="${chartId}">`);
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
    parts.push(`<text x="12" y="22" font-size="12.5" font-weight="700" fill="#111827">${escapeXml(title)}</text>`);

    labels.forEach(function (lbl, i) {
      const y = topPad + i * rowH + 4;
      const v = values[i] || 0;
      const bw = Math.max(2, (v / maxVal) * plotW);
      const color = ALT_COLORS[lbl] || defaultColor;
      parts.push(`<text x="${leftPad - 10}" y="${y + 17}" text-anchor="end" font-size="11.5" font-weight="600" fill="#374151">${escapeXml(truncateText(lbl, 20))}</text>`);
      parts.push(`<rect x="${leftPad}" y="${y + 3}" width="${plotW}" height="20" rx="5" fill="#f3f4f6"/>`);
      parts.push(`<rect x="${leftPad}" y="${y + 3}" width="${bw.toFixed(1)}" height="20" rx="5" fill="${color}"/>`);
      parts.push(`<text x="${leftPad + bw + 8}" y="${y + 17}" font-size="11.5" font-weight="700" fill="#111827">${v} org</text>`);
    });

    parts.push(`</svg>`);
    container.innerHTML = parts.join('');
  }

  root.AHPStudio = root.AHPStudio || {};
  root.AHPStudio.Charts = {
    ALT_COLORS: ALT_COLORS,
    PALETTE: PALETTE,
    getAltColor: getAltColor,
    renderHierarchyCanvas: renderHierarchyCanvas,
    renderRadarProfileChart: renderRadarProfileChart,
    renderGroupedCriteriaScoreChart: renderGroupedCriteriaScoreChart,
    renderCriteriaBarChart: renderCriteriaBarChart,
    renderStackedContributionChart: renderStackedContributionChart,
    renderGradientSensitivityChart: renderGradientSensitivityChart,
    renderDynamicSensitivityBars: renderDynamicSensitivityBars,
    renderDemographicsCharts: renderDemographicsCharts
  };
})(typeof window !== 'undefined' ? window : globalThis);
