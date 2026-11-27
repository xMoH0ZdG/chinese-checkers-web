/* Chinese Checkers rules engine - pure logic, no DOM. Works in browser (global CCEngine) and node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CCEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- Geometry: cube coordinates (x+y+z=0). Star = union of two big triangles. ----
  const DIRS = [[1, -1, 0], [1, 0, -1], [0, 1, -1], [-1, 1, 0], [-1, 0, 1], [0, -1, 1]]; // d and d+3 are opposite
  const CELLS = [];
  const INDEX = new Map();
  const key = (x, y, z) => x + ',' + y + ',' + z;
  for (let z = -8; z <= 8; z++) {
    for (let x = -8; x <= 8; x++) {
      const y = -x - z;
      if (y < -8 || y > 8) continue;
      const inA = x >= -4 && y >= -4 && z >= -4;
      const inB = x <= 4 && y <= 4 && z <= 4;
      if (inA || inB) {
        INDEX.set(key(x, y, z), CELLS.length);
        CELLS.push({ id: CELLS.length, x, y, z });
      }
    }
  }
  const N = CELLS.length; // 121
  const NEIGH = new Int16Array(N * 6).fill(-1);
  const JUMP = new Int16Array(N * 6).fill(-1);
  CELLS.forEach((c) => {
    for (let d = 0; d < 6; d++) {
      const a = INDEX.get(key(c.x + DIRS[d][0], c.y + DIRS[d][1], c.z + DIRS[d][2]));
      const b = INDEX.get(key(c.x + 2 * DIRS[d][0], c.y + 2 * DIRS[d][1], c.z + 2 * DIRS[d][2]));
      if (a !== undefined) NEIGH[c.id * 6 + d] = a;
      if (b !== undefined && a !== undefined) JUMP[c.id * 6 + d] = b;
    }
  });
  const hexDist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
  const DIST = [];
  for (let i = 0; i < N; i++) {
    const row = new Uint8Array(N);
    for (let j = 0; j < N; j++) row[j] = hexDist(CELLS[i], CELLS[j]);
    DIST.push(row);
  }

  // Six corner triangles ("tips"), numbered clockwise from the top as drawn: 0 top, 1 upper-right,
  // 2 lower-right, 3 bottom, 4 lower-left, 5 upper-left. Tip t is opposite tip (t+3)%6.
  const TIP_TEST = [
    (c) => c.z <= -5, (c) => c.x >= 5, (c) => c.y <= -5,
    (c) => c.z >= 5, (c) => c.x <= -5, (c) => c.y >= 5,
  ];
  const HOME = TIP_TEST.map((f) => CELLS.filter(f).map((c) => c.id));
  const TIP_CELL = HOME.map((ids) => ids.reduce((best, id) => (DIST[id][INDEX.get(key(0, 0, 0))] > DIST[best][INDEX.get(key(0, 0, 0))] ? id : best), ids[0]));
  const IN_TIP = HOME.map((ids) => { const a = new Uint8Array(N); ids.forEach((i) => (a[i] = 1)); return a; });
  const CELL_TIP = new Int8Array(N).fill(-1);
  HOME.forEach((ids, t) => ids.forEach((i) => { CELL_TIP[i] = t; }));
  // Three corners of each tip triangle: apex, then the two base corners (farthest apart among cells 3 steps from the apex).
  const TIP_CORNERS = HOME.map((ids, t) => {
    const apex = TIP_CELL[t];
    const base = ids.filter((i) => DIST[apex][i] === 3);
    let a = base[0], b = base[1], best = -1;
    for (const i of base) for (const j of base) if (DIST[i][j] > best) { best = DIST[i][j]; a = i; b = j; }
    return [apex, a, b];
  });
  // DIST_TO_TIP[t][cell]: hex distance from cell to the apex of triangle t
  const DIST_TO_TIP = TIP_CELL.map((tc) => DIST[tc]);

  // Which corner triangles each player-count uses, in turn order (clockwise starting from the bottom).
  const SEATS_BY_COUNT = { 2: [3, 0], 3: [3, 5, 1], 4: [3, 4, 0, 1], 6: [3, 4, 5, 0, 1, 2] };
  const COLORS = [
    { name: 'Red', hex: '#ef4444' }, { name: 'Yellow', hex: '#facc15' }, { name: 'Green', hex: '#22c55e' },
    { name: 'Blue', hex: '#3b82f6' }, { name: 'Purple', hex: '#a855f7' }, { name: 'Orange', hex: '#fb923c' },
  ]; // indexed by tip

  // ---- State ----
  function newGame(numPlayers) {
    const seats = SEATS_BY_COUNT[numPlayers];
    if (!seats) throw new Error('Unsupported player count ' + numPlayers);
    const board = new Int8Array(N).fill(-1);
    const marbles = seats.map(() => []);
    seats.forEach((tip, p) => HOME[tip].forEach((c) => { board[c] = p; marbles[p].push(c); }));
    return { n: numPlayers, seats: seats.slice(), board, marbles, turn: 0, winner: -1, plies: 0 };
  }
  const goalTip = (s, p) => (s.seats[p] + 3) % 6;
  const goalCells = (s, p) => HOME[goalTip(s, p)];

  // A player may only *finish* a move in the centre, their own start triangle, or their own target.
  // Unused corners and other players' exclusive zones are off-limits. Hop *through* an off-limits
  // hole is allowed; stopping there is not. In 2- and 6-player games an opponent's start is your
  // target, so it is legal to land there.
  function landingMask(s, p) {
    const allow = new Uint8Array(N);
    const start = s.seats[p], goal = (start + 3) % 6;
    for (let i = 0; i < N; i++) {
      const t = CELL_TIP[i];
      if (t < 0 || t === start || t === goal) allow[i] = 1;
    }
    return allow;
  }
  const canLand = (s, p, c) => landingMask(s, p)[c] === 1;

  // Destinations for the marble on cell c (steps + hop chains). Returns array of cell ids.
  // Optional mask (from landingMask) filters where the move may *stop*; hops may still travel through.
  // PARENT holds hop-chain predecessors, valid until the next call.
  const PARENT = new Int16Array(N);
  const SEEN = new Uint8Array(N);
  const STACK = new Int16Array(N);
  function targets(board, c, out, mask) {
    out = out || [];
    out.length = 0;
    SEEN.fill(0);
    const offer = (cell) => { if ((!mask || mask[cell]) && SEEN[cell] !== 2) { SEEN[cell] = 2; out.push(cell); } };
    // single steps
    for (let d = 0; d < 6; d++) {
      const n = NEIGH[c * 6 + d];
      if (n >= 0 && board[n] === -1) offer(n);
    }
    // hop chains (the moving marble's start hole counts as empty while it travels)
    const owner = board[c];
    board[c] = -1;
    const hopSeen = new Uint8Array(N);
    hopSeen[c] = 1;
    PARENT[c] = -1;
    let sp = 0;
    STACK[sp++] = c;
    while (sp > 0) {
      const cur = STACK[--sp];
      for (let d = 0; d < 6; d++) {
        const over = NEIGH[cur * 6 + d];
        if (over < 0 || board[over] === -1) continue;
        const land = JUMP[cur * 6 + d];
        if (land < 0 || board[land] !== -1 || hopSeen[land]) continue;
        hopSeen[land] = 1;
        PARENT[land] = cur;
        STACK[sp++] = land;
        offer(land);
      }
    }
    board[c] = owner;
    return out;
  }
  // Path (list of cell ids from start to dest) for the animation. Prefers a plain step, else the fewest-hop chain.
  function pathTo(board, from, to) {
    for (let d = 0; d < 6; d++) if (NEIGH[from * 6 + d] === to && board[to] === -1) return [from, to];
    // BFS for fewest hops
    const owner = board[from];
    board[from] = -1;
    const prev = new Map([[from, -1]]);
    const q = [from];
    while (q.length && !prev.has(to)) {
      const cur = q.shift();
      for (let d = 0; d < 6; d++) {
        const over = NEIGH[cur * 6 + d];
        if (over < 0 || board[over] === -1) continue;
        const land = JUMP[cur * 6 + d];
        if (land < 0 || board[land] !== -1 || prev.has(land)) continue;
        prev.set(land, cur);
        q.push(land);
      }
    }
    board[from] = owner;
    if (!prev.has(to)) return null;
    const path = [];
    for (let c = to; c !== -1; c = prev.get(c)) path.push(c);
    return path.reverse();
  }

  function allMoves(s, p) {
    const res = [], tmp = [], mask = landingMask(s, p);
    for (const from of s.marbles[p]) {
      targets(s.board, from, tmp, mask);
      for (const to of tmp) res.push({ from, to });
    }
    return res;
  }
  function hasAnyMove(s, p) {
    const tmp = [], mask = landingMask(s, p);
    for (const from of s.marbles[p]) { targets(s.board, from, tmp, mask); if (tmp.length) return true; }
    return false;
  }
  function isLegal(s, p, from, to) {
    if (s.board[from] !== p || s.board[to] !== -1) return false;
    return targets(s.board, from, undefined, landingMask(s, p)).includes(to);
  }

  // Win rule: all ten holes of the target triangle are filled and at least one of them is the player's own marble.
  // (Standard ruling for the blocking edge case: an opponent marble that sits in your target triangle counts as
  // "filled", so it cannot stop you winning.)
  function hasWon(s, p) {
    const g = goalCells(s, p);
    let own = 0;
    for (let i = 0; i < g.length; i++) {
      const v = s.board[g[i]];
      if (v === -1) return false;
      if (v === p) own++;
    }
    return own > 0;
  }

  // Move a marble without touching the turn (used by AI search).
  function shift(s, p, from, to) {
    s.board[to] = p; s.board[from] = -1;
    const m = s.marbles[p];
    m[m.indexOf(from)] = to;
  }

  // Play a full move: validates nothing, updates win/turn. Returns a record usable by undoMove.
  function applyMove(s, from, to) {
    const p = s.turn;
    const rec = { from, to, p, turnBefore: s.turn, winnerBefore: s.winner };
    shift(s, p, from, to);
    s.plies++;
    if (hasWon(s, p)) { s.winner = p; return rec; }
    advanceTurn(s);
    return rec;
  }
  function advanceTurn(s) {
    for (let i = 1; i <= s.n; i++) {
      const p = (s.turn + i) % s.n;
      if (hasAnyMove(s, p)) { s.turn = p; return; }
    }
    s.winner = -2; // nobody can move at all (practically unreachable)
  }
  function undoMove(s, rec) {
    shift(s, rec.p, rec.to, rec.from);
    s.turn = rec.turnBefore; s.winner = rec.winnerBefore; s.plies--;
  }
  function cloneState(s) {
    return { n: s.n, seats: s.seats.slice(), board: s.board.slice(), marbles: s.marbles.map((m) => m.slice()), turn: s.turn, winner: s.winner, plies: s.plies };
  }
  function inGoalCount(s, p) {
    const t = IN_TIP[goalTip(s, p)];
    return s.marbles[p].reduce((a, c) => a + t[c], 0);
  }

  return {
    DIRS, CELLS, INDEX, N, NEIGH, JUMP, DIST, HOME, TIP_CELL, TIP_CORNERS, IN_TIP, CELL_TIP, DIST_TO_TIP, SEATS_BY_COUNT, COLORS,
    newGame, goalTip, goalCells, landingMask, canLand, targets, pathTo, allMoves, hasAnyMove, isLegal, hasWon, shift,
    applyMove, undoMove, advanceTurn, cloneState, inGoalCount,
  };
});
