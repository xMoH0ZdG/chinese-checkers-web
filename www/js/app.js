/* Chinese Checkers - UI. Depends on CCEngine (engine.js) and CCAI (ai.js). */
(function () {
  'use strict';
  const E = window.CCEngine, AI = window.CCAI;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const SQ3_2 = Math.sqrt(3) / 2;
  const pos = (c) => { const k = E.CELLS[c]; return { x: k.x + k.z / 2, y: k.z * SQ3_2 }; };
  const COLORS = E.COLORS;
  const LEVELS = ['easy', 'medium', 'hard'];
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  // ---------------- settings ----------------
  const defaults = () => ({
    n: 2, rotate: false,
    seats: [{ type: 'human', level: 'medium' }, { type: 'cpu', level: 'medium' }, { type: 'cpu', level: 'medium' },
            { type: 'cpu', level: 'medium' }, { type: 'cpu', level: 'medium' }, { type: 'cpu', level: 'medium' }],
  });
  let cfg = load('cc.settings') || defaults();
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  if (!cfg || !cfg.seats || cfg.seats.length < 6 || ![2, 3, 4, 6].includes(cfg.n)) cfg = defaults();

  // ---------------- sound ----------------
  let audio = null, soundOn = load('cc.sound') !== false;
  function tone(freq, dur, type, vol, when) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime + (when || 0), o = audio.createOscillator(), g = audio.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + dur + 0.02);
      o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (e) { /* already gone */ } };
    } catch (e) { /* no audio */ }
  }
  function tipPitch(tip) { return [1.0, 1.14, 0.9, 1.08, 0.84, 1.2][tip] || 1; }
  function slide(f0, f1, dur, type, vol, when) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime + (when || 0), o = audio.createOscillator(), g = audio.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(40, f0), t);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
      g.gain.setValueAtTime(vol || 0.04, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + dur + 0.02);
      o.onended = () => { try { o.disconnect(); g.disconnect(); } catch (e) { /* already gone */ } };
    } catch (e) { /* no audio */ }
  }
  const sfx = {
    select: () => tone(520, 0.07, 'triangle', 0.06),
    hop: (i, tip) => {
      tone(420 + i * 70, 0.09, 'triangle', 0.07);
      const p = tipPitch(tip == null ? 0 : tip);
      tone(700 * p, 0.055, 'sine', 0.03);
    },
    land: () => tone(300, 0.12, 'sine', 0.08),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.1, i * 0.14)),
    oi: (tip) => { const p = tipPitch(tip); tone(340 * p, 0.07, 'triangle', 0.035); slide(280 * p, 180 * p, 0.1, 'sine', 0.03, 0.05); },
    yay: (tip) => { const p = tipPitch(tip); tone(740 * p, 0.07, 'sine', 0.035); tone(980 * p, 0.1, 'triangle', 0.03, 0.06); },
    yawn: (tip) => { const p = tipPitch(tip); slide(260 * p, 120 * p, 0.32, 'sine', 0.028); },
  };
  function syncSoundBtn() { $('soundBtn').textContent = soundOn ? '\u{1F50A}' : '\u{1F507}'; }

  // ---------------- menu ----------------
  function seatInfo(i) { const tip = E.SEATS_BY_COUNT[cfg.n][i]; return { tip, color: COLORS[tip] }; }
  function renderMenu() {
    document.querySelectorAll('#countSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.n === cfg.n));
    const box = $('seats'); box.innerHTML = '';
    for (let i = 0; i < cfg.n; i++) {
      const { color } = seatInfo(i), st = cfg.seats[i];
      const row = document.createElement('div');
      row.className = 'seat' + (st.type === 'cpu' ? ' cpu' : '');
      row.innerHTML = `<span class="sw" style="background:${color.hex}"></span>
        <span class="nm">${color.name}<small>${i === 0 ? 'Moves first' : 'Seat ' + (i + 1)}</small></span><span class="spacer"></span>
        <span class="seg type"><button data-t="human" class="${st.type === 'human' ? 'on' : ''}">Human</button><button data-t="cpu" class="${st.type === 'cpu' ? 'on' : ''}">Computer</button></span>
        <span class="seg lv">${LEVELS.map((l) => `<button data-l="${l}" class="${st.level === l ? 'on' : ''}">${cap(l)}</button>`).join('')}</span>`;
      row.querySelectorAll('.type button').forEach((b) => (b.onclick = () => { st.type = b.dataset.t; renderMenu(); }));
      row.querySelectorAll('.lv button').forEach((b) => (b.onclick = () => { st.level = b.dataset.l; renderMenu(); }));
      box.appendChild(row);
    }
    const humans = cfg.seats.slice(0, cfg.n).filter((s) => s.type === 'human').length;
    $('rotateRow').hidden = humans < 2;
    $('rotateChk').checked = !!cfg.rotate;
    $('startBtn').textContent = humans === 0 ? 'Watch computers play' : 'Start game';
    const sv = load('cc.save');
    $('resumeBtn').hidden = !(sv && sv.moves && sv.moves.length);
  }
  document.querySelectorAll('#countSeg button').forEach((b) => (b.onclick = () => { cfg.n = +b.dataset.n; renderMenu(); }));
  $('rotateChk').onchange = (e) => { cfg.rotate = e.target.checked; };
  document.querySelectorAll('[data-preset]').forEach((b) => (b.onclick = () => {
    const p = b.dataset.preset, lv = cfg.seats[1].level;
    cfg.n = 2;
    cfg.seats.forEach((s, i) => { s.type = i === 0 && p !== 'watch' ? 'human' : (i === 1 && p === 'pass' ? 'human' : 'cpu'); });
    cfg.rotate = false; cfg.seats[1].level = lv;
    renderMenu();
  }));
  $('startBtn').onclick = () => { store('cc.settings', cfg); startGame(cfg, []); };
  $('resumeBtn').onclick = () => { const sv = load('cc.save'); if (sv) startGame(sv.cfg, sv.moves, sv.stories); };

  // ---------------- game ----------------
  let G = null;          // game session
  let busy = false;      // animating a move
  let sel = null, targets = [], hintMv = null;
  let aiTimer = 0, gen = 0;
  let viewAngle = 0, viewTip = -1;
  let lastMove = null;
  const svg = $('board');
  const L = {}; // svg layers

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function shade(hex, f) { // f<0 darken, f>0 lighten
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = f < 0 ? 0 : 255, a = Math.abs(f);
    r = Math.round((t - r) * a + r); g = Math.round((t - g) * a + g); b = Math.round((t - b) * a + b);
    return `rgb(${r},${g},${b})`;
  }
  function buildBoard() {
    svg.innerHTML = '';
    const defs = el('defs', {}, svg);
    COLORS.forEach((c, t) => {
      const g = el('radialGradient', { id: 'g' + t, cx: '.35', cy: '.3', r: '.8' }, defs);
      el('stop', { offset: '0', 'stop-color': shade(c.hex, 0.55) }, g);
      el('stop', { offset: '.45', 'stop-color': c.hex }, g);
      el('stop', { offset: '1', 'stop-color': shade(c.hex, -0.5) }, g);
    });
    const bg = el('linearGradient', { id: 'wood', x1: '0', y1: '0', x2: '1', y2: '1' }, defs);
    el('stop', { offset: '0', 'stop-color': '#3d3377' }, bg); el('stop', { offset: '1', 'stop-color': '#2a2257' }, bg);
    const holeCup = el('radialGradient', { id: 'holeCup', cx: '.5', cy: '.32', r: '.78', fx: '.5', fy: '.28' }, defs);
    el('stop', { offset: '0', 'stop-color': '#16102c' }, holeCup);
    el('stop', { offset: '.45', 'stop-color': '#221a44' }, holeCup);
    el('stop', { offset: '1', 'stop-color': '#3d3470' }, holeCup);

    L.rot = el('g', { id: 'rot' }, svg);
    // star body: two big triangles with rounded joins
    const tri = (tips) => tips.map((t) => { const p = pos(E.TIP_CELL[t]); return p.x + ',' + p.y; }).join(' ');
    const body = el('g', { class: 'board-body', fill: 'url(#wood)', stroke: 'url(#wood)', 'stroke-width': '1.7', 'stroke-linejoin': 'round' }, L.rot);
    el('polygon', { points: tri([1, 3, 5]) }, body); el('polygon', { points: tri([0, 2, 4]) }, body);
    const clip = el('clipPath', { id: 'starClip', clipPathUnits: 'userSpaceOnUse' }, defs);
    el('path', { d: starClipD() }, clip);
    L.zones = el('g', { class: 'zones', 'clip-path': 'url(#starClip)' }, L.rot); L.holes = el('g', {}, L.rot); L.zoneLine = el('g', {}, L.rot);
    L.ripples = el('g', { class: 'ripples' }, L.rot); L.trail = el('g', {}, L.rot); L.marbles = el('g', {}, L.rot);
    L.fx = el('g', {}, L.rot); L.marks = el('g', {}, L.rot); L.anim = el('g', {}, L.rot); L.hits = el('g', {}, L.rot);
    L.zoneFills = L.zoneLines = L.zoneMarks = L.zoneBreathes = L.zonesPainted = null;
    L.fxPool = L.trailLine = L.trailStart = L.fxSel = L.fxHints = L.fxTgts = L.fxRings = null;
    for (const k of E.CELLS) {
      const p = pos(k.id);
      const hg = el('g', { class: 'hole-g', id: 'h' + k.id, transform: `translate(${p.x},${p.y})` }, L.holes);
      el('circle', { r: 0.36, class: 'hole' }, hg);
      el('circle', { r: 0.36, class: 'hole-tint' }, hg);
      el('path', { class: 'hole-rim', d: 'M -0.23,0.18 A 0.32,0.24 0 0 0 0.23,0.18' }, hg);
      const h = el('circle', { cx: p.x, cy: p.y, r: 0.5, class: 'hit', 'data-c': k.id }, L.hits);
      h.addEventListener('click', () => onCell(k.id));
    }
  }
  function tipPoints(t, pad) {
    const raw = E.TIP_CORNERS[t].map(pos);
    const cx = (raw[0].x + raw[1].x + raw[2].x) / 3, cy = (raw[0].y + raw[1].y + raw[2].y) / 3;
    return raw.map((p) => {
      const d = Math.hypot(p.x - cx, p.y - cy) || 1, k = (d + pad) / d;
      return (cx + (p.x - cx) * k) + ',' + (cy + (p.y - cy) * k);
    }).join(' ');
  }
  /* Each star point is the board outline of that point: large-triangle vertex,
     rounded tip (stroke/2), sides offset to the stroked edge, base on the inner hexagon.
     A wide fan is clipped once by #starClip so the fill matches the painted board exactly. */
  const BOARD_STROKE = 1.7, BOARD_R = BOARD_STROKE / 2;
  const tipPos = (t) => pos(E.TIP_CELL[t]);
  const largeTri = (t) => (t % 2 === 0 ? [0, 2, 4] : [1, 3, 5]);
  function vunit(x, y) { const n = Math.hypot(x, y) || 1; return { x: x / n, y: y / n }; }
  function outNorm(A, B, C) {
    const u = vunit(B.x - A.x, B.y - A.y);
    let n = { x: -u.y, y: u.x };
    const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
    if ((mx + n.x - C.x) ** 2 + (my + n.y - C.y) ** 2 < (mx - C.x) ** 2 + (my - C.y) ** 2) n = { x: -n.x, y: -n.y };
    return n;
  }
  function hexVerts(t) {
    const A = tipPos(t);
    return largeTri(t).filter((i) => i !== t).map((i) => {
      const B = tipPos(i);
      return { x: A.x + (B.x - A.x) / 3, y: A.y + (B.y - A.y) / 3, toward: i };
    });
  }
  function tipFanPoints(t) {
    const A = tipPos(t), dir = vunit(A.x, A.y);
    const apex = { x: A.x + dir.x * (BOARD_R + 0.5), y: A.y + dir.y * (BOARD_R + 0.5) };
    const hs = hexVerts(t);
    const ex = hs[1].x - hs[0].x, ey = hs[1].y - hs[0].y, el = Math.hypot(ex, ey) || 1;
    const ux = ex / el, uy = ey / el, pad = 2.5;
    const b0 = { x: hs[0].x - ux * pad, y: hs[0].y - uy * pad };
    const b1 = { x: hs[1].x + ux * pad, y: hs[1].y + uy * pad };
    return `${apex.x},${apex.y} ${b0.x},${b0.y} ${b1.x},${b1.y}`;
  }
  function lineHit(p1, d1, p2, d2) {
    const det = d1.x * d2.y - d1.y * d2.x;
    const t = ((p2.x - p1.x) * d2.y - (p2.y - p1.y) * d2.x) / det;
    return { x: p1.x + t * d1.x, y: p1.y + t * d1.y };
  }
  function offsetEdge(t, toward) {
    const A = tipPos(t), B = tipPos(toward);
    const C = tipPos(largeTri(t).find((i) => i !== t && i !== toward));
    const n = outNorm(A, B, C);
    return { p: { x: A.x + n.x * BOARD_R, y: A.y + n.y * BOARD_R }, d: { x: B.x - A.x, y: B.y - A.y }, n, A };
  }
  function starArmpits() {
    const arm = [];
    for (let t = 0; t < 6; t++) {
      const t2 = (t + 1) % 6;
      const h1 = hexVerts(t), h2 = hexVerts(t2);
      let toward1, toward2;
      for (const a of h1) for (const b of h2) {
        if (Math.hypot(a.x - b.x, a.y - b.y) < 1e-6) { toward1 = a.toward; toward2 = b.toward; }
      }
      const o1 = offsetEdge(t, toward1), o2 = offsetEdge(t2, toward2);
      arm.push({ p: lineHit(o1.p, o1.d, o2.p, o2.d), n1: o1.n, n2: o2.n });
    }
    return arm;
  }
  function starClipD() {
    const arm = starArmpits();
    let d = '';
    for (let t = 0; t < 6; t++) {
      const A = tipPos(t);
      const prev = arm[(t + 5) % 6], next = arm[t];
      const pL = { x: A.x + prev.n2.x * BOARD_R, y: A.y + prev.n2.y * BOARD_R };
      const pR = { x: A.x + next.n1.x * BOARD_R, y: A.y + next.n1.y * BOARD_R };
      d += (t === 0 ? `M ${prev.p.x},${prev.p.y}` : ` L ${prev.p.x},${prev.p.y}`);
      d += ` L ${pL.x},${pL.y} A ${BOARD_R},${BOARD_R} 0 0 1 ${pR.x},${pR.y}`;
    }
    return d + ' Z';
  }
  // Player hues at a fixed ~0.26–0.30, light/chromatic so they read on the purple board.
  const ZONE_TINT = [
    { fill: '#fb7373', op: 0.28 },
    { fill: '#ffe566', op: 0.30 },
    { fill: '#4ade80', op: 0.26 },
    { fill: '#7dd3fc', op: 0.30 },
    { fill: '#f9b4ff', op: 0.30 },
    { fill: '#fdba74', op: 0.26 },
  ];
  const ZONE_UNUSED = { fill: '#ffffff', op: 0.06 };
  function setAttr(node, k, v) { const s = String(v); if (node.getAttribute(k) !== s) node.setAttribute(k, s); }
  function setCss(node, k, v) { if (node.style[k] !== v) node.style[k] = v; }
  function addTargetMark(t, col, existing) {
    const ap = pos(E.TIP_CELL[t]), len = Math.hypot(ap.x, ap.y) || 1;
    const xf = `translate(${ap.x + (ap.x / len) * 0.88},${ap.y + (ap.y / len) * 0.88})`;
    let g = existing;
    if (!g) {
      g = el('g', { class: 'tmark', transform: xf }, L.marks);
      const inner = el('g', { class: 'tmark-up' }, g);
      inner.style.transform = `rotate(${-viewAngle}deg)`;
      el('circle', { class: 'tmark-bg', r: 0.16, fill: '#15122acc', 'stroke-width': 0.045 }, inner);
      el('circle', { class: 'tmark-dot', r: 0.06 }, inner);
      el('path', { class: 'tmark-flag', d: 'M0,-0.16 L0,-0.42 L0.28,-0.29 Z', 'stroke-width': 0.03, 'stroke-linejoin': 'round' }, inner);
    } else setAttr(g, 'transform', xf);
    setCss(g, 'opacity', '0.7');
    const inner = g.querySelector('.tmark-up');
    const up = `rotate(${-viewAngle}deg)`;
    if (inner && inner.style.transform !== up) inner.style.transform = up;
    const bg = g.querySelector('.tmark-bg'), dot = g.querySelector('.tmark-dot'), flag = g.querySelector('.tmark-flag');
    if (bg) setAttr(bg, 'stroke', col);
    if (dot) setAttr(dot, 'fill', col);
    if (flag) { setAttr(flag, 'fill', col); setAttr(flag, 'stroke', '#fff'); }
    return g;
  }
  function zoneColorTip(s, t) {
    let startP = -1, goalP = -1;
    s.seats.forEach((tip, p) => { if (tip === t) startP = p; if ((tip + 3) % 6 === t) goalP = p; });
    if (startP < 0 && goalP < 0) return -1;
    return s.seats[startP >= 0 ? startP : goalP];
  }
  function paintZones() {
    if (!L.zones) return;
    const s = G.state;
    if (!L.zoneFills) {
      L.zoneFills = []; L.zoneLines = []; L.zoneMarks = []; L.zoneBreathes = [];
      for (let t = 0; t < 6; t++) {
        L.zoneFills[t] = el('polygon', { points: tipFanPoints(t), class: 'zone-fill' }, L.zones);
        const wrap = el('g', { class: 'zone-breathe-wrap' }, L.zones);
        L.zoneBreathes[t] = el('polygon', { points: tipFanPoints(t), class: 'zone-breathe-fill' }, wrap);
        L.zoneLines[t] = el('polygon', { points: tipPoints(t, 0.12), class: 'zone-line' }, L.zoneLine);
        L.zoneMarks[t] = addTargetMark(t, '#000');
      }
    }
    const startOf = Array(6).fill(-1), goalOf = Array(6).fill(-1);
    s.seats.forEach((tip, p) => { startOf[tip] = p; goalOf[(tip + 3) % 6] = p; });
    if (!L.zonesPainted) {
      for (let t = 0; t < 6; t++) {
        const tintTip = zoneColorTip(s, t);
        const zt = tintTip < 0 ? ZONE_UNUSED : ZONE_TINT[tintTip];
        const poly = L.zoneFills[t];
        setAttr(poly, 'class', 'zone-fill');
        setCss(poly, 'fill', zt.fill);
        setCss(poly, 'fillOpacity', String(zt.op));
        setCss(L.zoneBreathes[t], 'fill', zt.fill);
      }
      L.zonesPainted = true;
    }
    const myGoal = (s.seats[s.turn] + 3) % 6;
    for (let t = 0; t < 6; t++) {
      const startP = startOf[t], goalP = goalOf[t];
      const isOff = startP < 0 && goalP < 0;
      const on = !isOff && t === myGoal && !reduceMotion();
      L.zoneBreathes[t].parentNode.classList.toggle('on', on);
      const line = L.zoneLines[t], mark = L.zoneMarks[t];
      if (goalP >= 0) {
        const col = COLORS[s.seats[goalP]].hex;
        setAttr(line, 'points', tipPoints(t, 0.12));
        setAttr(line, 'class', 'zone-target');
        setCss(line, 'stroke', col);
        setCss(line, 'opacity', '');
        setCss(line, 'display', '');
        setCss(mark, 'display', '');
        addTargetMark(t, col, mark);
      } else if (startP >= 0) {
        const col = COLORS[s.seats[startP]].hex;
        setAttr(line, 'points', tipPoints(t, 0.1));
        setAttr(line, 'class', 'zone-start');
        setCss(line, 'stroke', col);
        setCss(line, 'opacity', '');
        setCss(line, 'display', '');
        setCss(mark, 'display', 'none');
      } else {
        setCss(line, 'display', 'none');
        setCss(mark, 'display', 'none');
      }
      E.HOME[t].forEach((c) => {
        const h = $('h' + c);
        if (!h) return;
        const cup = h.querySelector('.hole'), tint = h.querySelector('.hole-tint');
        if (isOff) {
          setAttr(h, 'class', 'hole-g off');
          if (tint) setCss(tint, 'fill', 'none');
          if (cup) cup.removeAttribute('style');
          return;
        }
        const col = COLORS[s.seats[goalP >= 0 ? goalP : startP]].hex;
        setAttr(h, 'class', 'hole-g home ' + (goalP >= 0 ? 'goal' : 'start'));
        if (cup) setCss(cup, 'stroke', col + (goalP >= 0 ? '66' : '44'));
        if (tint) setCss(tint, 'fill', col + (goalP >= 0 ? '3a' : '26'));
      });
    }
  }
  const reduceMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function later(fn, ms) { return setTimeout(fn, ms); }
  const MOOD_CLS = ['happy','pleased','worried','determined','glare','sad','asleep','yawn','oi','celebrate','dance','nudge','in-love','shy','blep','droop','eyeroll','eager','cry','sniffle','sob'];
  const MOUTH = {
    rest: 'M -0.08,0.18 Q -0.03,0.20 0,0.185 Q 0.04,0.21 0.08,0.18',
    smile: 'M -0.13,0.16 Q -0.06,0.23 0,0.18 Q 0.06,0.25 0.13,0.16',
    happy: 'M -0.15,0.14 Q -0.07,0.26 0,0.18 Q 0.07,0.27 0.15,0.14',
    cat: 'M -0.13,0.17 Q -0.06,0.26 0,0.17 Q 0.06,0.26 0.13,0.17',
    worried: 'M -0.11,0.22 Q 0,0.16 0.11,0.22',
    sad: 'M -0.12,0.23 Q 0,0.15 0.12,0.23',
    determined: 'M -0.09,0.20 Q 0,0.20 0.09,0.20',
    grin: 'M -0.10,0.175 Q 0,0.22 0.10,0.175',
    cry: 'M -0.14,0.225 Q -0.08,0.16 -0.02,0.21 Q 0.04,0.15 0.09,0.20 Q 0.12,0.24 0.15,0.22',
  };
  const tempMood = new Map(); // cell -> { mood, until }
  let pointerBoard = null, lookRaf = 0;
  let idleTimer = 0, bored = false, nudgeTimer = 0;
  function busyFace(g) {
    return !g || !g.isConnected || g.classList.contains('hopping') || g.style.opacity === '0';
  }
  function clearMoodClasses(g) { MOOD_CLS.forEach((c) => g.classList.remove(c)); g.classList.remove('eager-brow'); }
  function setMouth(g, kind) {
    const line = g.querySelector('.mouth-line'), open = g.querySelector('.mouth-open');
    if (!line) return;
    if (g.dataset.mouth === kind) return;
    g.dataset.mouth = kind;
    const openish = kind === 'oh' || kind === 'yawn';
    line.style.opacity = openish ? '0' : '1';
    if (open) {
      open.style.opacity = openish ? '1' : '0';
      open.setAttribute('ry', kind === 'yawn' ? '0.09' : '0.05');
      open.setAttribute('rx', kind === 'yawn' ? '0.07' : '0.045');
    }
    if (!openish) line.setAttribute('d', MOUTH[kind] || MOUTH.rest);
  }
  function setFace(g, mood) {
    if (!g) return;
    const want = mood && mood !== 'rest' ? mood : 'rest';
    const mouth = ({ happy:'happy', pleased:(g.dataset.cat === '1' ? 'cat' : 'smile'), celebrate:'happy',
      worried:'worried', sad:'sad', determined:'determined', glare:'determined', asleep:'rest', eager:'grin',
      yawn:'yawn', oi:'oh', dance:'happy', cry:'cry', 'in-love':(g.dataset.cat === '1' ? 'cat' : 'happy') })[mood] || 'rest';
    if (g.dataset.face === want && g.dataset.mouth === mouth) return;
    clearMoodClasses(g);
    if (want !== 'rest') g.classList.add(want);
    g.dataset.face = want;
    setMouth(g, mouth);
  }
  function marbleByCell(c) { return L.marbles && L.marbles.querySelector(`[data-c="${c}"]`); }
  function eachLive(fn) { if (L.marbles) L.marbles.querySelectorAll('.marble').forEach(fn); }
  const GLANCE = { def: 0.08, sel: 0.095, near: 0.085, pointer: 0.06 };
  function setGlance(g, dx, dy, amt) {
    const len = Math.hypot(dx, dy);
    const a = !len ? 0 : (amt == null ? GLANCE.def : amt);
    const key = (!len || !a ? '0' : dx.toFixed(3) + ',' + dy.toFixed(3) + ',' + a) + '@' + viewAngle;
    if (g.dataset.glance === key) return;
    g.dataset.glance = key;
    const looks = g.querySelectorAll('.look');
    const stretches = g.querySelectorAll('.eye-stretch');
    const face = g.querySelector('.face');
    const restS = 'rotate(0) scale(1,1)';
    if (!len || !a) {
      looks.forEach((n) => { if (n.getAttribute('transform') !== 'translate(0,0)') n.setAttribute('transform', 'translate(0,0)'); });
      stretches.forEach((n) => { if (n.getAttribute('transform') !== restS) n.setAttribute('transform', restS); });
      if (face && face.getAttribute('transform') !== 'translate(0,0)') face.setAttribute('transform', 'translate(0,0)');
      const mouth = g.querySelector('.mouth');
      if (mouth && mouth.getAttribute('transform') !== 'translate(0,0)') mouth.setAttribute('transform', 'translate(0,0)');
      return;
    }
    const ang = viewAngle * Math.PI / 180;
    const sx = (dx * Math.cos(ang) - dy * Math.sin(ang)) / len;
    const sy = (dx * Math.sin(ang) + dy * Math.cos(ang)) / len;
    const MAX_DOWN = 0.048;
    const lx = sx * a, ly = sy * a > MAX_DOWN ? MAX_DOWN : sy * a;
    const tLook = `translate(${lx},${ly})`;
    const tFace = `translate(${sx * a * 0.4},${sy * a * 0.4})`;
    const tStretch = `rotate(${Math.atan2(sy, sx) * 180 / Math.PI}) scale(1.3,0.85)`;
    const tMouth = sy > 0.05 ? `translate(0,${(0.05 * sy).toFixed(3)})` : 'translate(0,0)';
    looks.forEach((n) => { if (n.getAttribute('transform') !== tLook) n.setAttribute('transform', tLook); });
    stretches.forEach((n) => { if (n.getAttribute('transform') !== tStretch) n.setAttribute('transform', tStretch); });
    const mouth = g.querySelector('.mouth');
    if (mouth && mouth.getAttribute('transform') !== tMouth) mouth.setAttribute('transform', tMouth);
    if (face && face.getAttribute('transform') !== tFace) face.setAttribute('transform', tFace);
  }
  function glanceAt(g, x, y, amt) {
    const c = +g.dataset.c, a = pos(c);
    setGlance(g, x - a.x, y - a.y, amt);
  }
  function syncLooks() {
    if (!G || !L.marbles || bored) return;
    const selCell = sel;
    eachLive((g) => {
      if (busyFace(g) || g.classList.contains('asleep') || g.dataset.holdGlance === '1' || g.dataset.storyLook === '1') return;
      const c = +g.dataset.c;
      if (selCell != null && c === selCell && targets.length) {
        const dest = targets[Math.floor(Date.now() / 1000) % targets.length];
        const b = pos(dest);
        glanceAt(g, b.x, b.y, GLANCE.sel);
      } else if (selCell != null && c !== selCell && E.DIST[c][selCell] <= 2) {
        const b = pos(selCell);
        glanceAt(g, b.x, b.y, GLANCE.near);
      } else if (pointerBoard) {
        const a = pos(c), d = Math.hypot(pointerBoard.x - a.x, pointerBoard.y - a.y);
        if (d > 0.2 && d <= 3.1) glanceAt(g, pointerBoard.x, pointerBoard.y, GLANCE.pointer);
        else setGlance(g, 0, 0);
      } else setGlance(g, 0, 0);
    });
  }
  function applyMoods() {
    if (!G || !L.marbles) return;
    const s = G.state, now = Date.now();
    const won = s.winner >= 0;
    eachLive((g) => {
      if (busyFace(g) || g.dataset.holdGlance === '1') return;
      const c = +g.dataset.c, p = +g.dataset.p;
      const tmp = tempMood.get(c);
      if (tmp && tmp.until < now) tempMood.delete(c);
      if (won) {
        if (p === s.winner) {
          setFace(g, 'dance');
          const blob = g.querySelector('.blob');
          if (blob && !reduceMotion()) {
            const q = pos(c);
            blob.style.animationDelay = (Math.abs(q.x) * 0.09 + (q.y + 5) * 0.05).toFixed(2) + 's';
          }
        } else if (!g.dataset.crying) {
          setFace(g, 'sad');
          g.classList.add('droop');
        }
        return;
      }
      if (bored) return;
      const live = tempMood.get(c);
      if (live) { setFace(g, live.mood); return; }
      if (p === s.turn && s.winner === -1) {
        const v = c % 4;
        if (v === 0 || v === 2) setFace(g, 'eager');
        else setFace(g, 'rest');
        if (v === 0 || v === 3) g.classList.add('eager-brow');
        else g.classList.remove('eager-brow');
      } else {
        g.classList.remove('eager-brow');
        setFace(g, 'rest');
      }
    });
    syncLooks();
    tickStories('tick');
  }
  function setTempMood(cell, mood, ms) {
    tempMood.set(cell, { mood, until: Date.now() + ms });
    later(() => { const t = tempMood.get(cell); if (t && t.until <= Date.now()) { tempMood.delete(cell); applyMoods(); } }, ms + 30);
  }
  function pokeIdle() {
    if (bored) wakeUp();
    clearTimeout(idleTimer);
    if (!G || $('game').hidden || G.state.winner !== -1) return;
    idleTimer = later(goBored, 20000 + Math.random() * 10000);
  }
  function goBored() {
    if (!G || busy || $('game').hidden || G.state.winner !== -1 || reduceMotion()) return;
    bored = true;
    const list = [];
    eachLive((g) => list.push(g));
    list.forEach((g, i) => {
      later(() => {
        if (!bored || !g.isConnected) return;
        setFace(g, 'yawn');
        sfx.yawn(+g.dataset.tip || 0);
        later(() => {
          if (!bored || !g.isConnected) return;
          setFace(g, 'asleep');
        }, 1400);
      }, i * (70 + Math.random() * 110));
    });
    clearTimeout(nudgeTimer);
    const nudgeLoop = () => {
      if (!bored) return;
      const sleepers = [];
      eachLive((g) => { if (g.classList.contains('asleep')) sleepers.push(g); });
      if (sleepers.length) {
        const g = sleepers[(Math.random() * sleepers.length) | 0];
        const c = +g.dataset.c;
        const nbs = [];
        for (let d = 0; d < 6; d++) { const n = E.NEIGH[c * 6 + d]; if (n >= 0 && G.state.board[n] >= 0) nbs.push(n); }
        g.classList.add('nudge');
        later(() => g.classList.remove('nudge'), 420);
        if (nbs.length) {
          const nb = marbleByCell(nbs[(Math.random() * nbs.length) | 0]);
          if (nb) { nb.classList.add('nudge', 'tremble'); later(() => nb.classList.remove('nudge', 'tremble'), 420); }
        }
      }
      nudgeTimer = later(nudgeLoop, 3500 + Math.random() * 2500);
    };
    nudgeTimer = later(nudgeLoop, 4000);
  }
  function wakeUp() {
    if (!bored) return;
    bored = false;
    clearTimeout(nudgeTimer);
    eachLive((g) => {
      g.classList.remove('asleep', 'yawn', 'nudge');
      if (!reduceMotion()) { g.classList.add('blink'); later(() => g.classList.remove('blink'), 280); }
    });
    applyMoods();
  }
  function eventToBoard(ev) {
    const src = ev.touches ? ev.touches[0] : ev;
    if (!src) return null;
    return clientToBoard(src.clientX, src.clientY);
  }
  function clientToBoard(clientX, clientY) {
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    const p = pt.matrixTransform(ctm.inverse());
    const a = -viewAngle * Math.PI / 180;
    return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) };
  }
  let pendingPtr = null;
  function onPointerMove(ev) {
    if (!G || $('game').hidden || bored) return;
    const src = ev.touches ? ev.touches[0] : ev;
    if (!src) return;
    pendingPtr = { x: src.clientX, y: src.clientY };
    if (!lookRaf) lookRaf = requestAnimationFrame(flushPointerLook);
  }
  function flushPointerLook() {
    lookRaf = 0;
    if (pendingPtr) {
      pointerBoard = clientToBoard(pendingPtr.x, pendingPtr.y);
      pendingPtr = null;
    }
    syncLooks();
  }
  function onPointerLeave() {
    pointerBoard = null;
    syncLooks();
  }
  let pickLookTimer = 0;
  function tickPickLook() {
    clearTimeout(pickLookTimer);
    if (sel == null || !targets.length || bored) return;
    syncLooks();
    pickLookTimer = later(tickPickLook, 480);
  }
  let fidgetTimer = 0;
  const MAX_BLINK = 2, MAX_FIDGET = 2;
  const FIDGET_CLS = ['flinch','tremble','asleep','dance','picked','jiggle','blink','wink','stretch','blep','derp','shake','hiccup','sneeze','sway','clumsy','hyper','droop','cry','sniffle','sob'];
  function fidgetBusy(g) {
    if (busyFace(g) || g.dataset.holdGlance === '1') return true;
    for (let i = 0; i < FIDGET_CLS.length; i++) if (g.classList.contains(FIDGET_CLS[i])) return true;
    return false;
  }
  function startFidgetPulse() {
    clearTimeout(fidgetTimer);
    if (reduceMotion()) return;
    const tick = () => {
      fidgetTimer = later(tick, 450 + Math.random() * 250);
      if (!G || $('game').hidden || bored) return;
      const live = [];
      let blinking = 0, fidgeting = 0;
      eachLive((g) => {
        if (g.classList.contains('blink') || g.classList.contains('wink')) blinking++;
        if (g.classList.contains('jiggle') || g.classList.contains('blep') || g.classList.contains('derp') || g.classList.contains('stretch')) fidgeting++;
        if (!fidgetBusy(g)) live.push(g);
      });
      if (!live.length) return;
      if (blinking < MAX_BLINK && Math.random() < 0.55) {
        playBlink(live[(Math.random() * live.length) | 0]);
      }
      if (fidgeting < MAX_FIDGET && Math.random() < 0.38) {
        const g = live[(Math.random() * live.length) | 0];
        if (!g.classList.contains('blink') && !g.classList.contains('wink')) playFidget(g);
      }
    };
    fidgetTimer = later(tick, 800);
  }
  function playBlink(g) {
    if (!g || busyFace(g) || g.classList.contains('asleep') || bored) return;
    g.classList.add('blink');
    later(() => g.classList.remove('blink'), 280);
    const twin = twinOf(g);
    if (twin && !busyFace(twin) && !twin.classList.contains('asleep')) {
      twin.classList.add('blink');
      later(() => twin.classList.remove('blink'), 280);
    }
  }
  function playFidget(g) {
    if (!g || fidgetBusy(g) || bored) return;
    const r = Math.random();
    if (r < 0.26) {
      g.classList.add('jiggle');
      later(() => g.classList.remove('jiggle'), 620);
    } else if (r < 0.42) {
      g.classList.add('blep');
      later(() => g.classList.remove('blep'), 1400);
    } else if (r < 0.54) {
      g.classList.add('derp');
      g.dataset.holdGlance = '1';
      delete g.dataset.glance;
      const Leye = g.querySelector('.eye.left .look'), Reye = g.querySelector('.eye.right .look');
      if (Leye) Leye.setAttribute('transform', 'translate(0.12,0.04)');
      if (Reye) Reye.setAttribute('transform', 'translate(-0.12,0.04)');
      later(() => { g.classList.remove('derp'); delete g.dataset.holdGlance; setGlance(g, 0, 0); }, 1100);
    } else if (r < 0.66) {
      g.classList.add('wink');
      later(() => g.classList.remove('wink'), 360);
    } else if (r < 0.80) {
      g.classList.add('stretch');
      later(() => g.classList.remove('stretch'), 850);
    } else {
      g.dataset.holdGlance = '1';
      setGlance(g, 0, 0);
      setFace(g, 'eager');
      later(() => { delete g.dataset.holdGlance; applyMoods(); }, 1400);
    }
  }
  function marbleEl(tip, x, y, live) {
    const g = el('g', { class: 'marble', transform: `translate(${x},${y})` });
    const inner = el('g', { class: 'inner' }, g); // counter-rotated so eyes and shine stay upright
    inner.style.transform = `rotate(${-viewAngle}deg)`;
    el('ellipse', { class: 'blob-shadow', cx: 0.05, cy: 0.16, rx: 0.40, ry: 0.33 }, inner);
    const blob = el('g', { class: 'blob' }, inner);
    el('circle', { r: 0.42, class: 'blob-shape', fill: `url(#g${tip})`, stroke: shade(COLORS[tip].hex, -0.55), 'stroke-width': 0.035 }, blob);
    el('ellipse', { cx: -0.14, cy: -0.17, rx: 0.11, ry: 0.07, class: 'hl', transform: 'rotate(-32 -0.14 -0.17)' }, blob);
    const face = el('g', { class: 'face' }, blob);
    el('ellipse', { class: 'blush', cx: -0.23, cy: 0.15, rx: 0.115, ry: 0.075 }, face);
    el('ellipse', { class: 'blush', cx: 0.23, cy: 0.15, rx: 0.115, ry: 0.075 }, face);
    el('path', { class: 'brow left', d: 'M -0.25,-0.08 Q -0.17,-0.12 -0.09,-0.08' }, face);
    el('path', { class: 'brow right', d: 'M 0.09,-0.08 Q 0.17,-0.12 0.25,-0.08' }, face);
    let sL = 1, sR = 1;
    if (Math.random() < 0.34) {
      sL = 0.78 + Math.random() * 0.2;
      sR = 1.02 + Math.random() * 0.24;
      if (Math.random() < 0.5) { const t = sL; sL = sR; sR = t; }
    }
    const addEye = (cx, cy, side, sc) => {
      const eg = el('g', { class: 'eye ' + side, transform: `translate(${cx},${cy}) scale(${sc})` }, face);
      const look = el('g', { class: 'look' }, eg);
      const stretch = el('g', { class: 'eye-stretch', transform: 'rotate(0) scale(1,1)' }, look);
      el('ellipse', { class: 'eye-dot', rx: 0.074, ry: 0.074 }, stretch);
      el('path', { class: 'eye-arc', d: 'M -0.09,0.03 Q 0,-0.07 0.09,0.03' }, look);
      el('path', { class: 'eye-line', d: 'M -0.095,0 L 0.095,0' }, look);
    };
    addEye(-0.17, 0.02, 'left', sL); addEye(0.17, 0.02, 'right', sR);
    if (Math.random() < 0.45) g.dataset.cat = '1';
    const mouth = el('g', { class: 'mouth', transform: 'translate(0,0)' }, face);
    el('path', { class: 'mouth-line', d: MOUTH.rest }, mouth);
    el('ellipse', { class: 'mouth-open', cx: 0, cy: 0.20, rx: 0.05, ry: 0.055 }, mouth);
    el('path', { class: 'tongue', d: 'M -0.04,0.20 Q 0,0.34 0.04,0.20 Z' }, mouth);
    return g;
  }
  function renderMarbles() {
    const s = G.state;
    const seen = new Set();
    for (let p = 0; p < s.n; p++) s.marbles[p].forEach((c, i) => {
      const key = p + '-' + i;
      seen.add(key);
      const q = pos(c), xf = `translate(${q.x},${q.y})`;
      let g = L.marbles.querySelector('.marble[data-id="' + key + '"]');
      if (!g) {
        g = marbleEl(s.seats[p], q.x, q.y, true);
        g.dataset.id = key;
        L.marbles.appendChild(g);
      } else {
        if (g.getAttribute('transform') !== xf) g.setAttribute('transform', xf);
        if (g.style.opacity && g.style.opacity !== '1') {
          g.style.transition = 'none';
          g.style.opacity = '1';
        }
      }
      g.dataset.c = String(c); g.dataset.p = String(p); g.dataset.tip = String(s.seats[p]);
      tagStoryMarble(g, c, p);
      g.classList.toggle('picked', c === sel);
    });
    L.marbles.querySelectorAll('.marble').forEach((g) => { if (!seen.has(g.dataset.id)) g.remove(); });
  }
  function ensureFx() {
    if (L.trailLine) return;
    L.trailLine = el('polyline', { class: 'trail', points: '0,0' }, L.trail);
    L.trailStart = el('circle', { class: 'lastring', r: 0.4, cx: 0, cy: 0 }, L.trail);
    L.fxSel = el('circle', { class: 'sel', r: 0.56, cx: 0, cy: 0 }, L.fx);
    L.fxHints = []; L.fxTgts = []; L.fxRings = [];
    setCss(L.trailLine, 'display', 'none');
    setCss(L.trailStart, 'display', 'none');
    setCss(L.fxSel, 'display', 'none');
  }
  function takeFx(pool, n, maker) {
    while (pool.length < n) pool.push(maker());
    for (let i = 0; i < pool.length; i++) setCss(pool[i], 'display', i < n ? '' : 'none');
    return pool;
  }
  function renderFx() {
    ensureFx();
    const s = G.state;
    if (lastMove && lastMove.path) {
      const col = COLORS[s.seats[lastMove.p]].hex;
      const pts = lastMove.path.map((c) => { const q = pos(c); return q.x + ',' + q.y; }).join(' ');
      setAttr(L.trailLine, 'points', pts);
      setAttr(L.trailLine, 'stroke', col);
      setCss(L.trailLine, 'display', '');
      const a = pos(lastMove.path[0]);
      setAttr(L.trailStart, 'cx', a.x); setAttr(L.trailStart, 'cy', a.y); setAttr(L.trailStart, 'stroke', col);
      setCss(L.trailStart, 'display', '');
    } else {
      setCss(L.trailLine, 'display', 'none');
      setCss(L.trailStart, 'display', 'none');
    }
    const hints = hintMv ? [hintMv.from, hintMv.to] : [];
    takeFx(L.fxHints, hints.length, () => el('circle', { class: 'hintring', r: 0.5, cx: 0, cy: 0 }, L.fx)).forEach((c, i) => {
      if (i >= hints.length) return;
      const q = pos(hints[i]); setAttr(c, 'cx', q.x); setAttr(c, 'cy', q.y);
    });
    L.marbles.querySelectorAll('.marble').forEach((g) => g.classList.toggle('picked', +g.dataset.c === sel));
    if (sel !== null) {
      tickPickLook();
      const col = COLORS[s.seats[s.turn]].hex, q = pos(sel);
      setAttr(L.fxSel, 'cx', q.x); setAttr(L.fxSel, 'cy', q.y);
      setCss(L.fxSel, 'display', '');
      takeFx(L.fxTgts, targets.length, () => el('circle', { class: 'tgt', r: 0.2, cx: 0, cy: 0 }, L.fx)).forEach((c, i) => {
        if (i >= targets.length) return;
        const p = pos(targets[i]); setAttr(c, 'cx', p.x); setAttr(c, 'cy', p.y); setAttr(c, 'fill', col);
      });
      takeFx(L.fxRings, targets.length, () => el('circle', { class: 'tgtring', r: 0.38, cx: 0, cy: 0 }, L.fx)).forEach((c, i) => {
        if (i >= targets.length) return;
        const p = pos(targets[i]); setAttr(c, 'cx', p.x); setAttr(c, 'cy', p.y); setAttr(c, 'stroke', col);
      });
    } else {
      setCss(L.fxSel, 'display', 'none');
      takeFx(L.fxTgts, 0); takeFx(L.fxRings, 0);
    }
    L.hits.querySelectorAll('.hit').forEach((h) => {
      const c = +h.dataset.c;
      h.classList.toggle('nopt', !(canAct() && (s.board[c] === s.turn || targets.includes(c))));
    });
  }
  const isHuman = (p) => G.cfg.seats[p].type === 'human';
  const humanCount = () => G.cfg.seats.slice(0, G.cfg.n).filter((s) => s.type === 'human').length;
  const canAct = () => G && !busy && G.state.winner === -1 && isHuman(G.state.turn);
  const pname = (p) => COLORS[G.state.seats[p]].name;

  function updateView(force) {
    if (!G) return;
    const s = G.state;
    let tip;
    if (G.cfg.rotate && s.winner === -1 && isHuman(s.turn)) tip = s.seats[s.turn];
    else if (viewTip >= 0 && !force) tip = viewTip;
    else { const h = G.cfg.seats.findIndex((x, i) => i < G.cfg.n && x.type === 'human'); tip = s.seats[h >= 0 ? h : 0]; }
    if (tip !== viewTip) {
      const target = 180 - 60 * tip;
      viewAngle += ((target - viewAngle + 540) % 360) - 180;
      viewTip = tip;
      L.rot.style.transform = `rotate(${viewAngle}deg)`;
      const up = `rotate(${-viewAngle}deg)`;
      svg.querySelectorAll('.marble .inner, .tmark-up').forEach((m) => (m.style.transform = up));
    }
  }
  function updateUI() {
    const s = G.state, b = $('banner');
    paintZones();
    const col = COLORS[s.seats[s.turn]];
    let txt;
    if (s.winner >= 0) txt = `${pname(s.winner)} wins!`;
    else if (s.winner === -2) txt = 'Nobody can move - draw';
    else if (isHuman(s.turn)) txt = humanCount() === 1 ? `Your turn \u2014 ${col.name}` : `${col.name}'s turn`;
    else txt = `${col.name} (Computer) is thinking\u2026`;
    b.querySelector('.txt').textContent = txt;
    b.querySelector('.dot').style.background = col.hex;
    b.style.borderColor = col.hex;
    b.style.boxShadow = `0 0 22px ${col.hex}55`;
    b.classList.toggle('think', s.winner === -1 && !isHuman(s.turn));
    const pl = $('players');
    if (pl.children.length !== s.n) {
      pl.innerHTML = '';
      for (let p = 0; p < s.n; p++) {
        const d = document.createElement('div');
        d.className = 'pl';
        d.innerHTML = '<span class="d"></span><span class="nm"></span><span class="cnt"></span>';
        pl.appendChild(d);
      }
    }
    for (let p = 0; p < s.n; p++) {
      const c = COLORS[s.seats[p]], d = pl.children[p];
      d.classList.toggle('on', p === s.turn && s.winner === -1);
      d.style.setProperty('--c', c.hex);
      d.querySelector('.d').style.background = c.hex;
      const kind = isHuman(p) ? '' : ` \u00b7 ${cap(G.cfg.seats[p].level)} CPU`;
      const label = c.name + kind;
      const nm = d.querySelector('.nm');
      if (nm.textContent !== label) nm.textContent = label;
      const cnt = E.inGoalCount(s, p) + '/10';
      const ce = d.querySelector('.cnt');
      if (ce.textContent !== cnt) ce.textContent = cnt;
    }
    const anyHuman = humanCount() > 0;
    $('undoBtn').hidden = !anyHuman; $('hintBtn').hidden = !anyHuman;
    $('undoBtn').disabled = busy || !G.hist.some((h) => h.human);
    $('hintBtn').disabled = !canAct();
    renderFx();
    applyMoods();
  }


  // ---------------- storylines ----------------
  const STORY_ALIAS = {
    love:'lovebirds', lovebirds:'lovebirds',
    rival:'rivals', rivals:'rivals',
    friends:'friends', bestfriends:'friends', 'best-friends':'friends', bestfriend:'friends',
    shy:'shy', shyblob:'shy',
    showoff:'showoff', 'show-off':'showoff', show:'showoff',
    scaredy:'scaredy', scaredycat:'scaredy', 'scaredy-cat':'scaredy', scared:'scaredy',
    sleepyhead:'sleepyhead', sleepy:'sleepyhead', sleep:'sleepyhead',
    crush:'crush',
    copycat:'copycat', copy:'copycat',
    gossip:'gossip', gossipers:'gossip',
    grumpy:'grumpy', elder:'grumpy', grumpyelder:'grumpy',
    hyper:'hyper', hyperactive:'hyper', bouncer:'hyper',
    lost:'lost', wanderer:'lost', lostwanderer:'lost',
    parent:'parent', protective:'parent', protectiveparent:'parent',
    jealous:'jealous', thirdwheel:'jealous', 'third-wheel':'jealous',
    underdog:'underdog', comeback:'underdog',
    bookworm:'daydreamer', daydreamer:'daydreamer', dreamer:'daydreamer',
    hiccups:'hiccups', hiccup:'hiccups',
    sneezes:'sneezes', sneeze:'sneezes',
    singer:'singer', song:'singer',
    clumsy:'clumsy',
    twins:'twins',
    excouple:'ex', ex:'ex', 'ex-couple':'ex',
    admirer:'admirer', secretadmirer:'admirer', 'secret-admirer':'admirer',
    peacemaker:'peacemaker', peace:'peacemaker',
    dancer:'dancer', dance:'dancer',
    fanclub:'fanclub', fan:'fanclub', fans:'fanclub',
    worrier:'worrier', worry:'worrier',
    prankster:'prankster', prank:'prankster',
    homesick:'homesick', home:'homesick',
    explorer:'explorer', explore:'explorer'
  };
  const STORY_IDS = ['lovebirds','rivals','friends','shy','showoff','scaredy','sleepyhead','crush','copycat','gossip','grumpy','hyper','lost','parent','jealous','underdog','daydreamer','hiccups','sneezes','singer','clumsy','twins','ex','admirer','peacemaker','dancer','fanclub','worrier','prankster','homesick','explorer'];
  let stories = [];
  let storyTimer = 0;
  function aliasStory(t) { return STORY_ALIAS[String(t || '').toLowerCase()] || null; }
  function storyQuery() {
    try {
      const q = new URLSearchParams(location.search).get('story');
      if (q == null) return null;
      if (q === '' || q === 'none') return [];
      if (q === 'all') return STORY_IDS.slice();
      return q.split(',').map(aliasStory).filter(Boolean);
    } catch (err) { return null; }
  }
  function allRefs(s) {
    const o = [];
    for (let p = 0; p < s.n; p++) for (let i = 0; i < s.marbles[p].length; i++) o.push({ p, i });
    return o;
  }
  function sameRef(a, b) { return !!(a && b && a.p === b.p && a.i === b.i); }
  function usedHas(used, ref) { return used.some((u) => sameRef(u, ref)); }
  function refCell(s, ref) { return ref && s.marbles[ref.p] ? s.marbles[ref.p][ref.i] : -1; }
  function cellOf(ref) { return G ? refCell(G.state, ref) : -1; }
  function distRefs(s, a, b) { const ca = refCell(s, a), cb = refCell(s, b); return (ca >= 0 && cb >= 0) ? E.DIST[ca][cb] : 99; }
  function pickOne(s, used, pred) {
    let opts = allRefs(s).filter((r) => !usedHas(used, r) && (!pred || pred(r)));
    if (!opts.length) opts = allRefs(s).filter((r) => !pred || pred(r));
    return opts.length ? opts[(Math.random() * opts.length) | 0] : null;
  }
  function pickPair(s, used, mode, preferNear) {
    const refs = allRefs(s), pairs = [];
    for (let i = 0; i < refs.length; i++) for (let j = i + 1; j < refs.length; j++) {
      const a = refs[i], b = refs[j];
      if (usedHas(used, a) || usedHas(used, b)) continue;
      if (mode === 'same' && a.p !== b.p) continue;
      if (mode === 'diff' && a.p === b.p) continue;
      pairs.push([a, b, distRefs(s, a, b)]);
    }
    if (!pairs.length) return null;
    pairs.sort((u, v) => u[2] - v[2]);
    if (preferNear) {
      const near = pairs.filter((x) => x[2] <= 2);
      const pool = near.length ? near : pairs.slice(0, Math.min(8, pairs.length));
      return pool[(Math.random() * pool.length) | 0];
    }
    const i = (Math.random() < 0.3) ? ((Math.random() * Math.min(8, pairs.length)) | 0) : ((Math.random() * pairs.length) | 0);
    return pairs[i];
  }
  function makeStory(s, type, used, preferNear) {
    const take = (ref) => { if (ref) used.push(ref); return ref; };
    const pair = (mode) => {
      const pr = pickPair(s, used, mode, preferNear);
      if (!pr) return null;
      take(pr[0]); take(pr[1]);
      return { type, a: pr[0], b: pr[1] };
    };
    const one = () => { const r = pickOne(s, used); if (!r) return null; take(r); return { type, a: r }; };
    if (type === 'lovebirds' || type === 'friends' || type === 'twins') return pair(type === 'twins' ? 'same' : 'any');
    if (type === 'rivals' || type === 'ex' || type === 'admirer') return pair('diff');
    if (type === 'crush' || type === 'copycat' || type === 'gossip') return pair('any');
    if (type === 'parent') return pair('same');
    if (type === 'jealous') {
      const lovers = pair('any');
      if (!lovers) return null;
      const third = pickOne(s, used);
      if (!third) return [Object.assign({}, lovers, { type: 'lovebirds' })];
      take(third);
      return [Object.assign({}, lovers, { type: 'lovebirds' }), { type: 'jealous', a: third, b: lovers.a, c: lovers.b }];
    }
    if (type === 'peacemaker') {
      const riv = pickPair(s, used, 'diff', preferNear);
      if (!riv) return one();
      take(riv[0]); take(riv[1]);
      const peace = pickOne(s, used);
      const out = [{ type: 'rivals', a: riv[0], b: riv[1] }];
      if (peace) { take(peace); out.push({ type: 'peacemaker', a: peace, b: riv[0], c: riv[1] }); }
      return out;
    }
    return one();
  }
  function instantiateStories(s, types, preferNear) {
    const used = [], out = [];
    (types || []).forEach((t) => {
      const inst = makeStory(s, t, used, preferNear);
      if (!inst) return;
      (Array.isArray(inst) ? inst : [inst]).forEach((st) => out.push(st));
    });
    return out;
  }
  function rollStories(s) {
    const n = (load('cc.storyGames') || 0) + 1;
    store('cc.storyGames', n);
    const last = load('cc.storyLast') || [];
    const order = STORY_IDS.slice();
    for (let i = order.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = order[i]; order[i] = order[j]; order[j] = t; }
    const types = [];
    for (const t of order) {
      if (types.length >= 2) break;
      const p = last.includes(t) ? 0.07 : 0.2;
      if (Math.random() < p) types.push(t);
    }
    if (!types.length && Math.random() < 0.65) {
      types.push(order.find((t) => !last.includes(t)) || order[0]);
    }
    store('cc.storyLast', types);
    return instantiateStories(s, types, false);
  }
  function chooseStories(s, saved, isNew) {
    const forced = storyQuery();
    if (forced) return instantiateStories(s, forced, true);
    if (!isNew && Array.isArray(saved)) return saved;
    if (!isNew) return [];
    return rollStories(s);
  }
  function startStoryPulse() {
    clearTimeout(storyTimer);
    const pulse = () => {
      if (!G || $('game').hidden) return;
      tickStories('pulse');
      storyTimer = later(pulse, 2200);
    };
    storyTimer = later(pulse, 1600);
  }
  function marbleOf(ref) { const c = cellOf(ref); return c >= 0 ? marbleByCell(c) : null; }
  function hasStoryRole(cell, type) {
    return stories.some((st) => st.type === type && (cellOf(st.a) === cell || (st.b && cellOf(st.b) === cell) || (st.c && cellOf(st.c) === cell)));
  }
  function tagStoryMarble(g, c, p) {
    const roles = [];
    stories.forEach((st) => {
      if (cellOf(st.a) === c) roles.push(st.type + '-a');
      if (st.b && cellOf(st.b) === c) roles.push(st.type + '-b');
      if (st.c && cellOf(st.c) === c) roles.push(st.type + '-c');
      if (st.type === 'parent' && st.b && cellOf(st.b) === c) g.classList.add('little');
    });
    if (roles.length) g.dataset.story = roles.join(' ');
  }
  function twinOf(g) {
    const st = stories.find((x) => x.type === 'twins');
    if (!st || !g) return null;
    const c = +g.dataset.c;
    if (cellOf(st.a) === c) return marbleOf(st.b);
    if (cellOf(st.b) === c) return marbleOf(st.a);
    return null;
  }
  function drawFlair(kind) {
    const g = el('g', { class: 'flair flair-' + kind });
    if (kind === 'heart') el('path', { d: 'M0,-0.05 C-0.09,-0.15 -0.18,-0.02 0,0.1 C0.18,-0.02 0.09,-0.15 0,-0.05 Z', fill: '#ff5a7a' }, g);
    else if (kind === 'puff') {
      el('ellipse', { rx: 0.09, ry: 0.06, fill: '#d8d4e4' }, g);
      el('ellipse', { cx: 0.06, cy: -0.05, rx: 0.055, ry: 0.045, fill: '#eeeaf6' }, g);
    } else if (kind === 'sweat') el('path', { d: 'M0,-0.09 Q-0.05,0 0,0.07 Q0.05,0 0,-0.09 Z', fill: '#7ec8ff' }, g);
    else if (kind === 'tears') {
      el('path', { d: 'M-0.07,-0.02 Q-0.11,0.06 -0.07,0.1 Q-0.03,0.06 -0.07,-0.02 Z', fill: '#7ec8ff' }, g);
      el('path', { d: 'M0.07,-0.02 Q0.03,0.06 0.07,0.1 Q0.11,0.06 0.07,-0.02 Z', fill: '#7ec8ff' }, g);
    } else if (kind === 'sparkle') el('path', { d: 'M0,-0.12 L0.03,-0.03 L0.12,0 L0.03,0.03 L0,0.12 L-0.03,0.03 L-0.12,0 L-0.03,-0.03 Z', fill: '#ffe66d' }, g);
    else if (kind === 'notes') {
      el('circle', { cx: -0.05, cy: 0.06, r: 0.035, fill: '#8b7cff' }, g);
      el('circle', { cx: 0.07, cy: 0.04, r: 0.03, fill: '#8b7cff' }, g);
      el('path', { d: 'M-0.02,0.06 L-0.02,-0.1 L0.1,-0.07 L0.1,0.04', fill: 'none', stroke: '#8b7cff', 'stroke-width': 0.03 }, g);
    } else if (kind === 'zzz') {
      const t = el('text', { 'text-anchor': 'middle', y: 0.04, 'font-size': '0.2', fill: '#c8c0ea', 'font-family': 'system-ui,sans-serif', 'font-weight': '700' }, g);
      t.textContent = 'zzz';
    } else if (kind === 'question' || kind === 'bang') {
      const t = el('text', { 'text-anchor': 'middle', y: 0.06, 'font-size': '0.28', fill: kind === 'bang' ? '#ffe08a' : '#d4c4ff', 'font-family': 'system-ui,sans-serif', 'font-weight': '800' }, g);
      t.textContent = kind === 'bang' ? '!' : '?';
    } else {
      el('path', { d: 'M0,-0.05 C-0.09,-0.15 -0.18,-0.02 0,0.1 C0.18,-0.02 0.09,-0.15 0,-0.05 Z', fill: '#ff5a7a' }, g);
    }
    return g;
  }
  function floatFlair(g, kind) {
    if (!g || reduceMotion()) return;
    const now = Date.now();
    const key = kind + 'At';
    if (g[key] && now - g[key] < 1000) return;
    g[key] = now;
    const inner = g.querySelector('.inner') || g;
    const f = drawFlair(kind);
    f.setAttribute('transform', 'translate(0,-0.5)');
    inner.appendChild(f);
    later(() => { if (f.parentNode) f.parentNode.removeChild(f); }, 1200);
  }
  function gazeCell(g, cell, amt) {
    if (!g || cell < 0 || busyFace(g)) return;
    const a = pos(+g.dataset.c), b = pos(cell);
    g.dataset.storyLook = '1';
    setGlance(g, b.x - a.x, b.y - a.y, amt || GLANCE.near);
  }
  function lookAway(g, cell) {
    if (!g || cell < 0 || busyFace(g)) return;
    const a = pos(+g.dataset.c), b = pos(cell);
    g.dataset.storyLook = '1';
    setGlance(g, a.x - b.x, a.y - b.y, GLANCE.def);
  }
  function glanceLocal(g, sx, sy, amt) {
    if (!g || busyFace(g)) return;
    const ang = viewAngle * Math.PI / 180, c = Math.cos(ang), s = Math.sin(ang);
    // sx,sy are already in face space; convert back so setGlance can clamp and stretch.
    setGlance(g, sx * c + sy * s, -sx * s + sy * c, amt || GLANCE.def);
    g.dataset.storyLook = '1';
  }
  function clearStoryLook(g) { if (g) delete g.dataset.storyLook; }
  function every(st, key, ms) {
    const now = Date.now();
    if (st[key] && now - st[key] < ms) return false;
    st[key] = now;
    return true;
  }
  function faceIfFree(g, mood) {
    if (!g || busyFace(g) || g.classList.contains('picked') || bored) return;
    const tmp = tempMood.get(+g.dataset.c);
    if (tmp && tmp.until > Date.now() && (tmp.mood === 'celebrate' || tmp.mood === 'oi')) return;
    setFace(g, mood);
  }
  function bump(ga, gb) {
    if (reduceMotion()) return;
    [ga, gb].forEach((g) => {
      if (!g) return;
      g.classList.remove('nudge'); void g.getBoundingClientRect();
      g.classList.add('nudge');
      later(() => g.classList.remove('nudge'), 420);
    });
  }
  function movedRef(ev, ref) { return ev && ev.to != null && ev.to === cellOf(ref); }
  function involved(ev, ref) {
    const c = cellOf(ref);
    if (c < 0 || !ev) return false;
    if (ev.to === c || ev.from === c || ev.cell === c) return true;
    if (ev.path && ev.path.includes(c)) return true;
    if (ev.overs && ev.overs.includes(c)) return true;
    if (ev.hopperEnd === c) return true;
    return false;
  }
  function hopPast(ev, a, b) {
    if (!ev) return false;
    const ca = cellOf(a), cb = cellOf(b);
    if (ca < 0 || cb < 0) return false;
    if (ev.overs && (ev.overs.includes(ca) || ev.overs.includes(cb))) return true;
    if (ev.cell === ca || ev.cell === cb) return true;
    if (ev.to === ca && E.DIST[ca][cb] <= 1) return true;
    if (ev.to === cb && E.DIST[ca][cb] <= 1) return true;
    if (ev.path) {
      for (const c of ev.path) {
        if (c === ca && E.DIST[c][cb] <= 1) return true;
        if (c === cb && E.DIST[c][ca] <= 1) return true;
      }
    }
    return false;
  }
  function nearbyOpponents(cell, p, maxD) {
    const out = [];
    if (!G || cell < 0) return out;
    eachLive((g) => {
      const c = +g.dataset.c;
      if (+g.dataset.p !== p && E.DIST[cell][c] <= maxD) out.push(c);
    });
    return out;
  }

  const STORY_TICK = {
    lovebirds(st, reason, ev) {
      const ca = cellOf(st.a), cb = cellOf(st.b), ga = marbleOf(st.a), gb = marbleOf(st.b);
      if (ca < 0 || cb < 0) return;
      const d = E.DIST[ca][cb];
      if (reason === 'move' && hopPast(ev, st.a, st.b) || (d <= 1 && (reason === 'move' || reason === 'pulse' || reason === 'tick'))) {
        if (d <= 1 || hopPast(ev, st.a, st.b)) {
          faceIfFree(ga, 'happy'); faceIfFree(gb, 'happy');
          if (ga) ga.classList.add('in-love');
          if (gb) gb.classList.add('in-love');
          if (every(st, 'fl', 1600)) { floatFlair(ga, 'heart'); floatFlair(gb, 'heart'); if (d <= 1) bump(ga, gb); }
          if (ga) gazeCell(ga, cb, GLANCE.sel);
          if (gb) gazeCell(gb, ca, GLANCE.sel);
          return;
        }
      }
      if (d >= 6) { faceIfFree(ga, 'sad'); faceIfFree(gb, 'sad'); if (every(st, 'far', 4000)) { floatFlair(ga, 'tears'); floatFlair(gb, 'tears'); } }
      else if (d <= 3) { if (ga) gazeCell(ga, cb, GLANCE.def); if (gb) gazeCell(gb, ca, GLANCE.def); }
      else { clearStoryLook(ga); clearStoryLook(gb); }
    },
    rivals(st, reason, ev) {
      const ca = cellOf(st.a), cb = cellOf(st.b), ga = marbleOf(st.a), gb = marbleOf(st.b);
      if (ca < 0 || cb < 0) return;
      const d = E.DIST[ca][cb];
      const past = hopPast(ev, st.a, st.b);
      const hopped = ev && ev.overs && (ev.overs.includes(ca) || ev.overs.includes(cb));
      if (hopped && ev && ev.p != null) {
        const hopper = ev.to != null ? marbleByCell(ev.to) : (ev.hopperEnd != null ? marbleByCell(ev.hopperEnd) : null);
        const victim = ev.overs.includes(ca) ? ga : gb;
        if (hopper) { faceIfFree(hopper, 'glare'); if (every(st, 'smug', 800)) floatFlair(hopper, 'sparkle'); }
        if (victim) { faceIfFree(victim, 'glare'); if (every(st, 'vic', 800)) floatFlair(victim, 'puff'); }
      }
      if (d <= 1 || past) {
        faceIfFree(ga, 'glare'); faceIfFree(gb, 'glare');
        if (ga) gazeCell(ga, cb, GLANCE.sel);
        if (gb) gazeCell(gb, ca, GLANCE.sel);
        if (every(st, 'fl', 1800)) { floatFlair(ga, 'puff'); floatFlair(gb, 'bang'); }
      } else { clearStoryLook(ga); clearStoryLook(gb); }
    },
    friends(st, reason, ev) {
      const ca = cellOf(st.a), cb = cellOf(st.b), ga = marbleOf(st.a), gb = marbleOf(st.b);
      if (ca < 0 || cb < 0) return;
      if (E.DIST[ca][cb] <= 1 && (reason === 'move' || reason === 'pulse' || reason === 'tick')) {
        faceIfFree(ga, 'happy'); faceIfFree(gb, 'happy');
        if (every(st, 'hi', 2200)) { bump(ga, gb); floatFlair(ga, 'sparkle'); floatFlair(gb, 'sparkle'); }
        if (ga) gazeCell(ga, cb, GLANCE.def); if (gb) gazeCell(gb, ca, GLANCE.def);
      } else { clearStoryLook(ga); clearStoryLook(gb); }
    },
    shy(st) {
      const ca = cellOf(st.a), ga = marbleOf(st.a);
      if (ca < 0 || !ga) return;
      let near = null, best = 99;
      eachLive((o) => { if (o === ga) return; const d = E.DIST[ca][+o.dataset.c]; if (d <= 2 && d < best) { best = d; near = +o.dataset.c; } });
      if (near != null) { faceIfFree(ga, 'shy'); lookAway(ga, near); if (every(st, 'fl', 2600)) floatFlair(ga, 'sweat'); }
      else clearStoryLook(ga);
    },
    showoff(st, reason, ev) {
      const ca = cellOf(st.a), ga = marbleOf(st.a);
      if (ca < 0) return;
      if (reason === 'move' && ev && ev.to === ca) {
        faceIfFree(ga, 'happy');
        if (ga && !reduceMotion()) { ga.classList.add('celebrate'); later(() => ga.classList.remove('celebrate'), 1800); }
        if (every(st, 'fl', 800)) floatFlair(ga, 'sparkle');
        eachLive((o) => {
          if (o === ga) return;
          if (E.DIST[ca][+o.dataset.c] <= 2) { glanceLocal(o, 0, -1, 0.11); faceIfFree(o, 'eyeroll'); later(() => clearStoryLook(o), 1400); }
        });
      }
    },
    scaredy(st) {
      const ca = cellOf(st.a), ga = marbleOf(st.a);
      if (ca < 0 || !ga) return;
      const threats = nearbyOpponents(ca, st.a.p, 2);
      if (threats.length) {
        faceIfFree(ga, 'worried');
        if (!reduceMotion()) { ga.classList.add('tremble'); later(() => ga.classList.remove('tremble'), 400); }
        if (every(st, 'fl', 2000)) floatFlair(ga, 'sweat');
        gazeCell(ga, threats[0], GLANCE.def);
        st.wasScared = true;
      } else if (st.wasScared) {
        st.wasScared = false;
        faceIfFree(ga, 'pleased');
        if (every(st, 'rel', 1500)) floatFlair(ga, 'sparkle');
        clearStoryLook(ga);
      }
    },
    sleepyhead(st, reason) {
      const ga = marbleOf(st.a);
      if (!ga || busyFace(ga) || ga.classList.contains('picked') || bored) return;
      if ((reason === 'pulse' || reason === 'tick') && every(st, 'yawn', 7000) && Math.random() < 0.45) {
        setFace(ga, 'yawn'); floatFlair(ga, 'zzz');
        later(() => { if (ga.isConnected && !bored) setFace(ga, 'asleep'); }, 900);
        later(() => { if (ga.isConnected && !bored) { setFace(ga, 'rest'); applyMoods(); } }, 2800);
      }
    },
    crush(st) {
      const ca = cellOf(st.a), cb = cellOf(st.b), ga = marbleOf(st.a), gb = marbleOf(st.b);
      if (ca < 0 || cb < 0 || !ga) return;
      gazeCell(ga, cb, GLANCE.sel);
      faceIfFree(ga, 'pleased');
      if (every(st, 'fl', 4000) && E.DIST[ca][cb] <= 4) floatFlair(ga, 'heart');
      if (gb && gb.dataset.storyLook !== '1') { /* ignore: do not look back */ }
    },
    admirer(st, reason, ev) { STORY_TICK.crush(st, reason, ev); },
    copycat(st) {
      const ga = marbleOf(st.a), gb = marbleOf(st.b);
      if (!ga || !gb || busyFace(ga)) return;
      const mood = MOOD_CLS.find((c) => gb.classList.contains(c) && c !== 'nudge');
      if (mood) setFace(ga, mood);
      const t = gb.querySelector('.look') && gb.querySelector('.look').getAttribute('transform');
      if (t && ga.dataset.storyLook !== '1') ga.querySelectorAll('.look').forEach((n) => n.setAttribute('transform', t));
    },
    gossip(st) {
      const ca = cellOf(st.a), cb = cellOf(st.b), ga = marbleOf(st.a), gb = marbleOf(st.b);
      if (ca < 0 || cb < 0) return;
      if (E.DIST[ca][cb] <= 2) {
        if (ga) gazeCell(ga, cb, GLANCE.sel);
        if (gb) gazeCell(gb, ca, GLANCE.sel);
        if (every(st, 'wh', 2800)) { bump(ga, gb); floatFlair(ga, 'question'); floatFlair(gb, 'question'); }
      } else { clearStoryLook(ga); clearStoryLook(gb); }
    },
    grumpy(st, reason, ev) {
      const ga = marbleOf(st.a);
      if (!ga) return;
      faceIfFree(ga, 'glare');
      if ((reason === 'hopOver' && ev && ev.cell === cellOf(st.a)) || (reason === 'move' && ev && ev.overs && ev.overs.includes(cellOf(st.a)))) {
        if (every(st, 'fl', 800)) floatFlair(ga, 'puff');
      }
    },
    hyper(st, reason) {
      const ga = marbleOf(st.a);
      if (!ga || reduceMotion() || busyFace(ga)) return;
      ga.classList.add('hyper');
      if (reason === 'pulse' && every(st, 'fl', 5000)) floatFlair(ga, 'bang');
    },
    lost(st, reason) {
      const ga = marbleOf(st.a);
      if (!ga || busyFace(ga) || bored) return;
      if ((reason === 'pulse' || reason === 'tick') && every(st, 'look', 2800)) {
        const ang = Math.random() * Math.PI * 2;
        glanceLocal(ga, Math.cos(ang), Math.sin(ang), GLANCE.near);
        faceIfFree(ga, 'worried');
        if (Math.random() < 0.55) floatFlair(ga, 'question');
      }
    },
    parent(st) {
      const ca = cellOf(st.a), cb = cellOf(st.b), ga = marbleOf(st.a), gb = marbleOf(st.b);
      if (ca < 0 || cb < 0) return;
      const threats = nearbyOpponents(cb, st.b.p, 2);
      if (threats.length) {
        faceIfFree(ga, 'glare');
        if (ga) gazeCell(ga, threats[0], GLANCE.sel);
        if (every(st, 'fl', 1800)) { floatFlair(ga, 'bang'); if (gb) floatFlair(gb, 'sweat'); }
      } else {
        if (ga) gazeCell(ga, cb, 0.1);
        faceIfFree(ga, 'pleased');
      }
    },
    jealous(st) {
      const ca = cellOf(st.a), cb = cellOf(st.b), cc = cellOf(st.c), ga = marbleOf(st.a);
      if (ca < 0 || cb < 0 || cc < 0 || !ga) return;
      const mid = E.DIST[cb][cc] <= 2;
      const watch = E.DIST[ca][cb] <= 4 || E.DIST[ca][cc] <= 4;
      if (mid && watch) {
        faceIfFree(ga, 'sad');
        gazeCell(ga, E.DIST[ca][cb] <= E.DIST[ca][cc] ? cb : cc, GLANCE.near);
        if (every(st, 'fl', 2600)) floatFlair(ga, 'tears');
      } else clearStoryLook(ga);
    },
    underdog(st) {
      if (!G) return;
      const p = st.a.p, s = G.state;
      let best = 0;
      for (let q = 0; q < s.n; q++) if (q !== p) best = Math.max(best, E.inGoalCount(s, q));
      const ga = marbleOf(st.a);
      if (E.inGoalCount(s, p) < best) {
        faceIfFree(ga, 'determined');
        if (every(st, 'fl', 5000)) floatFlair(ga, 'sparkle');
      }
    },
    daydreamer(st, reason) {
      const ga = marbleOf(st.a);
      if (!ga || busyFace(ga) || ga.classList.contains('picked') || bored) return;
      if ((reason === 'pulse' || reason === 'tick') && every(st, 'd', 5000)) {
        glanceLocal(ga, 0, -1, 0.1);
        faceIfFree(ga, 'pleased');
        floatFlair(ga, Math.random() < 0.5 ? 'sparkle' : 'zzz');
      }
    },
    hiccups(st, reason) {
      const ga = marbleOf(st.a);
      if (!ga || busyFace(ga) || reduceMotion()) return;
      if ((reason === 'pulse' || reason === 'tick') && every(st, 'h', 4000) && Math.random() < 0.5) {
        ga.classList.remove('hiccup'); void ga.getBoundingClientRect();
        ga.classList.add('hiccup');
        later(() => ga.classList.remove('hiccup'), 500);
        floatFlair(ga, 'bang');
      }
    },
    sneezes(st, reason) {
      const ga = marbleOf(st.a);
      if (!ga || busyFace(ga) || reduceMotion()) return;
      if ((reason === 'pulse' || reason === 'tick') && every(st, 's', 8000) && Math.random() < 0.4) {
        ga.classList.remove('sneeze'); void ga.getBoundingClientRect();
        ga.classList.add('sneeze');
        later(() => ga.classList.remove('sneeze'), 650);
        floatFlair(ga, 'sweat');
        const ca = cellOf(st.a);
        eachLive((o) => { if (o !== ga && E.DIST[ca][+o.dataset.c] <= 1) shudder(+o.dataset.c, 'tremble', ca, E.DIST[ca][+o.dataset.c] * 35 + Math.random() * 120); });
      }
    },
    singer(st, reason) {
      const ga = marbleOf(st.a);
      if (!ga || busyFace(ga) || bored) return;
      if ((reason === 'pulse' || reason === 'tick') && every(st, 'n', 4500)) {
        faceIfFree(ga, 'happy');
        if (!reduceMotion()) { ga.classList.add('sway'); later(() => ga.classList.remove('sway'), 2000); }
        floatFlair(ga, 'notes');
      }
    },
    clumsy() { /* landing hook in animate() */ },
    twins(st) {
      const ga = marbleOf(st.a), gb = marbleOf(st.b);
      if (!ga || !gb) return;
      const ta = ga.querySelector('.look') && ga.querySelector('.look').getAttribute('transform');
      if (ta && !gb.dataset.holdGlance) gb.querySelectorAll('.look').forEach((n) => n.setAttribute('transform', ta));
    },
    ex(st) {
      const ca = cellOf(st.a), cb = cellOf(st.b), ga = marbleOf(st.a), gb = marbleOf(st.b);
      if (ca < 0 || cb < 0) return;
      if (E.DIST[ca][cb] <= 1) {
        if (ga) lookAway(ga, cb);
        if (gb) lookAway(gb, ca);
        faceIfFree(ga, 'worried'); faceIfFree(gb, 'worried');
        if (every(st, 'fl', 2400)) { floatFlair(ga, 'sweat'); floatFlair(gb, 'sweat'); }
      } else { clearStoryLook(ga); clearStoryLook(gb); }
    },
    peacemaker(st) {
      const ca = cellOf(st.a), cb = cellOf(st.b), cc = cellOf(st.c), ga = marbleOf(st.a);
      if (ca < 0 || cb < 0 || cc < 0 || !ga) return;
      const fight = E.DIST[cb][cc] <= 1;
      const near = E.DIST[ca][cb] <= 3 || E.DIST[ca][cc] <= 3;
      if (fight && near) {
        faceIfFree(ga, 'worried');
        gazeCell(ga, E.DIST[ca][cb] <= E.DIST[ca][cc] ? cb : cc, GLANCE.def);
        if (every(st, 'fl', 2200)) floatFlair(ga, 'sparkle');
      } else clearStoryLook(ga);
    },
    dancer(st) {
      const ga = marbleOf(st.a), ca = cellOf(st.a);
      if (!ga || ca < 0 || busyFace(ga)) return;
      const singer = stories.find((x) => x.type === 'singer');
      let groove = !!document.querySelector('.flair-notes');
      if (singer) { const cs = cellOf(singer.a); if (cs >= 0 && E.DIST[ca][cs] <= 4) groove = true; }
      if (groove) {
        faceIfFree(ga, 'happy');
        if (!reduceMotion() && every(st, 'g', 2400)) {
          ga.classList.add('sway'); later(() => ga.classList.remove('sway'), 2000);
        }
      }
    },
    fanclub(st, reason, ev) {
      const ca = cellOf(st.a);
      if (reason !== 'move' || !ev || ev.to !== ca || !ev.path || ev.path.length < 3) return;
      eachLive((o) => {
        if (+o.dataset.c === ca) return;
        if (+o.dataset.p === st.a.p || E.DIST[ca][+o.dataset.c] <= 3) {
          faceIfFree(o, 'happy');
          floatFlair(o, 'sparkle');
        }
      });
    },
    worrier(st) {
      const ca = cellOf(st.a), ga = marbleOf(st.a);
      if (ca < 0 || !ga) return;
      const threats = nearbyOpponents(ca, st.a.p, 2);
      if (threats.length) {
        faceIfFree(ga, 'worried');
        gazeCell(ga, threats[0], GLANCE.def);
        if (every(st, 'fl', 2000)) floatFlair(ga, 'sweat');
      } else clearStoryLook(ga);
    },
    prankster(st, reason, ev) {
      const ca = cellOf(st.a), ga = marbleOf(st.a);
      if (ca < 0 || !ga) return;
      const foes = nearbyOpponents(ca, st.a.p, 1);
      const hopped = ev && ev.to === ca && ev.overs && ev.overs.length;
      if (foes.length || hopped) {
        ga.classList.add('blep');
        faceIfFree(ga, 'pleased');
        if (foes[0]) gazeCell(ga, foes[0], GLANCE.near);
        if (every(st, 'fl', 1600)) floatFlair(ga, 'sparkle');
        later(() => ga.classList.remove('blep'), 1200);
      }
    },
    homesick(st) {
      if (!G) return;
      const ca = cellOf(st.a), ga = marbleOf(st.a);
      if (ca < 0 || !ga) return;
      const home = E.TIP_CELL[G.state.seats[st.a.p]];
      gazeCell(ga, home, GLANCE.def);
      const d = E.DIST[ca][home];
      if (d >= 6) { faceIfFree(ga, 'sad'); if (every(st, 'fl', 3500)) floatFlair(ga, 'tears'); }
      else if (d <= 2) faceIfFree(ga, 'pleased');
    },
    explorer(st) {
      const ca = cellOf(st.a), ga = marbleOf(st.a);
      if (ca < 0 || !ga) return;
      const mid = E.CELLS.find((c) => c.x === 0 && c.y === 0 && c.z === 0);
      const centre = mid ? mid.id : 61;
      const d = E.DIST[ca][centre];
      if (d <= 1) {
        faceIfFree(ga, 'happy');
        if (every(st, 'fl', 2200)) floatFlair(ga, 'sparkle');
      } else {
        gazeCell(ga, centre, GLANCE.def);
        faceIfFree(ga, 'eager');
      }
    }
  };

  function tickStories(reason, ev) {
    if (!G || !stories.length || !L.marbles) return;
    if (G.state.winner >= 0) return;
    stories.forEach((st) => {
      const fn = STORY_TICK[st.type];
      if (fn) fn(st, reason, ev || {});
    });
  }

  function startGame(c, moves, savedStories) {
    cancelAI();
    G = { cfg: JSON.parse(JSON.stringify(c)), state: E.newGame(c.n), hist: [], mem: Array.from({ length: c.n }, () => []) };
    for (const [f, t] of (moves || [])) { const rec = E.applyMove(G.state, f, t); rec.human = isHuman(rec.p); G.hist.push(rec); }
    sel = null; targets = []; hintMv = null; busy = false; lastMove = null; viewTip = -1;
    tempMood.clear(); bored = false; pointerBoard = null; pendingPtr = null;
    clearTimeout(idleTimer); clearTimeout(nudgeTimer); clearTimeout(pickLookTimer); clearTimeout(fidgetTimer); stopCrying();
    if (lookRaf) { cancelAnimationFrame(lookRaf); lookRaf = 0; }
    stories = chooseStories(G.state, moves && moves.length ? savedStories : null, !(moves && moves.length));
    startStoryPulse();
    startFidgetPulse();
    $('menu').hidden = true; $('game').hidden = false; $('win').hidden = true;
    buildBoard(); paintZones();
    // first orientation without animation
    L.rot.style.transition = 'none'; viewAngle = 0; updateView(true); void L.rot.getBoundingClientRect(); L.rot.style.transition = '';
    renderMarbles(); updateUI(); save(); nextTurn();
  }
  function save() {
    if (!G) return;
    if (G.state.winner !== -1 || !G.hist.length) drop('cc.save');
    else store('cc.save', { cfg: G.cfg, moves: G.hist.map((h) => [h.from, h.to]), stories });
  }
  function cancelAI() { clearTimeout(aiTimer); gen++; }
  function nextTurn() {
    updateView(); updateUI();
    const s = G.state;
    if (s.winner !== -1) return;
    if (isHuman(s.turn)) pokeIdle();
    if (!isHuman(s.turn)) {
      const my = ++gen;
      const delay = humanCount() === 0 ? 350 : 520;
      const p = s.turn;
      if (!reduceMotion()) {
        const dart = () => {
          if (my !== gen) return;
          eachLive((g) => {
            if (+g.dataset.p !== p || busyFace(g)) return;
            const ang = Math.random() * Math.PI * 2;
            glanceLocal(g, Math.cos(ang), Math.sin(ang), GLANCE.def);
            g.dataset.holdGlance = '1';
          });
        };
        dart();
        later(dart, Math.min(180, delay * 0.45));
        later(() => {
          if (my !== gen) return;
          eachLive((g) => { if (+g.dataset.p === p) delete g.dataset.holdGlance; });
        }, Math.max(0, delay - 30));
      }
      aiTimer = setTimeout(() => {
        if (my !== gen) return;
        const mv = AI.chooseMove(s, G.cfg.seats[p].level, G.mem[p]);
        if (!mv) { E.advanceTurn(s); nextTurn(); return; }
        doMove(mv.from, mv.to);
      }, delay);
    }
  }

  function droopBlob(cell) {
    const m = marbleByCell(cell);
    if (!m || reduceMotion()) return;
    m.classList.add('droop');
    setFace(m, 'droop');
    later(() => { if (m.isConnected) { m.classList.remove('droop'); applyMoods(); } }, 900);
  }
  function shakeHead(cell) {
    const m = marbleByCell(cell);
    if (!m || reduceMotion()) return;
    m.classList.remove('shake'); void m.getBoundingClientRect();
    m.classList.add('shake');
    later(() => m.classList.remove('shake'), 500);
  }
  function onCell(c) {
    pokeIdle();
    if (!canAct()) return;
    const s = G.state;
    hintMv = null;
    if (sel !== null && targets.includes(c)) { const f = sel; sel = null; targets = []; doMove(f, c); return; }
    if (s.board[c] === s.turn && c !== sel) {
      sel = c; targets = E.targets(s.board, c, [], E.landingMask(s, s.turn)); sfx.select();
      if (!targets.length) { toast('That marble is blocked in right now'); shakeHead(c); }
    } else {
      if (sel !== null && s.board[c] === -1 && E.CELL_TIP[c] >= 0 && !E.canLand(s, s.turn, c)) {
        toast('You can only land in your start, your target, or the centre');
        shakeHead(sel);
      } else if (sel !== null) {
        droopBlob(sel);
      }
      sel = null; targets = [];
    }
    renderFx();
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function midCell(a, b) {
    const A = E.CELLS[a], B = E.CELLS[b];
    const k = (A.x + B.x) / 2 + ',' + (A.y + B.y) / 2 + ',' + (A.z + B.z) / 2;
    const id = E.INDEX.get(k);
    return id === undefined ? null : id;
  }
  function shudder(cell, kind, fromCell, delay) {
    const m = marbleByCell(cell);
    if (!m || busyFace(m)) return;
    const run = () => {
      if (!m.isConnected || busyFace(m)) return;
      let dx = 0, dy = 0;
      if (fromCell != null) {
        const a = pos(cell), b = pos(fromCell);
        dx = a.x - b.x; dy = a.y - b.y;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len; dy /= len;
      } else {
        const ang = Math.random() * Math.PI * 2;
        dx = Math.cos(ang); dy = Math.sin(ang);
      }
      // In SVG, 1px === 1 user unit. A 3–7px recoil was several holes off the board.
      const amp = 0.035 + Math.random() * 0.025; // ≤0.06 board units
      const rot = (5 + Math.random() * 8) * (dx < 0 ? -1 : 1);
      const dur = 0.26 + Math.random() * 0.16;
      m.style.setProperty('--shudder-x', amp * dx + 'px');
      m.style.setProperty('--shudder-y', amp * dy + 'px');
      m.style.setProperty('--shudder-rot', rot.toFixed(1) + 'deg');
      m.style.setProperty('--shudder-dur', dur.toFixed(2) + 's');
      m.classList.remove('flinch', 'tremble', 'oi');
      void m.getBoundingClientRect();
      m.classList.add(kind === 'flinch' ? 'flinch' : (kind || 'tremble'));
      later(() => { if (m.isConnected) m.classList.remove('flinch', 'tremble', 'oi'); }, dur * 1000 + 40);
    };
    if (delay > 0) later(run, delay);
    else run();
  }
  function hopOi(cell, hopperEnd) {
    const m = marbleByCell(cell);
    if (!m || busyFace(m) || reduceMotion()) { shudder(cell, 'flinch'); return; }
    m.classList.remove('flinch', 'tremble');
    void m.getBoundingClientRect();
    setFace(m, 'oi');
    sfx.oi(+m.dataset.tip || 0);
    tickStories('hopOver', { cell, hopperEnd, overs: [cell], to: hopperEnd });
    later(() => {
      if (!m.isConnected) return;
      m.classList.remove('oi');
      if (Math.random() < 0.55 && hopperEnd != null) {
        m.dataset.holdGlance = '1';
        setFace(m, 'glare');
        const a = pos(+m.dataset.c), b = pos(hopperEnd);
        setGlance(m, b.x - a.x, b.y - a.y, GLANCE.sel);
        later(() => {
          if (!m.isConnected) return;
          delete m.dataset.holdGlance;
          applyMoods();
        }, 2200);
      } else applyMoods();
    }, 2200);
  }
  function trembleAdj(land, jumper) {
    for (let d = 0; d < 6; d++) {
      const n = E.NEIGH[land * 6 + d];
      if (n >= 0 && n !== jumper && G && G.state.board[n] >= 0) {
        const dist = (E.DIST[n] && E.DIST[n][land]) || 1;
        shudder(n, 'tremble', land, dist * 35 + Math.random() * 120);
      }
    }
  }
  function pulseHole(cell, tip, kind, scale) {
    if (reduceMotion() || !L.ripples) return;
    const p = pos(cell), col = COLORS[tip].hex, k = scale || 1;
    const chain = k > 1.05;
    while (L.ripples.childNodes.length >= 14) L.ripples.removeChild(L.ripples.firstChild);
    const g = el('g', { class: 'ripple', transform: `translate(${p.x},${p.y})` }, L.ripples);
    if (kind === 'neigh') {
      el('circle', { r: 0.34 * k, class: 'hole-ripple', fill: col, stroke: col }, g);
    } else if (kind === 'trail') {
      el('circle', { r: 0.32, class: 'hole-glow hole-trail', fill: col, stroke: col }, g);
    } else {
      el('circle', { r: 0.36 * k, class: 'hole-glow' + (chain ? ' chain' : ''), fill: col, stroke: col }, g);
      el('circle', { r: 0.36 * k, class: 'hole-ring' + (chain ? ' chain' : ''), stroke: col }, g);
    }
    later(() => { if (g.parentNode) g.parentNode.removeChild(g); }, kind === 'trail' ? 1450 : (chain ? 1100 : 950));
  }
  function flashLanding(cell, tip, hops) {
    const k = hops && hops >= 3 ? 1 + Math.min(0.75, (hops - 2) * 0.2) : 1;
    pulseHole(cell, tip, 'land', k);
    for (let d = 0; d < 6; d++) {
      const n = E.NEIGH[cell * 6 + d];
      if (n >= 0) later(() => pulseHole(n, tip, 'neigh', k), 70);
    }
  }
  function flashTrail(path, tip) {
    if (reduceMotion() || !path || path.length < 3) return;
    path.forEach((c, i) => later(() => pulseHole(c, tip, 'trail'), i * 70));
  }
  function animate(path, tip) {
    return new Promise((resolve) => {
      const src = L.marbles.querySelector(`[data-c="${path[0]}"]`);
      if (src) { src.style.transition = 'none'; src.style.opacity = '0'; }
      const p0 = pos(path[0]), g = marbleEl(tip, p0.x, p0.y, false);
      g.classList.add('hopping');
      L.anim.appendChild(g);
      const hop = path.length > 2 || Math.abs(pos(path[1]).x - p0.x) + Math.abs(pos(path[1]).y - p0.y) > 1.2;
      const segDur = hop ? 320 : 240, total = segDur * (path.length - 1), t0 = performance.now();
      let lastSeg = -1;
      if (reduceMotion()) { resolve(); L.anim.innerHTML = ''; return; }
      if (path.length >= 3) flashTrail(path, tip);
      for (let i = 0; i < path.length - 1; i++) {
        if (hop) {
          const over = midCell(path[i], path[i + 1]);
          if (over != null) setTimeout(() => hopOi(over, path[path.length - 1]), i * segDur + segDur * 0.35);
        }
        setTimeout(() => { trembleAdj(path[i + 1], path[0]); flashLanding(path[i + 1], tip, path.length); }, i * segDur + segDur * 0.92);
      }
      // Take-off stretch, mid-air hold, landing squash (then a short jiggle after the last segment).
      const squash = (u, isHop) => {
        if (!isHop) {
          if (u < 0.65) { const k = Math.sin((u / 0.65) * Math.PI); return [1 - 0.10 * k, 1 + 0.16 * k]; }
          const k = Math.sin(((u - 0.65) / 0.35) * Math.PI); return [1 + 0.20 * k, 1 - 0.16 * k];
        }
        if (u < 0.72) {
          const peak = 0.28 + 0.10 * Math.sin((u / 0.72) * Math.PI);
          return [1 - peak, 1 + peak];
        }
        const k = Math.sin(((u - 0.72) / 0.28) * Math.PI);
        return [1 + 0.42 * k, 1 - 0.34 * k];
      };
      (function frame(now) {
        const t = Math.max(0, Math.min(1, (now - t0) / total)), f = t * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)), u = f - i;
        if (i !== lastSeg) { lastSeg = i; if (hop) sfx.hop(i, tip); }
        const a = pos(path[i]), b = pos(path[i + 1]), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        const x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e;
        const lift = hop ? Math.sin(u * Math.PI) : 0;
        const [sx, sy] = squash(u, hop);
        setGlance(g, b.x - a.x, b.y - a.y, GLANCE.near);
        g.setAttribute('transform', `translate(${x},${y - lift * 0.48}) scale(${sx},${sy})`);
        if (t < 1) requestAnimationFrame(frame);
        else {
          sfx.land();
          setGlance(g, 0, 0);
          const end = pos(path[path.length - 1]);
          g.setAttribute('transform', `translate(${end.x},${end.y})`);
          g.classList.remove('hopping');
          const landCell = path[path.length - 1];
          if (hasStoryRole(landCell, 'clumsy') && !reduceMotion()) g.classList.add('clumsy');
          else g.classList.add('land-jiggle');
          if (path.length >= 3) setFace(g, 'pleased');
          if (hasStoryRole(landCell, 'showoff') && !reduceMotion()) { g.classList.add('celebrate'); setFace(g, 'happy'); }
          later(() => {
            if (src && src.isConnected) {
              const endP = pos(path[path.length - 1]);
              src.style.transition = 'none';
              src.setAttribute('transform', `translate(${endP.x},${endP.y})`);
              src.dataset.c = String(path[path.length - 1]);
              src.style.opacity = '1';
            }
            L.anim.innerHTML = '';
            resolve();
          }, 360);
        }
      })(t0);
    });
  }

  async function doMove(from, to) {
    if (busy) return;
    const s = G.state, p = s.turn;
    const path = E.pathTo(s.board, from, to);
    if (!path) return;
    busy = true; cancelAI(); hintMv = null; renderFx(); updateUI();
    await animate(path, s.seats[p]);
    const rec = E.applyMove(s, from, to);
    rec.human = isHuman(p); rec.path = path;
    G.hist.push(rec);
    G.mem[p].push(AI.posKey(s, p)); if (G.mem[p].length > 12) G.mem[p].shift();
    lastMove = { p, path };
    busy = false;
    const inGoal = !!E.IN_TIP[E.goalTip(s, p)][to];
    if (path.length >= 3) setTempMood(to, 'pleased', 3000);
    if (inGoal) { setTempMood(to, 'celebrate', 2800); sfx.yay(s.seats[p]); }
    for (let d = 0; d < 6; d++) {
      const n = E.NEIGH[to * 6 + d];
      if (n >= 0 && s.board[n] >= 0 && s.board[n] !== p) setTempMood(n, 'worried', 2800);
    }
    renderMarbles();
    const overs = [];
    for (let i = 0; i < path.length - 1; i++) { const m = midCell(path[i], path[i + 1]); if (m != null) overs.push(m); }
    tickStories('move', { from, to, path, p, overs });
    save(); pokeIdle();
    if (s.winner === -1 && s.turn !== (p + 1) % s.n) {
      const skipped = []; for (let q = (p + 1) % s.n; q !== s.turn; q = (q + 1) % s.n) skipped.push(pname(q));
      if (skipped.length) toast(`${skipped.join(', ')} can't move - skipped`);
    }
    if (s.winner !== -1) { updateView(); updateUI(); await sleep(500); showWin(); return; }
    nextTurn();
  }

  // ---------------- undo / hint / new ----------------
  function undo() {
    if (!G || busy) return;
    let i = G.hist.length - 1;
    while (i >= 0 && !G.hist[i].human) i--;
    if (i < 0) return;
    cancelAI();
    while (G.hist.length > i) E.undoMove(G.state, G.hist.pop());
    const last = G.hist[G.hist.length - 1];
    lastMove = last && last.path ? { p: last.p, path: last.path } : null;
    sel = null; targets = []; hintMv = null; $('win').hidden = true;
    G.mem = G.mem.map(() => []);
    renderMarbles(); save(); pokeIdle(); nextTurn();
  }
  function hint() {
    if (!canAct()) return;
    const mv = AI.chooseMove(G.state, 'hard', []);
    if (!mv) return;
    hintMv = mv; sel = null; targets = []; renderFx(); sfx.select();
  }
  function ask(title, text, yes) {
    return new Promise((res) => {
      $('askTitle').textContent = title; $('askText').textContent = text; $('askYes').textContent = yes || 'OK';
      $('ask').hidden = false;
      const done = (v) => { $('ask').hidden = true; res(v); };
      $('askYes').onclick = () => done(true); $('askNo').onclick = () => done(false);
    });
  }
  async function newGame() {
    if (G.hist.length && G.state.winner === -1 && !(await ask('Start a new game?', 'The current game will be lost.', 'New game'))) return;
    startGame(G.cfg, []);
  }
  async function toMenu() {
    if (G.hist.length && G.state.winner === -1 && !(await ask('Back to menu?', 'Your game is saved - you can resume it from the menu.', 'Menu'))) return;
    cancelAI(); save(); $('game').hidden = true; $('win').hidden = true; $('menu').hidden = false; renderMenu();
  }
  $('undoBtn').onclick = undo; $('hintBtn').onclick = hint; $('newBtn').onclick = newGame; $('menuBtn').onclick = toMenu;
  $('legendInfo').onclick = () => toast('Land only in your start, your target, or the centre. You may hop through a dimmed or another player\'s zone, but you cannot stop there.');
  $('soundBtn').onclick = () => { soundOn = !soundOn; store('cc.sound', soundOn); syncSoundBtn(); sfx.select(); };
  svg.addEventListener('pointermove', onPointerMove);
  svg.addEventListener('pointerleave', onPointerLeave);
  svg.addEventListener('pointerdown', () => pokeIdle());
  window.addEventListener('keydown', (e) => {
    if (!G || $('game').hidden) return;
    pokeIdle();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    else if (e.key === 'Escape') { if (sel != null) droopBlob(sel); sel = null; targets = []; hintMv = null; renderFx(); }
  });

  // ---------------- win / toast ----------------
  function showWin() {
    const s = G.state, w = s.winner;
    const solo = humanCount() === 1;
    $('winTitle').textContent = solo ? (isHuman(w) ? 'You win! \u{1F389}' : `${pname(w)} (Computer) wins`) : `${pname(w)} wins! \u{1F389}`;
    $('winText').textContent = `${pname(w)} filled the target triangle in ${Math.ceil(s.plies / s.n)} move${Math.ceil(s.plies / s.n) === 1 ? '' : 's'}.`;
    const cf = $('confetti'); cf.innerHTML = '';
    if (!solo || isHuman(w)) for (let i = 0; i < 56; i++) {
      const col = COLORS[i % 6].hex;
      const d = document.createElement('span');
      d.className = 'mini-blob';
      d.style.left = Math.random() * 100 + '%';
      d.style.animationDuration = (2.2 + Math.random() * 2.3) + 's';
      d.style.animationDelay = (Math.random() * 0.85) + 's';
      d.innerHTML = '<svg viewBox="-1 -1 2 2"><ellipse class="blob-shadow" cx="0.1" cy="0.28" rx="0.82" ry="0.76" fill="rgba(0,0,0,.35)"/><circle r="0.86" fill="' + col + '"/><circle cx="-0.28" cy="-0.12" r="0.16" fill="#1a1230"/><circle cx="0.28" cy="-0.12" r="0.16" fill="#1a1230"/><path d="M -0.32,0.28 Q 0,0.55 0.32,0.28" fill="none" stroke="#1a1230" stroke-width="0.1" stroke-linecap="round"/></svg>';
      cf.appendChild(d);
    }
    $('win').hidden = false; sfx.win(); drop('cc.save');
    bored = false; clearTimeout(idleTimer); clearTimeout(nudgeTimer);
    applyMoods();
    startLoserCries(w);
    sfx.yay(s.seats[w]);
  }
  let cryTimer = 0;
  const tearPool = [];
  const MAX_TEARS = 8;
  function stopCrying() {
    clearTimeout(cryTimer); cryTimer = 0;
    tearPool.forEach((t) => { t.busy = false; if (t.slot.parentNode) t.slot.parentNode.removeChild(t.slot); t.el.classList.remove('roll'); });
    if (L.marbles) eachLive((g) => { delete g.dataset.crying; delete g.dataset.cryKind; g.classList.remove('cry', 'sniffle', 'sob'); });
  }
  function getTear() {
    let t = tearPool.find((x) => !x.busy);
    if (!t && tearPool.length < MAX_TEARS) {
      const slot = el('g', { class: 'tear-slot' });
      const teard = el('path', { class: 'tear', d: 'M0,-0.05 Q-0.032,0.01 0,0.07 Q0.032,0.01 0,-0.05 Z' }, slot);
      t = { slot, el: teard, busy: false };
      tearPool.push(t);
    }
    return t;
  }
  function dropTear(g, side) {
    if (!g || reduceMotion()) return;
    const t = getTear();
    if (!t) return;
    t.busy = true;
    const face = g.querySelector('.face') || g.querySelector('.inner') || g;
    t.slot.setAttribute('transform', `translate(${side < 0 ? -0.17 : 0.17},0.08)`);
    t.el.classList.remove('roll');
    face.appendChild(t.slot);
    void t.el.getBoundingClientRect();
    t.el.classList.add('roll');
    later(() => {
      t.el.classList.remove('roll');
      if (t.slot.parentNode) t.slot.parentNode.removeChild(t.slot);
      t.busy = false;
    }, 950);
  }
  function burstCry(g) {
    if (!g || !g.isConnected || g.dataset.crying !== '1') return;
    const kind = g.dataset.cryKind || 'sniffle';
    if (kind === 'droop') {
      if (Math.random() < 0.28) {
        g.classList.add('sniffle');
        later(() => g.classList.remove('sniffle'), 500);
      }
      return;
    }
    if (kind === 'sniffle') {
      g.classList.remove('sob');
      g.classList.add('sniffle');
      later(() => g.classList.remove('sniffle'), 520);
      if (Math.random() < 0.75) dropTear(g, Math.random() < 0.5 ? -1 : 1);
    } else {
      g.classList.remove('sniffle');
      g.classList.add('sob');
      later(() => g.classList.remove('sob'), 760);
      later(() => dropTear(g, -1), 50 + Math.random() * 80);
      later(() => dropTear(g, 1), 160 + Math.random() * 180);
      if (Math.random() < 0.45) later(() => dropTear(g, Math.random() < 0.5 ? -1 : 1), 380 + Math.random() * 120);
    }
  }
  function startLoserCries(winner) {
    stopCrying();
    const losers = [];
    eachLive((g) => { if (+g.dataset.p !== winner) losers.push(g); });
    if (!losers.length) return;
    if (reduceMotion()) {
      losers.forEach((g) => { setFace(g, 'sad'); g.classList.add('droop'); });
      return;
    }
    losers.forEach((g) => {
      g.dataset.crying = '1';
      const r = Math.random();
      const kind = r < 0.28 ? 'droop' : (r < 0.68 ? 'sniffle' : 'sob');
      g.dataset.cryKind = kind;
      const delay = Math.random() * 3200;
      later(() => {
        if (!g.isConnected || g.dataset.crying !== '1') return;
        setFace(g, 'cry');
        g.classList.add('cry', 'droop');
        burstCry(g);
      }, delay);
    });
    const pulse = () => {
      if (!G || !G.state || G.state.winner < 0) return;
      const live = [];
      eachLive((g) => { if (g.dataset.crying === '1' && !g.classList.contains('sob') && !g.classList.contains('sniffle')) live.push(g); });
      if (live.length) {
        const n = 1 + ((Math.random() < 0.35 && live.length > 1) ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const g = live.splice((Math.random() * live.length) | 0, 1)[0];
          if (g) burstCry(g);
        }
      }
      cryTimer = later(pulse, 700 + Math.random() * 1100);
    };
    cryTimer = later(pulse, 1400);
  }
  $('winAgain').onclick = () => startGame(G.cfg, []);
  $('winMenu').onclick = () => { $('win').hidden = true; $('game').hidden = true; $('menu').hidden = false; renderMenu(); };
  $('winView').onclick = () => { $('win').hidden = true; };
  let toastT = 0;
  function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2200); }

  // ---------------- boot ----------------
  syncSoundBtn(); renderMenu();
  if (sessionStorage.getItem('cc.resumeAfterReload') === '1') {
    sessionStorage.removeItem('cc.resumeAfterReload');
    const sv = load('cc.save');
    if (sv && sv.moves && sv.moves.length) startGame(sv.cfg, sv.moves, sv.stories);
  }
  (function bootSW() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    const justReloaded = sessionStorage.getItem('cc.swReloaded') === '1';
    if (justReloaded) sessionStorage.removeItem('cc.swReloaded');
    let reloading = false;
    // Only auto-reload on a controller swap when this tab was already controlled (an update, not first install).
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloading || justReloaded) return;
        reloading = true;
        sessionStorage.setItem('cc.swReloaded', '1');
        try { if (G && G.state.winner === -1 && G.hist.length) { save(); sessionStorage.setItem('cc.resumeAfterReload', '1'); } } catch (e) { /* ignore */ }
        location.reload();
      });
    }
    const start = () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
        const poke = () => { try { reg.update(); } catch (e) { /* ignore */ } };
        poke();
        document.addEventListener('visibilitychange', () => { if (!document.hidden) poke(); });
      }).catch(() => {});
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start);
  })();
  window.__cc = { get game() { return G; }, startGame, onCell, undo, get busy() { return busy; }, save, E, AI,
    pokeIdle, forceBored: goBored, wake: wakeUp, applyMoods, get bored() { return bored; }, setTempMood, syncLooks, setGlance, get viewAngle() { return viewAngle; }, flashLanding, renderMarbles, showWin,
    get stories() { return stories; }, tickStories, chooseStories, floatFlair }; // handy for tests
})();
