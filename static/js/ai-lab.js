/**
 * MindFlow AI — Self-Explanatory Visual Story Canvas Controller
 * Every stage renders a HiDPI annotated animated story so anyone can understand
 * how an AI processes a prompt simply by watching the graphics.
 */
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('lab-form');
  const promptInput = document.getElementById('lab-prompt-input');
  const modelSelect = document.getElementById('lab-model-select');
  const submitBtn = document.getElementById('lab-submit-btn');

  const liveChipsEl = document.getElementById('live-typing-chips');
  const liveStatsEl = document.getElementById('live-typing-stats');

  const emptyState = document.getElementById('lab-empty-state');
  const loadingState = document.getElementById('lab-loading-state');
  const errorBanner = document.getElementById('lab-error-banner');
  const errorText = document.getElementById('lab-error-text');
  const stageWorkspace = document.getElementById('lab-stage-workspace');

  const stageProgressTrack = document.getElementById('lab-progress-track');
  const stageProgressBar = document.getElementById('lab-progress-bar');
  const stageCounterLabel = document.getElementById('lab-stage-counter');
  const stepHeader = document.getElementById('lab-step-header');
  const stageTitleEl = document.getElementById('lab-stage-title');
  const stageShortEl = document.getElementById('lab-stage-short');
  const stageDetailEl = document.getElementById('lab-stage-detail');
  const detailToggleBtn = document.getElementById('lab-detail-toggle');
  const detailPanel = document.getElementById('lab-detail-panel');
  const detailWrapper = document.getElementById('lab-detail-wrapper');
  const stepNav = document.getElementById('lab-step-nav');

  const modeStepBtn = document.getElementById('lab-mode-step-btn');
  const modeScrollBtn = document.getElementById('lab-mode-scroll-btn');
  const prevBtn = document.getElementById('lab-prev-btn');
  const nextBtn = document.getElementById('lab-next-btn');
  const replayBtn = document.getElementById('lab-replay-btn');

  const historyList = document.getElementById('lab-history-list');

  if (!form || !promptInput) return;

  let currentPipeline = null;
  let currentStage = 1;
  let viewMode = 'step'; // 'step' or 'scroll'
  let activeRafs = [];
  let tokenStreamTimers = [];
  let typingTimer = null;
  let livePreviewTimer = null;

  const reduced = () => window.MindFlow && window.MindFlow.prefersReducedMotion();

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function setupHiDPICanvas(canvas, cssHeight) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(300, canvas.parentElement.clientWidth - 16 || 680);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(cssHeight * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${cssHeight}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, width, height: cssHeight };
  }

  function drawRoundedBox(ctx, x, y, w, h, r, fill, stroke, lineWidth = 1.5) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
    } else {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
    const words = (text || '').split(/\s+/);
    let line = '';
    let lineIdx = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        if (lineIdx >= maxLines - 1) {
          ctx.fillText(line.slice(0, Math.max(4, line.length - 3)) + '...', x, y + lineIdx * lineHeight);
          return;
        }
        ctx.fillText(line, x, y + lineIdx * lineHeight);
        line = words[i];
        lineIdx += 1;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, y + lineIdx * lineHeight);
  }

  function clearTimers() {
    activeRafs.forEach((id) => cancelAnimationFrame(id));
    activeRafs = [];
    tokenStreamTimers.forEach((t) => clearTimeout(t));
    tokenStreamTimers = [];
    if (typingTimer) {
      clearInterval(typingTimer);
      typingTimer = null;
    }
  }

  function setViewMode(mode) {
    viewMode = mode === 'scroll' ? 'scroll' : 'step';
    const activeCls = 'px-3 py-1.5 rounded-lg font-semibold bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 cursor-pointer transition';
    const idleCls = 'px-3 py-1.5 rounded-lg font-medium text-slate-400 hover:text-white cursor-pointer transition';
    if (modeStepBtn) modeStepBtn.className = viewMode === 'step' ? activeCls : idleCls;
    if (modeScrollBtn) modeScrollBtn.className = viewMode === 'scroll' ? activeCls : idleCls;

    if (!currentPipeline) return;
    if (viewMode === 'scroll') {
      renderScrollAllMode();
    } else {
      goToStage(currentStage);
    }
  }

  // Live typing tokenizer preview
  async function updateLiveTypingPreview() {
    if (!liveChipsEl || !liveStatsEl) return;
    try {
      const data = await window.MindFlow.apiFetch('/api/ai-lab/tokenize-preview/', {
        method: 'POST',
        body: JSON.stringify({
          text: promptInput.value,
          model: modelSelect ? modelSelect.value : 'gpt-4o',
        }),
      });
      liveStatsEl.textContent = `${data.token_count} tokens • ${data.char_count} chars`;
      liveChipsEl.innerHTML = '';
      if (!data.tokens.length) {
        liveChipsEl.innerHTML = '<span class="text-[11px] text-slate-500 font-mono">Start typing to see tokens form live...</span>';
        return;
      }
      data.tokens.slice(0, 32).forEach((tok) => {
        const chip = document.createElement('span');
        chip.className = `token-chip !py-0.5 !px-2 !text-xs token-color-${tok.color_index}`;
        chip.textContent = tok.display;
        liveChipsEl.appendChild(chip);
      });
      if (data.tokens.length > 32) {
        const more = document.createElement('span');
        more.className = 'text-[11px] text-slate-400 font-mono px-1';
        more.textContent = `+${data.tokens.length - 32}`;
        liveChipsEl.appendChild(more);
      }
    } catch {
      // ignore transient typing errors
    }
  }

  promptInput.addEventListener('input', () => {
    clearTimeout(livePreviewTimer);
    livePreviewTimer = setTimeout(updateLiveTypingPreview, 140);
  });
  if (modelSelect) {
    modelSelect.addEventListener('change', updateLiveTypingPreview);
  }
  updateLiveTypingPreview();

  document.querySelectorAll('.lab-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      promptInput.value = btn.dataset.prompt || '';
      updateLiveTypingPreview();
      runExploration();
    });
  });

  if (detailToggleBtn && detailPanel) {
    detailToggleBtn.addEventListener('click', () => {
      const hidden = detailPanel.classList.toggle('hidden');
      detailToggleBtn.setAttribute('aria-expanded', String(!hidden));
      detailToggleBtn.querySelector('span').textContent = hidden
        ? 'Show Detailed Explanation'
        : 'Hide Detailed Explanation';
    });
  }

  if (modeStepBtn) {
    modeStepBtn.addEventListener('click', () => setViewMode('step'));
  }
  if (modeScrollBtn) {
    modeScrollBtn.addEventListener('click', () => setViewMode('scroll'));
  }

  document.querySelectorAll('.lab-stage-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      if (!currentPipeline) return;
      const targetStage = Number(pill.dataset.stage);
      if (viewMode === 'scroll') {
        const targetPanel = document.querySelector(`.lab-stage-panel[data-stage="${targetStage}"]`);
        if (targetPanel) targetPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        goToStage(targetStage);
      }
    });
  });

  prevBtn.addEventListener('click', () => {
    if (!currentPipeline || currentStage <= 1) return;
    goToStage(currentStage - 1);
  });

  nextBtn.addEventListener('click', () => {
    if (!currentPipeline) return;
    if (currentStage >= 5) {
      goToStage(1);
    } else {
      goToStage(currentStage + 1);
    }
  });

  replayBtn.addEventListener('click', () => {
    if (!currentPipeline) return;
    if (viewMode === 'scroll') {
      renderScrollAllMode();
    } else {
      renderStageVisual(currentStage);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (!currentPipeline || viewMode !== 'step') return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
    if (e.key === 'ArrowRight' && currentStage < 5) {
      goToStage(currentStage + 1);
    } else if (e.key === 'ArrowLeft' && currentStage > 1) {
      goToStage(currentStage - 1);
    }
  });

  /* =========================================================================
   * STAGE 1 VISUAL STORY: User Question -> System Instruction Wrapper & Check -> Tokenizer
   * ========================================================================= */
  function renderStage1() {
    const prompt = currentPipeline.prompt;
    const charEl = document.getElementById('stage-1-char-count');
    if (charEl) charEl.textContent = `${prompt.length} characters`;

    const canvas = document.getElementById('stage-1-story-canvas');
    if (!canvas) return;
    const { ctx, width, height } = setupHiDPICanvas(canvas, 320);
    let t = 0;

    function draw() {
      ctx.clearRect(0, 0, width, height);
      const progress = reduced() ? 1 : Math.min(1, t / 130);
      const loopPulse = reduced() ? 0.5 : (t % 90) / 90;

      // Step cards coordinates
      const pad = 16;
      const gap = Math.max(20, width * 0.045);
      const boxW = (width - pad * 2 - gap * 2) / 3;
      const boxY = 38;
      const boxH = 210;

      const x1 = pad;
      const x2 = pad + boxW + gap;
      const x3 = pad + (boxW + gap) * 2;

      // 1. User Question Box
      drawRoundedBox(ctx, x1, boxY, boxW, boxH, 14, 'rgba(15, 23, 42, 0.9)', 'rgba(56, 189, 248, 0.55)', 1.6);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('1. YOUR QUESTION', x1 + 14, boxY + 24);

      drawRoundedBox(ctx, x1 + 12, boxY + 42, boxW - 24, 96, 10, 'rgba(30, 58, 138, 0.32)', 'rgba(96, 165, 250, 0.4)', 1.2);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '13px Inter, sans-serif';
      drawWrappedText(ctx, `"${prompt}"`, x1 + 22, boxY + 66, boxW - 44, 19, 3);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '11px Inter, sans-serif';
      ctx.fillText(`Raw text (${prompt.length} chars)`, x1 + 14, boxY + 165);
      ctx.fillStyle = '#34d399';
      ctx.fillText('✓ Submitted to AI app', x1 + 14, boxY + 188);

      // Animated Arrow 1 -> 2
      const arrow1Start = x1 + boxW + 2;
      const arrow1End = x2 - 4;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(arrow1Start, boxY + boxH / 2);
      ctx.lineTo(arrow1End, boxY + boxH / 2);
      ctx.stroke();

      const orb1X = arrow1Start + (arrow1End - arrow1Start) * loopPulse;
      ctx.beginPath();
      ctx.arc(orb1X, boxY + boxH / 2, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#22d3ee';
      ctx.fill();

      // 2. AI Gateway Wrapper + Scanner Box
      drawRoundedBox(ctx, x2, boxY, boxW, boxH, 14, 'rgba(15, 23, 42, 0.92)', 'rgba(168, 85, 247, 0.6)', 1.8);
      ctx.fillStyle = '#c084fc';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.fillText('2. GATEWAY PACKAGING', x2 + 14, boxY + 24);

      // System block snapping in
      const sysOffset = reduced() ? 0 : Math.max(0, (1 - Math.min(1, progress * 2.2)) * -18);
      drawRoundedBox(ctx, x2 + 12, boxY + 40 + sysOffset, boxW - 24, 40, 8, 'rgba(168, 85, 247, 0.18)', 'rgba(192, 132, 252, 0.5)', 1.2);
      ctx.fillStyle = '#e9d5ff';
      ctx.font = '11px JetBrains Mono, monospace';
      ctx.fillText('System: "Be clear & helpful"', x2 + 20, boxY + 64 + sysOffset);

      // User block snapped below
      drawRoundedBox(ctx, x2 + 12, boxY + 88, boxW - 24, 44, 8, 'rgba(34, 211, 238, 0.15)', 'rgba(34, 211, 238, 0.45)', 1.2);
      ctx.fillStyle = '#cffafe';
      ctx.fillText('User: "' + prompt.slice(0, Math.max(8, Math.floor((boxW - 76) / 7))) + '..."', x2 + 20, boxY + 114);

      // Laser scanner line sweeping inside Gateway
      if (!reduced()) {
        const scanY = boxY + 38 + ((Math.sin(t * 0.07) + 1) * 0.5) * 96;
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x2 + 10, scanY);
        ctx.lineTo(x2 + boxW - 10, scanY);
        ctx.stroke();
      }

      ctx.fillStyle = '#34d399';
      ctx.font = '11px Inter, sans-serif';
      ctx.fillText('✓ Safety & length verified', x2 + 14, boxY + 165);
      ctx.fillText('✓ Prompt envelope ready', x2 + 14, boxY + 188);

      // Animated Arrow 2 -> 3
      const arrow2Start = x2 + boxW + 2;
      const arrow2End = x3 - 4;
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(arrow2Start, boxY + boxH / 2);
      ctx.lineTo(arrow2End, boxY + boxH / 2);
      ctx.stroke();

      const orb2X = arrow2Start + (arrow2End - arrow2Start) * ((loopPulse + 0.5) % 1);
      ctx.beginPath();
      ctx.arc(orb2X, boxY + boxH / 2, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#c084fc';
      ctx.fill();

      // 3. Dispatching to Tokenizer
      drawRoundedBox(ctx, x3, boxY, boxW, boxH, 14, 'rgba(15, 23, 42, 0.9)', 'rgba(52, 211, 153, 0.55)', 1.6);
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.fillText('3. SENT TO TOKENIZER', x3 + 14, boxY + 24);

      // Moving conveyor packets inside Box 3
      const pktLabels = ['[SYS]', '[USR]', '[TXT]'];
      pktLabels.forEach((lbl, idx) => {
        const px = x3 + 18 + (((t * 1.4 + idx * 55) % Math.max(60, boxW - 76)));
        const py = boxY + 62 + idx * 34;
        drawRoundedBox(ctx, px, py, 46, 24, 6, 'rgba(16, 185, 129, 0.2)', '#34d399', 1.2);
        ctx.fillStyle = '#a7f3d0';
        ctx.font = '10px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(lbl, px + 23, py + 15);
      });

      ctx.textAlign = 'left';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px Inter, sans-serif';
      ctx.fillText('Next: Words will be sliced', x3 + 14, boxY + 188);

      // Bottom visual story caption bar
      drawRoundedBox(ctx, pad, height - 48, width - pad * 2, 34, 10, 'rgba(34, 211, 238, 0.08)', 'rgba(34, 211, 238, 0.25)', 1);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Think of this like putting your letter into an official envelope before sending it to the AI brain.', width / 2, height - 27);

      t += 1;
      if (!reduced()) activeRafs.push(requestAnimationFrame(draw));
    }
    draw();
  }

  /* =========================================================================
   * STAGE 2 VISUAL STORY: Word Slicer -> Dictionary IDs -> 2D Meaning Map
   * ========================================================================= */
  function renderStage2() {
    const tokData = currentPipeline.input_tokenization;
    const container = document.getElementById('stage-2-tokens');
    const countEl = document.getElementById('stage-2-token-count');
    const modeEl = document.getElementById('stage-2-tokenizer-mode');

    countEl.textContent = `${tokData.token_count} tokens`;
    modeEl.textContent = tokData.is_exact ? `Exact (${tokData.encoding})` : 'Subword Tokens';
    container.innerHTML = '';

    tokData.tokens.forEach((tok, idx) => {
      const chip = document.createElement('div');
      chip.className = `token-chip token-color-${tok.color_index} flex-col items-start !gap-0.5 !py-1.5 !px-2.5`;
      chip.innerHTML = `
        <span class="font-semibold">${escapeHtml(tok.display)}</span>
        <span class="text-[10px] opacity-70">#${tok.id}</span>
      `;
      container.appendChild(chip);
      if (!reduced() && typeof window.gsap !== 'undefined') {
        window.gsap.fromTo(
          chip,
          { y: 14, opacity: 0, scale: 0.88 },
          { y: 0, opacity: 1, scale: 1, duration: 0.3, delay: Math.min(idx * 0.035, 0.7) }
        );
      }
    });

    const canvas = document.getElementById('stage-2-story-canvas');
    if (!canvas) return;
    const { ctx, width, height } = setupHiDPICanvas(canvas, 350);
    const sample = tokData.tokens.slice(0, 6);
    const chipPalette = ['#22d3ee', '#60a5fa', '#c084fc', '#34d399', '#f472b6', '#fbbf24'];
    let t = 0;

    function draw() {
      ctx.clearRect(0, 0, width, height);
      const pad = 16;

      // TOP BAND: Slicing sentence into token pieces
      drawRoundedBox(ctx, pad, 14, width - pad * 2, 108, 12, 'rgba(15, 23, 42, 0.85)', 'rgba(59, 130, 246, 0.4)', 1.4);
      ctx.fillStyle = '#60a5fa';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('1. SLICING YOUR SENTENCE INTO SUBWORD TOKENS (LASER CUTTER)', pad + 14, 34);

      const chipGap = 10;
      const availW = width - pad * 2 - 28;
      const chipW = Math.min(118, (availW - chipGap * Math.max(0, sample.length - 1)) / Math.max(1, sample.length));
      const sliceWave = reduced() ? 1 : Math.min(1, (t % 150) / 55);

      sample.forEach((tok, i) => {
        const spread = i * (chipW + chipGap * sliceWave);
        const cx = pad + 14 + spread;
        const cy = 50;
        const col = chipPalette[i % chipPalette.length];

        drawRoundedBox(ctx, cx, cy, chipW, 48, 9, `${col}22`, col, 1.5);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 12px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(tok.display.slice(0, 10), cx + chipW / 2, cy + 21);

        ctx.fillStyle = col;
        ctx.font = '10px JetBrains Mono, monospace';
        ctx.fillText(`ID: ${tok.id}`, cx + chipW / 2, cy + 38);

        // Laser cutter beam between chips
        if (!reduced() && i < sample.length - 1 && (t % 150) < 70) {
          const lx = cx + chipW + (chipGap * sliceWave) / 2;
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(lx, cy - 6);
          ctx.lineTo(lx, cy + 54);
          ctx.stroke();
        }
      });

      // BOTTOM LEFT: Dictionary Lookup (Token -> Number)
      const leftW = (width - pad * 3) * 0.48;
      const rightX = pad * 2 + leftW;
      const rightW = (width - pad * 3) * 0.52;
      const botY = 136;
      const botH = 198;

      drawRoundedBox(ctx, pad, botY, leftW, botH, 12, 'rgba(15, 23, 42, 0.85)', 'rgba(34, 211, 238, 0.4)', 1.4);
      ctx.fillStyle = '#22d3ee';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('2. VOCABULARY NUMBER LOOKUP', pad + 14, botY + 22);

      const activeRow = reduced() ? 0 : Math.floor(t / 40) % Math.max(1, Math.min(4, sample.length));
      sample.slice(0, 4).forEach((tok, idx) => {
        const ry = botY + 38 + idx * 36;
        const isHot = idx === activeRow;
        drawRoundedBox(
          ctx,
          pad + 14,
          ry,
          leftW - 28,
          28,
          7,
          isHot ? 'rgba(34, 211, 238, 0.2)' : 'rgba(30, 41, 59, 0.55)',
          isHot ? '#22d3ee' : 'rgba(148, 163, 184, 0.2)',
          1.2
        );
        ctx.fillStyle = '#f8fafc';
        ctx.font = '11px JetBrains Mono, monospace';
        ctx.fillText(tok.display.slice(0, 12), pad + 24, ry + 18);

        ctx.fillStyle = isHot ? '#22d3ee' : '#94a3b8';
        ctx.textAlign = 'right';
        ctx.fillText(`→ #${tok.id}`, pad + leftW - 24, ry + 18);
        ctx.textAlign = 'left';
      });

      // BOTTOM RIGHT: Meaning Map (Semantic Vector Space)
      drawRoundedBox(ctx, rightX, botY, rightW, botH, 12, 'rgba(15, 23, 42, 0.85)', 'rgba(168, 85, 247, 0.45)', 1.4);
      ctx.fillStyle = '#c084fc';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.fillText('3. MEANING MAP (SIMILAR IDEAS SIT NEAR)', rightX + 14, botY + 22);

      const mapCX = rightX + rightW / 2;
      const mapCY = botY + 114;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rightX + 20, mapCY);
      ctx.lineTo(rightX + rightW - 20, mapCY);
      ctx.moveTo(mapCX, botY + 38);
      ctx.lineTo(mapCX, botY + botH - 18);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '9px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Technical / Code', mapCX, botY + 48);
      ctx.fillText('Everyday Words', mapCX, botY + botH - 8);

      const stars = sample.map((tok, i) => {
        const angle = (i / Math.max(1, sample.length)) * Math.PI * 2 + (tok.id % 7) * 0.3;
        const radX = (rightW * 0.28) * (0.45 + ((tok.id % 5) * 0.12));
        const radY = 48 * (0.45 + ((tok.id % 4) * 0.14));
        return {
          label: tok.text.trim() || tok.display,
          x: mapCX + Math.cos(angle) * radX + (reduced() ? 0 : Math.sin(t * 0.04 + i) * 3),
          y: mapCY + Math.sin(angle) * radY + (reduced() ? 0 : Math.cos(t * 0.04 + i) * 3),
          color: chipPalette[i % chipPalette.length],
        };
      });

      for (let i = 0; i < stars.length; i++) {
        for (let j = i + 1; j < stars.length; j++) {
          if (Math.hypot(stars[i].x - stars[j].x, stars[i].y - stars[j].y) < 105) {
            ctx.beginPath();
            ctx.moveTo(stars[i].x, stars[i].y);
            ctx.lineTo(stars[j].x, stars[j].y);
            ctx.strokeStyle = 'rgba(192, 132, 252, 0.25)';
            ctx.stroke();
          }
        }
      }

      stars.forEach((s) => {
        ctx.beginPath();
        ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
        ctx.fillStyle = `${s.color}28`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.font = '10px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(s.label.slice(0, 9), s.x, s.y - 10);
      });

      t += 1;
      if (!reduced()) activeRafs.push(requestAnimationFrame(draw));
    }
    draw();
  }

  /* =========================================================================
   * STAGE 3 VISUAL STORY: Self-Attention Spotlight + Labeled AI Brain Layers
   * ========================================================================= */
  function renderStage3() {
    const canvas = document.getElementById('stage-3-story-canvas');
    if (!canvas) return;
    const { ctx, width, height } = setupHiDPICanvas(canvas, 410);

    const rawConcepts = currentPipeline.educational_simulation.attention_concepts || [];
    const tokens = (rawConcepts.length ? rawConcepts : ['Explain', 'Python', 'simple', 'words']).slice(0, 5);
    let t = 0;

    const layers = [
      { label: 'Layer 1', sub: 'Grammar & Words', color: '#22d3ee', nodes: 4 },
      { label: 'Layer 2', sub: 'Topic & Intent', color: '#60a5fa', nodes: 5 },
      { label: 'Layer 3', sub: 'Deep Meaning', color: '#a855f7', nodes: 5 },
      { label: 'Output', sub: 'Context Ready ✓', color: '#34d399', nodes: 4 },
    ];

    function draw() {
      ctx.clearRect(0, 0, width, height);
      const pad = 16;

      // TOP SECTION: Self-Attention Spotlight
      drawRoundedBox(ctx, pad, 12, width - pad * 2, 168, 14, 'rgba(15, 23, 42, 0.88)', 'rgba(34, 211, 238, 0.45)', 1.5);
      ctx.fillStyle = '#22d3ee';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('1. SELF-ATTENTION: HOW WORDS CONNECT TO EACH OTHER FOR MEANING', pad + 14, 33);

      const focusIdx = reduced() ? 1 % tokens.length : Math.floor(t / 75) % tokens.length;
      const focusWord = tokens[focusIdx];
      const tokY = 122;
      const tokW = Math.min(110, (width - pad * 2 - 80) / tokens.length);
      const tokPts = tokens.map((word, i) => ({
        word,
        x: pad + 32 + ((width - pad * 2 - 64) * (i + 0.5)) / tokens.length,
        y: tokY,
      }));

      // Attention Arcs from Spotlight word to every other word
      tokPts.forEach((pt, i) => {
        if (i === focusIdx) return;
        const src = tokPts[focusIdx];
        const strength = 0.42 + ((i + focusIdx) % 3) * 0.22;
        const pct = Math.round(strength * 100);
        const midX = (src.x + pt.x) / 2;
        const lift = 28 + Math.abs(i - focusIdx) * 14;

        ctx.beginPath();
        ctx.moveTo(src.x, tokY - 16);
        ctx.quadraticCurveTo(midX, tokY - 16 - lift, pt.x, tokY - 16);
        ctx.strokeStyle = `rgba(34, 211, 238, ${strength})`;
        ctx.lineWidth = 1.2 + strength * 3;
        ctx.stroke();

        // Moving attention bead
        if (!reduced()) {
          const u = ((t * 0.028 + i * 0.2) % 1);
          const bx = (1 - u) * (1 - u) * src.x + 2 * (1 - u) * u * midX + u * u * pt.x;
          const by = (1 - u) * (1 - u) * (tokY - 16) + 2 * (1 - u) * u * (tokY - 16 - lift) + u * u * (tokY - 16);
          ctx.beginPath();
          ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = '#a5f3fc';
          ctx.fill();
        }

        // Percentage pill
        ctx.fillStyle = '#7dd3fc';
        ctx.font = 'bold 10px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${pct}%`, midX, tokY - 18 - lift * 0.48);
      });

      tokPts.forEach((pt, i) => {
        const isFocus = i === focusIdx;
        drawRoundedBox(
          ctx,
          pt.x - tokW / 2,
          pt.y - 16,
          tokW,
          32,
          9,
          isFocus ? 'rgba(34, 211, 238, 0.28)' : 'rgba(30, 41, 59, 0.8)',
          isFocus ? '#22d3ee' : 'rgba(148, 163, 184, 0.35)',
          isFocus ? 2 : 1.2
        );
        ctx.fillStyle = isFocus ? '#ffffff' : '#cbd5e1';
        ctx.font = `${isFocus ? 'bold ' : ''}12px JetBrains Mono, monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(pt.word.slice(0, 10), pt.x, pt.y + 4);
      });

      ctx.fillStyle = '#e0f2fe';
      ctx.font = '12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Focus: "${focusWord}" checks how strongly it relates to surrounding words to understand context.`, width / 2, 165);

      // BOTTOM SECTION: Labeled Deep Neural Layers
      const botY = 194;
      const botH = 204;
      drawRoundedBox(ctx, pad, botY, width - pad * 2, botH, 14, 'rgba(15, 23, 42, 0.88)', 'rgba(168, 85, 247, 0.45)', 1.5);
      ctx.fillStyle = '#c084fc';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('2. PROCESSING SIGNALS THROUGH AI BRAIN LAYERS', pad + 14, botY + 22);

      const activeLayer = reduced() ? 2 : Math.floor((t % 160) / 40);
      const marginX = pad + 66;
      const usableW = width - marginX * 2;
      const netTop = botY + 38;
      const netH = 114;

      const colPts = layers.map((layer, lIdx) => {
        const x = marginX + (usableW * lIdx) / (layers.length - 1);
        const pts = [];
        for (let i = 0; i < layer.nodes; i++) {
          const y = netTop + ((i + 1) * netH) / (layer.nodes + 1);
          pts.push({ x, y });
        }
        return { ...layer, x, pts };
      });

      // Synapses + Traveling Wave Packets
      for (let l = 0; l < colPts.length - 1; l++) {
        const isCurrentWave = l === activeLayer;
        colPts[l].pts.forEach((a, ai) => {
          colPts[l + 1].pts.forEach((b, bi) => {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = isCurrentWave ? 'rgba(34, 211, 238, 0.42)' : 'rgba(129, 140, 248, 0.16)';
            ctx.lineWidth = isCurrentWave ? 1.4 : 0.9;
            ctx.stroke();

            if (!reduced() && isCurrentWave && (ai + bi) % 2 === 0) {
              const p = ((t % 40) / 40);
              const px = a.x + (b.x - a.x) * p;
              const py = a.y + (b.y - a.y) * p;
              ctx.beginPath();
              ctx.arc(px, py, 3, 0, Math.PI * 2);
              ctx.fillStyle = '#22d3ee';
              ctx.fill();
            }
          });
        });
      }

      // Neurons + Clear Layer Labels
      colPts.forEach((col, lIdx) => {
        const lit = lIdx <= activeLayer;
        col.pts.forEach((p, ni) => {
          const pulse = reduced() ? 0 : Math.sin(t * 0.08 + ni + lIdx) * 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, lit ? 9 + pulse * 0.4 : 6, 0, Math.PI * 2);
          ctx.fillStyle = lit ? `${col.color}40` : 'rgba(51, 65, 85, 0.35)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = lit ? col.color : '#64748b';
          ctx.fill();
        });

        ctx.fillStyle = lit ? '#f8fafc' : '#94a3b8';
        ctx.font = 'bold 11px Space Grotesk, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(col.label, col.x, botY + 170);

        ctx.fillStyle = lit ? col.color : '#64748b';
        ctx.font = '10px Inter, sans-serif';
        ctx.fillText(col.sub, col.x, botY + 186);
      });

      t += 1;
      if (!reduced()) activeRafs.push(requestAnimationFrame(draw));
    }
    draw();
  }

  /* =========================================================================
   * STAGE 4 VISUAL STORY: Autoregressive Next-Token Prediction Feedback Loop
   * ========================================================================= */
  function renderStage4() {
    const outTokens = currentPipeline.output_tokenization.tokens || [];
    const streamEl = document.getElementById('stage-4-token-stream');
    const progBar = document.getElementById('stage-4-gen-progress');
    const progLabel = document.getElementById('stage-4-gen-label');

    streamEl.innerHTML = '';

    // 1. Visual Feedback Loop Story Canvas
    const canvas = document.getElementById('stage-4-story-canvas');
    if (canvas) {
      const { ctx, width, height } = setupHiDPICanvas(canvas, 330);
      const demoSeq = outTokens.slice(0, 14).map((tok) => tok.text);
      const wordList = demoSeq.length ? demoSeq : ['AI ', 'answers ', 'one ', 'word ', 'at ', 'a ', 'time.'];
      let t = 0;

      function drawLoop() {
        ctx.clearRect(0, 0, width, height);
        const pad = 16;
        const stepFrames = 75;
        const stepIdx = reduced() ? 3 : Math.floor(t / stepFrames) % Math.max(2, wordList.length - 1);
        const phase = reduced() ? 0.85 : (t % stepFrames) / stepFrames;

        const soFarText = wordList.slice(0, stepIdx + 1).join('');
        const winnerWord = (wordList[stepIdx + 1] || 'next').trim() || 'next';
        const alt1 = 'here';
        const alt2 = 'system';
        const alt3 = 'simple';

        const boxW = (width - pad * 2 - 48) / 2;
        const topY = 26;
        const boxH = 190;

        // Left Box: Answer Built So Far
        drawRoundedBox(ctx, pad, topY, boxW, boxH, 14, 'rgba(15, 23, 42, 0.9)', 'rgba(56, 189, 248, 0.5)', 1.5);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('1. WORDS GENERATED SO FAR', pad + 14, topY + 24);

        drawRoundedBox(ctx, pad + 14, topY + 42, boxW - 28, 100, 10, 'rgba(30, 41, 59, 0.7)', 'rgba(148, 163, 184, 0.25)', 1);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '13px Inter, sans-serif';
        drawWrappedText(ctx, soFarText + (phase > 0.75 ? ` [${winnerWord}]` : ' ...'), pad + 24, topY + 68, boxW - 48, 20, 4);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px Inter, sans-serif';
        ctx.fillText(`Step ${stepIdx + 1}: Feeding current words back into AI`, pad + 14, topY + 168);

        // Arrow Left -> Right
        const midArrowX1 = pad + boxW + 4;
        const midArrowX2 = pad + boxW + 44;
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(midArrowX1, topY + 92);
        ctx.lineTo(midArrowX2, topY + 92);
        ctx.stroke();

        // Right Box: AI Guessing Next Token (Probability Race)
        const rx = pad + boxW + 48;
        drawRoundedBox(ctx, rx, topY, boxW, boxH, 14, 'rgba(15, 23, 42, 0.9)', 'rgba(192, 132, 252, 0.55)', 1.6);
        ctx.fillStyle = '#c084fc';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.fillText('2. AI RANKS CANDIDATE NEXT TOKENS', rx + 14, topY + 24);

        const candidates = [
          { word: winnerWord, pct: 68, win: true },
          { word: alt1, pct: 17, win: false },
          { word: alt2, pct: 10, win: false },
          { word: alt3, pct: 5, win: false },
        ];
        const barGrow = reduced() ? 1 : Math.min(1, phase * 1.9);

        candidates.forEach((cand, idx) => {
          const cy = topY + 42 + idx * 34;
          const isLocked = cand.win && phase > 0.55;
          drawRoundedBox(
            ctx,
            rx + 14,
            cy,
            boxW - 28,
            26,
            7,
            isLocked ? 'rgba(16, 185, 129, 0.2)' : 'rgba(30, 41, 59, 0.5)',
            isLocked ? '#34d399' : 'rgba(148, 163, 184, 0.2)',
            isLocked ? 1.6 : 1
          );
          const fillW = ((boxW - 120) * (cand.pct / 100)) * barGrow;
          drawRoundedBox(ctx, rx + 98, cy + 7, Math.max(4, fillW), 12, 4, cand.win ? '#22d3ee' : '#64748b', null);

          ctx.fillStyle = isLocked ? '#a7f3d0' : '#f1f5f9';
          ctx.font = '11px JetBrains Mono, monospace';
          ctx.textAlign = 'left';
          ctx.fillText(cand.word.slice(0, 9), rx + 22, cy + 17);

          ctx.textAlign = 'right';
          ctx.fillStyle = isLocked ? '#34d399' : '#94a3b8';
          ctx.fillText(`${Math.round(cand.pct * barGrow)}%`, rx + boxW - 22, cy + 17);
          ctx.textAlign = 'left';
        });

        // Curved Feedback Loop Arrow (Bottom)
        const loopStartX = rx + boxW / 2;
        const loopEndX = pad + boxW / 2;
        const loopY = topY + boxH + 10;
        const curveY = height - 44;

        ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(loopStartX, loopY);
        ctx.quadraticCurveTo(width / 2, curveY + 14, loopEndX, loopY);
        ctx.stroke();

        // Arrowhead pointing back into Left Box
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.moveTo(loopEndX, loopY);
        ctx.lineTo(loopEndX - 6, loopY + 10);
        ctx.lineTo(loopEndX + 6, loopY + 10);
        ctx.closePath();
        ctx.fill();

        // Flying winning token along feedback loop!
        if (!reduced() && phase > 0.55) {
          const u = (phase - 0.55) / 0.45;
          const fx = (1 - u) * (1 - u) * loopStartX + 2 * (1 - u) * u * (width / 2) + u * u * loopEndX;
          const fy = (1 - u) * (1 - u) * loopY + 2 * (1 - u) * u * (curveY + 14) + u * u * loopY;
          drawRoundedBox(ctx, fx - 38, fy - 12, 76, 24, 8, '#064e3b', '#34d399', 1.5);
          ctx.fillStyle = '#a7f3d0';
          ctx.font = 'bold 11px JetBrains Mono, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`+${winnerWord.slice(0, 7)}`, fx, fy + 4);
        }

        drawRoundedBox(ctx, width / 2 - 190, height - 34, 380, 26, 8, 'rgba(16, 185, 129, 0.12)', 'rgba(16, 185, 129, 0.3)', 1);
        ctx.fillStyle = '#a7f3d0';
        ctx.font = '11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('3. Picked token is added to the sentence, and the loop repeats!', width / 2, height - 17);

        t += 1;
        if (!reduced()) activeRafs.push(requestAnimationFrame(drawLoop));
      }
      drawLoop();
    }

    // 2. Streaming Token Chips underneath
    const preview = outTokens.slice(0, 50);
    if (!preview.length) return;
    if (reduced()) {
      preview.forEach((tok) => {
        const chip = document.createElement('span');
        chip.className = `token-chip token-color-${tok.color_index}`;
        chip.textContent = tok.display;
        streamEl.appendChild(chip);
      });
      progBar.style.width = '100%';
      progLabel.textContent = `${outTokens.length} output tokens generated`;
      return;
    }

    progBar.style.width = '0%';
    preview.forEach((tok, idx) => {
      const t = setTimeout(() => {
        const chip = document.createElement('span');
        chip.className = `token-chip token-color-${tok.color_index}`;
        chip.textContent = tok.display;
        streamEl.appendChild(chip);
        const pct = Math.round(((idx + 1) / preview.length) * 100);
        progBar.style.width = `${pct}%`;
        progLabel.textContent = `Streaming ${idx + 1} / ${outTokens.length} tokens...`;
        if (idx === preview.length - 1 && outTokens.length > preview.length) {
          const more = document.createElement('span');
          more.className = 'text-xs font-mono text-slate-400 px-2 py-1';
          more.textContent = `+${outTokens.length - preview.length} more tokens`;
          streamEl.appendChild(more);
          progLabel.textContent = `${outTokens.length} output tokens generated`;
        }
      }, idx * 45);
      tokenStreamTimers.push(t);
    });
  }

  /* =========================================================================
   * STAGE 5 VISUAL STORY: Reverse Token Decoder -> Human Chat Response
   * ========================================================================= */
  function renderStage5() {
    const ai = currentPipeline.ai_generation;
    const responseBox = document.getElementById('stage-5-response');
    const promptEcho = document.getElementById('stage-5-user-prompt');
    const metaBadge = document.getElementById('stage-5-meta');

    promptEcho.textContent = currentPipeline.prompt;
    metaBadge.textContent = `${ai.model} • ${ai.latency_ms} ms`;

    // Reverse Decoder Story Canvas
    const canvas = document.getElementById('stage-5-story-canvas');
    if (canvas) {
      const { ctx, width, height } = setupHiDPICanvas(canvas, 190);
      const outSample = (currentPipeline.output_tokenization.tokens || []).slice(0, 5);
      let t = 0;

      function drawDecoder() {
        ctx.clearRect(0, 0, width, height);
        const pad = 16;
        const gap = Math.max(18, width * 0.04);
        const boxW = (width - pad * 2 - gap * 2) / 3;
        const y = 22;
        const h = 142;

        const x1 = pad;
        const x2 = pad + boxW + gap;
        const x3 = pad + (boxW + gap) * 2;
        const pulse = reduced() ? 0.5 : (t % 70) / 70;

        // 1. Raw Output Numbers
        drawRoundedBox(ctx, x1, y, boxW, h, 12, 'rgba(15, 23, 42, 0.9)', 'rgba(168, 85, 247, 0.5)', 1.4);
        ctx.fillStyle = '#c084fc';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('1. MODEL OUTPUT IDS', x1 + 12, y + 22);
        const idsText = outSample.map((tok) => `#${tok.id}`).join('  ') || '#4091  #318  #257';
        ctx.fillStyle = '#e9d5ff';
        ctx.font = '12px JetBrains Mono, monospace';
        drawWrappedText(ctx, idsText, x1 + 14, y + 54, boxW - 28, 22, 3);

        // Arrow 1 -> 2
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x1 + boxW + 2, y + h / 2);
        ctx.lineTo(x2 - 4, y + h / 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x1 + boxW + 2 + (gap - 6) * pulse, y + h / 2, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#22d3ee';
        ctx.fill();

        // 2. Text Decoder
        drawRoundedBox(ctx, x2, y, boxW, h, 12, 'rgba(15, 23, 42, 0.9)', 'rgba(34, 211, 238, 0.55)', 1.5);
        ctx.fillStyle = '#22d3ee';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.fillText('2. TEXT DECODER', x2 + 12, y + 22);
        outSample.slice(0, 3).forEach((tok, idx) => {
          const ry = y + 40 + idx * 30;
          drawRoundedBox(ctx, x2 + 12, ry, boxW - 24, 22, 6, 'rgba(34, 211, 238, 0.14)', 'rgba(34, 211, 238, 0.35)', 1);
          ctx.fillStyle = '#cffafe';
          ctx.font = '11px JetBrains Mono, monospace';
          ctx.fillText(`#${tok.id}  →  "${tok.display}"`, x2 + 20, ry + 15);
        });

        // Arrow 2 -> 3
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x2 + boxW + 2, y + h / 2);
        ctx.lineTo(x3 - 4, y + h / 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x2 + boxW + 2 + (gap - 6) * pulse, y + h / 2, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#34d399';
        ctx.fill();

        // 3. Stitched Readable Words
        drawRoundedBox(ctx, x3, y, boxW, h, 12, 'rgba(15, 23, 42, 0.9)', 'rgba(52, 211, 153, 0.55)', 1.5);
        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.fillText('3. READABLE HUMAN TEXT', x3 + 12, y + 22);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '13px Inter, sans-serif';
        drawWrappedText(ctx, (ai.response || '').slice(0, 85) + '...', x3 + 14, y + 54, boxW - 28, 20, 3);

        t += 1;
        if (!reduced()) activeRafs.push(requestAnimationFrame(drawDecoder));
      }
      drawDecoder();
    }

    const fullText = ai.response || '';
    if (reduced()) {
      responseBox.textContent = fullText;
      return;
    }

    responseBox.textContent = '';
    let i = 0;
    const step = Math.max(2, Math.ceil(fullText.length / 110));
    typingTimer = setInterval(() => {
      i += step;
      responseBox.textContent = fullText.slice(0, i);
      if (i >= fullText.length) {
        clearInterval(typingTimer);
        typingTimer = null;
      }
    }, 18);
  }

  function renderStageVisual(stageNum) {
    clearTimers();
    document.querySelectorAll('.lab-inline-stage-header').forEach((h) => h.classList.add('hidden'));
    if (stepHeader) stepHeader.classList.remove('hidden');
    if (stageProgressTrack) stageProgressTrack.classList.remove('hidden');
    if (detailWrapper) detailWrapper.classList.remove('hidden');
    if (stepNav) stepNav.classList.remove('hidden');

    document.querySelectorAll('.lab-stage-panel').forEach((panel) => {
      panel.classList.toggle('hidden', Number(panel.dataset.stage) !== stageNum);
    });
    if (stageNum === 1) renderStage1();
    if (stageNum === 2) renderStage2();
    if (stageNum === 3) renderStage3();
    if (stageNum === 4) renderStage4();
    if (stageNum === 5) renderStage5();
  }

  function renderScrollAllMode() {
    if (!currentPipeline) return;
    clearTimers();
    if (stageCounterLabel) stageCounterLabel.textContent = 'All 5 Stages (Scroll Down)';
    if (stepHeader) stepHeader.classList.add('hidden');
    if (stageProgressTrack) stageProgressTrack.classList.add('hidden');
    if (detailWrapper) detailWrapper.classList.add('hidden');
    if (stepNav) stepNav.classList.add('hidden');

    document.querySelectorAll('.lab-stage-panel').forEach((panel) => {
      panel.classList.remove('hidden');
    });
    document.querySelectorAll('.lab-inline-stage-header').forEach((h) => {
      h.classList.remove('hidden');
    });
    document.querySelectorAll('.lab-stage-pill').forEach((pill) => {
      pill.classList.add('active');
      pill.classList.remove('completed');
    });
    document.querySelectorAll('.lab-conduit').forEach((line) => {
      line.classList.add('flow-conduit-active');
      line.style.opacity = '1';
    });
    document.querySelectorAll('.lab-orb').forEach((orb) => {
      orb.style.display = !reduced() ? 'inline' : 'none';
    });

    renderStage1();
    renderStage2();
    renderStage3();
    renderStage4();
    renderStage5();
  }

  function goToStage(stageNum) {
    if (!currentPipeline) return;
    currentStage = Math.max(1, Math.min(5, stageNum));
    const stages = currentPipeline.educational_simulation.stages;
    const meta = stages.find((s) => s.number === currentStage) || stages[0];
    const nextMeta = stages.find((s) => s.number === currentStage + 1);

    if (stageCounterLabel) stageCounterLabel.textContent = `Stage ${currentStage} of 5`;
    if (stageProgressBar) stageProgressBar.style.width = `${(currentStage / 5) * 100}%`;
    if (stageTitleEl) stageTitleEl.textContent = meta.title;
    if (stageShortEl) stageShortEl.textContent = meta.short_explanation;
    if (stageDetailEl) stageDetailEl.textContent = meta.detailed_explanation;

    document.querySelectorAll('.lab-stage-pill').forEach((pill) => {
      const n = Number(pill.dataset.stage);
      pill.classList.toggle('active', n === currentStage);
      pill.classList.toggle('completed', n < currentStage);
    });

    document.querySelectorAll('.lab-conduit').forEach((line) => {
      const c = Number(line.dataset.conduit);
      line.classList.toggle('flow-conduit-active', c <= currentStage);
      line.style.opacity = c <= currentStage ? '1' : '0.22';
    });
    document.querySelectorAll('.lab-orb').forEach((orb) => {
      const o = Number(orb.dataset.orb);
      orb.style.display = !reduced() && o <= currentStage ? 'inline' : 'none';
    });

    if (prevBtn) prevBtn.disabled = currentStage === 1;
    if (nextBtn) {
      nextBtn.disabled = false;
      nextBtn.textContent = nextMeta ? `Next: ${nextMeta.title} →` : '↺ Back to Stage 1';
    }
    renderStageVisual(currentStage);
  }

  async function runExploration() {
    const prompt = promptInput.value.trim();
    if (!prompt) {
      window.MindFlow.showToast('Please enter a prompt first.', 'error');
      promptInput.focus();
      return;
    }

    clearTimers();
    errorBanner.classList.add('hidden');
    emptyState.classList.add('hidden');
    stageWorkspace.classList.add('hidden');
    loadingState.classList.remove('hidden');
    submitBtn.disabled = true;

    try {
      const data = await window.MindFlow.apiFetch('/api/ai-lab/explore/', {
        method: 'POST',
        body: JSON.stringify({
          prompt,
          model: modelSelect ? modelSelect.value : 'gpt-4o',
        }),
      });

      currentPipeline = data;
      if (data.ai_generation.fallback_reason) {
        window.MindFlow.showToast(data.ai_generation.fallback_reason, 'info');
      }

      loadingState.classList.add('hidden');
      errorBanner.classList.add('hidden');
      stageWorkspace.classList.remove('hidden');
      if (viewMode === 'scroll') {
        renderScrollAllMode();
      } else {
        goToStage(1);
      }
      refreshHistory();
    } catch (err) {
      loadingState.classList.add('hidden');
      stageWorkspace.classList.add('hidden');
      if (errorText) errorText.textContent = err.message || 'Unable to process AI workflow.';
      errorBanner.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
    }
  }

  async function refreshHistory() {
    if (!historyList) return;
    try {
      const data = await window.MindFlow.apiFetch('/api/ai-lab/history/', { method: 'GET' });
      const items = data.results || [];
      if (!items.length) return;
      historyList.innerHTML = '';
      items.slice(0, 6).forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'w-full text-left p-3 rounded-xl bg-slate-900/60 border border-slate-800 hover:border-cyan-400/50 transition cursor-pointer';
        btn.innerHTML = `
          <div class="text-xs font-medium text-slate-200 truncate">${escapeHtml(item.prompt)}</div>
          <div class="text-[11px] text-slate-400 mt-1 flex items-center justify-between font-mono">
            <span>${item.input_tokens_count} in / ${item.output_tokens_count} out</span>
            <span>${item.latency_ms} ms</span>
          </div>
        `;
        btn.addEventListener('click', () => {
          promptInput.value = item.prompt;
          updateLiveTypingPreview();
          runExploration();
        });
        historyList.appendChild(btn);
      });
    } catch {
      // ignore non-critical refresh error
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    runExploration();
  });

  const copyBtn = document.getElementById('stage-5-copy-btn');
  const regenBtn = document.getElementById('stage-5-regen-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      if (!currentPipeline) return;
      window.MindFlow.copyText(currentPipeline.ai_generation.response, 'AI response copied!');
    });
  }
  if (regenBtn) {
    regenBtn.addEventListener('click', () => {
      runExploration();
    });
  }

  // Re-render active stage canvas on window resize for crisp responsive proportions
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (!currentPipeline) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (viewMode === 'scroll') renderScrollAllMode();
      else renderStageVisual(currentStage);
    }, 180);
  });

  const params = new URLSearchParams(window.location.search);
  if (params.get('prompt')) {
    runExploration();
  }
});
