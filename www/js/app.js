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
  $('resumeBtn').onclick = () => { const sv = load('cc.save'); if (sv) startGame(sv.cfg, sv.moves); };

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
    const fl = el('filter', { id: 'shadow', x: '-30%', y: '-30%', width: '160%', height: '160%' }, defs);
    el('feDropShadow', { dx: '0.04', dy: '0.09', stdDeviation: '0.06', 'flood-color': '#000', 'flood-opacity': '.55' }, fl);
    const bg = el('linearGradient', { id: 'wood', x1: '0', y1: '0', x2: '1', y2: '1' }, defs);
    el('stop', { offset: '0', 'stop-color': '#3d3377' }, bg); el('stop', { offset: '1', 'stop-color': '#2a2257' }, bg);

    L.rot = el('g', { id: 'rot' }, svg);
    // star body: two big triangles with rounded joins
    const tri = (tips) => tips.map((t) => { const p = pos(E.TIP_CELL[t]); return p.x + ',' + p.y; }).join(' ');
    const body = el('g', { class: 'board-body', fill: 'url(#wood)', stroke: 'url(#wood)', 'stroke-width': '1.7', 'stroke-linejoin': 'round' }, L.rot);
    el('polygon', { points: tri([1, 3, 5]) }, body); el('polygon', { points: tri([0, 2, 4]) }, body);
    const mask = el('mask', { id: 'boardMask', maskUnits: 'userSpaceOnUse' }, defs);
    el('rect', { x: '-20', y: '-20', width: '40', height: '40', fill: '#000' }, mask);
    const maskBody = el('g', { fill: '#fff', stroke: '#fff', 'stroke-width': '1.7', 'stroke-linejoin': 'round' }, mask);
    el('polygon', { points: tri([1, 3, 5]) }, maskBody); el('polygon', { points: tri([0, 2, 4]) }, maskBody);
    L.zones = el('g', { class: 'zones', mask: 'url(#boardMask)' }, L.rot); L.holes = el('g', {}, L.rot); L.zoneLine = el('g', {}, L.rot);
    L.ripples = el('g', { class: 'ripples' }, L.rot); L.trail = el('g', {}, L.rot); L.marbles = el('g', {}, L.rot);
    L.fx = el('g', {}, L.rot); L.marks = el('g', {}, L.rot); L.anim = el('g', {}, L.rot); L.hits = el('g', {}, L.rot);
    for (const k of E.CELLS) {
      const p = pos(k.id);
      el('circle', { cx: p.x, cy: p.y, r: 0.36, class: 'hole', id: 'h' + k.id }, L.holes);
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
  /* Full star-point fan: apex past the rounded tip, base along the neck and slightly widened so the board mask cuts the true outline. */
  function tipFillPoints(t) {
    const [apex, b1, b2] = E.TIP_CORNERS[t].map(pos);
    const len = Math.hypot(apex.x, apex.y) || 1;
    const ax = apex.x + (apex.x / len) * 1.3, ay = apex.y + (apex.y / len) * 1.3;
    const nx = b2.x - b1.x, ny = b2.y - b1.y, nl = Math.hypot(nx, ny) || 1;
    const ex = (nx / nl) * 1.05, ey = (ny / nl) * 1.05;
    return `${ax},${ay} ${b1.x - ex},${b1.y - ey} ${b2.x + ex},${b2.y + ey}`;
  }
  function addTargetMark(t, col, role) {
    const ap = pos(E.TIP_CELL[t]), len = Math.hypot(ap.x, ap.y) || 1;
    const g = el('g', { class: 'tmark' + (role === 'foreign' ? ' foreign' : ''), transform: `translate(${ap.x + (ap.x / len) * 0.88},${ap.y + (ap.y / len) * 0.88})` }, L.marks);
    g.style.opacity = role === 'foreign' ? 0.4 : 0.7;
    const inner = el('g', { class: 'tmark-up' }, g);
    inner.style.transform = `rotate(${-viewAngle}deg)`;
    el('circle', { r: 0.16, fill: '#15122acc', stroke: col, 'stroke-width': 0.045 }, inner);
    el('circle', { r: 0.06, fill: col }, inner);
    el('path', { d: 'M0,-0.16 L0,-0.42 L0.28,-0.29 Z', fill: col, stroke: '#fff', 'stroke-width': 0.03, 'stroke-linejoin': 'round' }, inner);
  }
  function paintZones() {
    if (!L.zones) return;
    L.zones.innerHTML = ''; L.zoneLine.innerHTML = ''; L.marks.innerHTML = '';
    const s = G.state;
    const startOf = Array(6).fill(-1), goalOf = Array(6).fill(-1);
    s.seats.forEach((tip, p) => { startOf[tip] = p; goalOf[(tip + 3) % 6] = p; });
    const myStart = s.seats[s.turn], myGoal = (myStart + 3) % 6;
    E.CELLS.forEach((k) => { const h = $('h' + k.id); h.removeAttribute('style'); h.setAttribute('class', 'hole'); });
    for (let t = 0; t < 6; t++) {
      const startP = startOf[t], goalP = goalOf[t];
      const isOff = startP < 0 && goalP < 0;
      const isMine = t === myStart || t === myGoal;
      const role = isOff ? 'off' : (isMine ? 'mine' : 'foreign');
      const fillOwner = startP >= 0 ? startP : goalP;
      const raw = isOff ? '#0c0a18' : COLORS[s.seats[fillOwner]].hex;
      const fillCol = isOff ? raw : shade(raw, -0.25);
      const fillOp = isOff ? 0.42 : (role === 'foreign' ? 0.12 : (startP >= 0 ? 0.20 : 0.26));
      const poly = el('polygon', { points: tipFillPoints(t), class: 'zone-fill ' + role }, L.zones);
      poly.style.fill = fillCol; poly.style.fillOpacity = fillOp;
      if (!isOff && t === myGoal && !reduceMotion()) poly.classList.add('zone-breathe');
      if (goalP >= 0) {
        const col = COLORS[s.seats[goalP]].hex;
        const line = el('polygon', { points: tipPoints(t, 0.12), class: 'zone-target ' + role }, L.zoneLine);
        line.style.stroke = col; if (role === 'foreign') line.style.opacity = 0.3;
        addTargetMark(t, col, role);
      } else if (startP >= 0) {
        const col = COLORS[s.seats[startP]].hex;
        const line = el('polygon', { points: tipPoints(t, 0.1), class: 'zone-start ' + role }, L.zoneLine);
        line.style.stroke = col; if (role === 'foreign') line.style.opacity = 0.2;
      }
      E.HOME[t].forEach((c) => {
        const h = $('h' + c);
        if (isOff) { h.setAttribute('class', 'hole off'); return; }
        const col = COLORS[s.seats[goalP >= 0 ? goalP : startP]].hex;
        h.setAttribute('class', 'hole home ' + role + (goalP >= 0 ? ' goal' : ' start'));
        h.style.stroke = col + (goalP >= 0 ? '66' : '44');
        h.style.fill = col + (goalP >= 0 ? '18' : '0d');
        if (role === 'foreign') h.style.opacity = '0.45';
      });
    }
  }
  const reduceMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function later(fn, ms) { return setTimeout(fn, ms); }
  const MOOD_CLS = ['happy','pleased','worried','determined','glare','sad','asleep','yawn','oi','celebrate','dance','nudge'];
  const MOUTH = {
    rest: 'M -0.07,0.13 Q 0,0.155 0.07,0.13',
    smile: 'M -0.11,0.11 Q 0,0.20 0.11,0.11',
    happy: 'M -0.13,0.09 Q 0,0.22 0.13,0.09',
    worried: 'M -0.10,0.17 Q 0,0.11 0.10,0.17',
    sad: 'M -0.11,0.18 Q 0,0.10 0.11,0.18',
    determined: 'M -0.08,0.145 Q 0,0.145 0.08,0.145',
  };
  const tempMood = new Map(); // cell -> { mood, until }
  let pointerBoard = null, lookRaf = 0;
  let idleTimer = 0, bored = false, nudgeTimer = 0;
  function busyFace(g) {
    return !g || !g.isConnected || g.classList.contains('hopping') || g.style.opacity === '0';
  }
  function clearMoodClasses(g) { MOOD_CLS.forEach((c) => g.classList.remove(c)); }
  function setMouth(g, kind) {
    const line = g.querySelector('.mouth-line'), open = g.querySelector('.mouth-open');
    if (!line) return;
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
    clearMoodClasses(g);
    if (mood && mood !== 'rest') g.classList.add(mood);
    const mouth = ({ happy:'happy', pleased:'smile', celebrate:'happy', worried:'worried', sad:'sad',
      determined:'determined', glare:'determined', asleep:'rest', yawn:'yawn', oi:'oh', dance:'happy' })[mood] || 'rest';
    setMouth(g, mouth);
  }
  function marbleByCell(c) { return L.marbles && L.marbles.querySelector(`[data-c="${c}"]`); }
  function eachLive(fn) { if (L.marbles) L.marbles.querySelectorAll('.marble').forEach(fn); }
  function setGlance(g, dx, dy, amt) {
    const looks = g.querySelectorAll('.look');
    const face = g.querySelector('.face');
    const len = Math.hypot(dx, dy);
    if (!len) {
      looks.forEach((n) => n.setAttribute('transform', 'translate(0,0)'));
      if (face) face.setAttribute('transform', 'translate(0,0)');
      return;
    }
    const ang = viewAngle * Math.PI / 180;
    const sx = (dx * Math.cos(ang) - dy * Math.sin(ang)) / len;
    const sy = (dx * Math.sin(ang) + dy * Math.cos(ang)) / len;
    const a = amt == null ? 0.12 : amt;
    looks.forEach((n) => n.setAttribute('transform', `translate(${sx * a},${sy * a})`));
    if (face) face.setAttribute('transform', `translate(${sx * a * 0.4},${sy * a * 0.4})`);
  }
  function glanceAt(g, x, y, amt) {
    const c = +g.dataset.c, a = pos(c);
    setGlance(g, x - a.x, y - a.y, amt);
  }
  function syncLooks() {
    if (!G || !L.marbles || bored) return;
    const selCell = sel;
    eachLive((g) => {
      if (busyFace(g) || g.classList.contains('asleep') || g.dataset.holdGlance === '1') return;
      const c = +g.dataset.c;
      if (selCell != null && c === selCell && targets.length) {
        const dest = targets[Math.floor(Date.now() / 1000) % targets.length];
        const b = pos(dest);
        glanceAt(g, b.x, b.y, 0.15);
      } else if (selCell != null && c !== selCell && E.DIST[c][selCell] <= 2) {
        const b = pos(selCell);
        glanceAt(g, b.x, b.y, 0.13);
      } else if (pointerBoard) {
        const a = pos(c), d = Math.hypot(pointerBoard.x - a.x, pointerBoard.y - a.y);
        if (d > 0.2 && d <= 3.1) glanceAt(g, pointerBoard.x, pointerBoard.y, 0.09);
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
        setFace(g, p === s.winner ? 'dance' : 'sad');
        const blob = g.querySelector('.blob');
        if (blob && p === s.winner && !reduceMotion()) blob.style.animationDelay = ((c % 7) * 0.07) + 's';
        return;
      }
      if (bored) return;
      const live = tempMood.get(c);
      if (live) { setFace(g, live.mood); return; }
      if (p === s.turn && s.winner === -1) setFace(g, 'determined');
      else setFace(g, 'rest');
    });
    syncLooks();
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
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = src.clientX; pt.y = src.clientY;
    const p = pt.matrixTransform(ctm.inverse());
    const a = -viewAngle * Math.PI / 180;
    return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) };
  }
  function onPointerMove(ev) {
    if (!G || $('game').hidden || bored) return;
    pointerBoard = eventToBoard(ev);
    if (!lookRaf) lookRaf = requestAnimationFrame(() => { lookRaf = 0; syncLooks(); });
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
  function scheduleJiggle(g) {
    if (reduceMotion()) return;
    later(() => {
      if (!g.isConnected) return;
      if (busyFace(g) || g.classList.contains('flinch') || g.classList.contains('tremble') || g.classList.contains('asleep') || g.classList.contains('dance') || g.classList.contains('picked') || bored) {
        scheduleJiggle(g); return;
      }
      g.classList.add('jiggle');
      later(() => { g.classList.remove('jiggle'); scheduleJiggle(g); }, 620);
    }, 6000 + Math.random() * 9000);
  }
  function scheduleBlink(g) {
    if (reduceMotion()) return;
    later(() => {
      if (!g.isConnected) return;
      if (!busyFace(g) && !g.classList.contains('asleep') && !bored) {
        g.classList.add('blink');
        later(() => g.classList.remove('blink'), 280);
      }
      scheduleBlink(g);
    }, 2800 + Math.random() * 6000);
  }
  function marbleEl(tip, x, y, live) {
    const g = el('g', { class: 'marble', transform: `translate(${x},${y})`, filter: 'url(#shadow)' });
    const inner = el('g', { class: 'inner' }, g); // counter-rotated so eyes and shine stay upright
    inner.style.transform = `rotate(${-viewAngle}deg)`;
    const blob = el('g', { class: 'blob' }, inner);
    el('circle', { r: 0.42, class: 'blob-shape', fill: `url(#g${tip})`, stroke: shade(COLORS[tip].hex, -0.55), 'stroke-width': 0.035 }, blob);
    el('ellipse', { cx: 0.05, cy: 0.18, rx: 0.22, ry: 0.12, class: 'blob-shade' }, blob);
    el('ellipse', { cx: -0.14, cy: -0.16, rx: 0.13, ry: 0.08, class: 'hl', transform: 'rotate(-32 -0.14 -0.16)' }, blob);
    el('ellipse', { cx: -0.04, cy: -0.23, rx: 0.05, ry: 0.03, class: 'hl2' }, blob);
    const face = el('g', { class: 'face' }, blob);
    el('ellipse', { class: 'blush', cx: -0.2, cy: 0.1, rx: 0.08, ry: 0.05 }, face);
    el('ellipse', { class: 'blush', cx: 0.2, cy: 0.1, rx: 0.08, ry: 0.05 }, face);
    const addEye = (cx, cy) => {
      const eg = el('g', { class: 'eye', transform: `translate(${cx},${cy})` }, face);
      const look = el('g', { class: 'look' }, eg);
      el('ellipse', { class: 'eye-dot', rx: 0.058, ry: 0.058 }, look);
      el('path', { class: 'eye-arc', d: 'M -0.075,0.028 Q 0,-0.06 0.075,0.028' }, look);
      el('path', { class: 'eye-line', d: 'M -0.08,0 L 0.08,0' }, look);
    };
    addEye(-0.13, -0.05); addEye(0.13, -0.05);
    el('path', { class: 'mouth-line', d: MOUTH.rest }, face);
    el('ellipse', { class: 'mouth-open', cx: 0, cy: 0.155, rx: 0.045, ry: 0.05 }, face);
    if (live !== false) { scheduleJiggle(g); scheduleBlink(g); }
    return g;
  }
  function renderMarbles() {
    L.marbles.innerHTML = '';
    const s = G.state;
    for (let p = 0; p < s.n; p++) s.marbles[p].forEach((c) => {
      const q = pos(c), g = marbleEl(s.seats[p], q.x, q.y, true);
      g.dataset.c = c; g.dataset.p = p; g.dataset.tip = s.seats[p];
      if (c === sel) g.classList.add('picked');
      L.marbles.appendChild(g);
    });
    applyMoods();
  }
  function renderFx() {
    L.fx.innerHTML = ''; L.trail.innerHTML = '';
    const s = G.state;
    if (lastMove && lastMove.path) {
      const col = COLORS[s.seats[lastMove.p]].hex;
      const pts = lastMove.path.map((c) => { const q = pos(c); return q.x + ',' + q.y; }).join(' ');
      el('polyline', { points: pts, class: 'trail', stroke: col }, L.trail);
      const a = pos(lastMove.path[0]); el('circle', { cx: a.x, cy: a.y, r: 0.4, class: 'lastring', stroke: col }, L.trail);
    }
    if (hintMv) for (const c of [hintMv.from, hintMv.to]) { const q = pos(c); el('circle', { cx: q.x, cy: q.y, r: 0.5, class: 'hintring' }, L.fx); }
    L.marbles.querySelectorAll('.marble').forEach((g) => g.classList.toggle('picked', +g.dataset.c === sel));
    syncLooks();
    if (sel !== null) {
      tickPickLook();
      const col = COLORS[s.seats[s.turn]].hex, q = pos(sel);
      el('circle', { cx: q.x, cy: q.y, r: 0.56, class: 'sel' }, L.fx);
      for (const t of targets) {
        const p = pos(t);
        el('circle', { cx: p.x, cy: p.y, r: 0.2, fill: col, class: 'tgt' }, L.fx);
        el('circle', { cx: p.x, cy: p.y, r: 0.38, stroke: col, class: 'tgtring' }, L.fx);
      }
    }
    // pointer cursor only where useful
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
    const pl = $('players'); pl.innerHTML = '';
    for (let p = 0; p < s.n; p++) {
      const c = COLORS[s.seats[p]], d = document.createElement('div');
      d.className = 'pl' + (p === s.turn && s.winner === -1 ? ' on' : '');
      d.style.setProperty('--c', c.hex);
      const kind = isHuman(p) ? '' : ` \u00b7 ${cap(G.cfg.seats[p].level)} CPU`;
      d.innerHTML = `<span class="d" style="background:${c.hex}"></span><span>${c.name}${kind}</span><span class="cnt">${E.inGoalCount(s, p)}/10</span>`;
      pl.appendChild(d);
    }
    const anyHuman = humanCount() > 0;
    $('undoBtn').hidden = !anyHuman; $('hintBtn').hidden = !anyHuman;
    $('undoBtn').disabled = busy || !G.hist.some((h) => h.human);
    $('hintBtn').disabled = !canAct();
    renderFx();
    applyMoods();
  }

  function startGame(c, moves) {
    cancelAI();
    G = { cfg: JSON.parse(JSON.stringify(c)), state: E.newGame(c.n), hist: [], mem: Array.from({ length: c.n }, () => []) };
    for (const [f, t] of moves) { const rec = E.applyMove(G.state, f, t); rec.human = isHuman(rec.p); G.hist.push(rec); }
    sel = null; targets = []; hintMv = null; busy = false; lastMove = null; viewTip = -1;
    tempMood.clear(); bored = false; pointerBoard = null; clearTimeout(idleTimer); clearTimeout(nudgeTimer); clearTimeout(pickLookTimer);
    $('menu').hidden = true; $('game').hidden = false; $('win').hidden = true;
    buildBoard(); paintZones();
    // first orientation without animation
    L.rot.style.transition = 'none'; viewAngle = 0; updateView(true); void L.rot.getBoundingClientRect(); L.rot.style.transition = '';
    renderMarbles(); updateUI(); save(); nextTurn();
  }
  function save() {
    if (!G) return;
    if (G.state.winner !== -1 || !G.hist.length) drop('cc.save');
    else store('cc.save', { cfg: G.cfg, moves: G.hist.map((h) => [h.from, h.to]) });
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
      aiTimer = setTimeout(() => {
        if (my !== gen) return;
        const p = s.turn;
        const mv = AI.chooseMove(s, G.cfg.seats[p].level, G.mem[p]);
        if (!mv) { E.advanceTurn(s); nextTurn(); return; }
        doMove(mv.from, mv.to);
      }, delay);
    }
  }

  function onCell(c) {
    pokeIdle();
    if (!canAct()) return;
    const s = G.state;
    hintMv = null;
    if (sel !== null && targets.includes(c)) { const f = sel; sel = null; targets = []; doMove(f, c); return; }
    if (s.board[c] === s.turn && c !== sel) {
      sel = c; targets = E.targets(s.board, c, [], E.landingMask(s, s.turn)); sfx.select();
      if (!targets.length) toast('That marble is blocked in right now');
    } else {
      if (sel !== null && s.board[c] === -1 && E.CELL_TIP[c] >= 0 && !E.canLand(s, s.turn, c)) {
        toast('You can only land in your start, your target, or the centre');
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
  function shudder(cell, kind) {
    const m = marbleByCell(cell);
    if (!m || busyFace(m)) return;
    m.classList.remove('flinch', 'tremble', 'oi');
    void m.getBoundingClientRect();
    m.classList.add(kind);
    setTimeout(() => m.classList.remove('flinch', 'tremble', 'oi'), 420);
  }
  function hopOi(cell, hopperEnd) {
    const m = marbleByCell(cell);
    if (!m || busyFace(m) || reduceMotion()) { shudder(cell, 'flinch'); return; }
    m.classList.remove('flinch', 'tremble');
    void m.getBoundingClientRect();
    setFace(m, 'oi');
    sfx.oi(+m.dataset.tip || 0);
    later(() => {
      if (!m.isConnected) return;
      m.classList.remove('oi');
      if (Math.random() < 0.55 && hopperEnd != null) {
        m.dataset.holdGlance = '1';
        setFace(m, 'glare');
        const a = pos(+m.dataset.c), b = pos(hopperEnd);
        setGlance(m, b.x - a.x, b.y - a.y, 0.14);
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
      if (n >= 0 && n !== jumper && G && G.state.board[n] >= 0) shudder(n, 'tremble');
    }
  }
  function pulseHole(cell, tip, kind) {
    if (reduceMotion() || !L.ripples) return;
    const p = pos(cell), col = COLORS[tip].hex;
    const g = el('g', { class: 'ripple', transform: `translate(${p.x},${p.y})` }, L.ripples);
    if (kind === 'neigh') {
      el('circle', { r: 0.34, class: 'hole-ripple', fill: col, stroke: col }, g);
    } else {
      el('circle', { r: 0.36, class: 'hole-glow', fill: col, stroke: col }, g);
      el('circle', { r: 0.36, class: 'hole-ring', stroke: col }, g);
    }
    later(() => { if (g.parentNode) g.parentNode.removeChild(g); }, 950);
  }
  function flashLanding(cell, tip) {
    pulseHole(cell, tip, 'land');
    for (let d = 0; d < 6; d++) {
      const n = E.NEIGH[cell * 6 + d];
      if (n >= 0) later(() => pulseHole(n, tip, 'neigh'), 70);
    }
  }
  function animate(path, tip) {
    return new Promise((resolve) => {
      const src = L.marbles.querySelector(`[data-c="${path[0]}"]`);
      if (src) src.style.opacity = 0;
      const p0 = pos(path[0]), g = marbleEl(tip, p0.x, p0.y, false);
      g.classList.add('hopping');
      L.anim.appendChild(g);
      const hop = path.length > 2 || Math.abs(pos(path[1]).x - p0.x) + Math.abs(pos(path[1]).y - p0.y) > 1.2;
      const segDur = hop ? 320 : 240, total = segDur * (path.length - 1), t0 = performance.now();
      let lastSeg = -1;
      if (reduceMotion()) { resolve(); L.anim.innerHTML = ''; return; }
      for (let i = 0; i < path.length - 1; i++) {
        if (hop) {
          const over = midCell(path[i], path[i + 1]);
          if (over != null) setTimeout(() => hopOi(over, path[path.length - 1]), i * segDur + segDur * 0.35);
        }
        setTimeout(() => { trembleAdj(path[i + 1], path[0]); flashLanding(path[i + 1], tip); }, i * segDur + segDur * 0.92);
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
        setGlance(g, b.x - a.x, b.y - a.y, 0.13);
        g.setAttribute('transform', `translate(${x},${y - lift * 0.48}) scale(${sx},${sy})`);
        if (t < 1) requestAnimationFrame(frame);
        else {
          sfx.land();
          setGlance(g, 0, 0);
          const end = pos(path[path.length - 1]);
          g.setAttribute('transform', `translate(${end.x},${end.y})`);
          g.classList.remove('hopping');
          g.classList.add('land-jiggle');
          if (path.length >= 3) setFace(g, 'pleased');
          later(() => { L.anim.innerHTML = ''; resolve(); }, 360);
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
    renderMarbles(); save(); pokeIdle();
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
    else if (e.key === 'Escape') { sel = null; targets = []; hintMv = null; renderFx(); }
  });

  // ---------------- win / toast ----------------
  function showWin() {
    const s = G.state, w = s.winner;
    const solo = humanCount() === 1;
    $('winTitle').textContent = solo ? (isHuman(w) ? 'You win! \u{1F389}' : `${pname(w)} (Computer) wins`) : `${pname(w)} wins! \u{1F389}`;
    $('winText').textContent = `${pname(w)} filled the target triangle in ${Math.ceil(s.plies / s.n)} move${Math.ceil(s.plies / s.n) === 1 ? '' : 's'}.`;
    const cf = $('confetti'); cf.innerHTML = '';
    if (!solo || isHuman(w)) for (let i = 0; i < 70; i++) {
      const d = document.createElement('i');
      d.style.left = Math.random() * 100 + '%'; d.style.background = COLORS[i % 6].hex;
      d.style.animationDuration = 2.5 + Math.random() * 2.5 + 's'; d.style.animationDelay = Math.random() * 1.2 + 's';
      cf.appendChild(d);
    }
    $('win').hidden = false; sfx.win(); drop('cc.save');
    bored = false; clearTimeout(idleTimer); clearTimeout(nudgeTimer);
    applyMoods();
    sfx.yay(s.seats[w]);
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
    if (sv && sv.moves && sv.moves.length) startGame(sv.cfg, sv.moves);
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
    pokeIdle, forceBored: goBored, wake: wakeUp, applyMoods, get bored() { return bored; }, setTempMood, syncLooks, flashLanding, renderMarbles }; // handy for tests
})();
