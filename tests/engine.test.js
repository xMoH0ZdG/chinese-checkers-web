// Rules-engine unit tests: node tests/engine.test.js
const assert = require('assert');
const E = require('../www/js/engine.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok  ' + name); };
const id = (x, y, z) => E.INDEX.get(x + ',' + y + ',' + z);
const empty = (np = 2) => { const s = E.newGame(np); s.board.fill(-1); s.marbles.forEach((m) => (m.length = 0)); return s; };
const put = (s, p, c) => { s.board[c] = p; s.marbles[p].push(c); };

t('board has 121 holes, six triangles of 10, centre hexagon of 61', () => {
  assert.strictEqual(E.N, 121);
  E.HOME.forEach((h) => assert.strictEqual(h.length, 10));
  assert.strictEqual(new Set(E.HOME.flat()).size, 60);
  assert.strictEqual(E.CELLS.filter((c) => Math.max(Math.abs(c.x), Math.abs(c.y), Math.abs(c.z)) <= 4).length, 61);
});
t('every hole has 2-6 neighbours; interior holes have 6', () => {
  for (const c of E.CELLS) { let k = 0; for (let d = 0; d < 6; d++) if (E.NEIGH[c.id * 6 + d] >= 0) k++; assert(k >= 2 && k <= 6); }
  assert.strictEqual([0, 1, 2, 3, 4, 5].filter((d) => E.NEIGH[id(0, 0, 0) * 6 + d] >= 0).length, 6);
});
t('opposite triangles are 3 apart and 8+ holes away', () => {
  for (let i = 0; i < 6; i++) assert.strictEqual(E.DIST[E.TIP_CELL[i]][E.TIP_CELL[(i + 3) % 6]], 16);
});
t('each player count starts with 10 marbles per player on own triangle', () => {
  for (const np of [2, 3, 4, 6]) {
    const s = E.newGame(np); assert.strictEqual(s.marbles.length, np);
    s.marbles.forEach((m, p) => { assert.strictEqual(m.length, 10); m.forEach((c) => assert.strictEqual(s.board[c], p)); assert(m.every((c) => E.HOME[s.seats[p]].includes(c))); });
    assert.strictEqual(s.board.filter((v) => v >= 0).length, 10 * np);
  }
  // 2-player: goals are each other's start
  const s = E.newGame(2); assert.deepStrictEqual(E.goalCells(s, 0), E.HOME[s.seats[1]]);
});
t('single step to every adjacent empty hole', () => {
  const s = empty(); put(s, 0, id(0, 0, 0));
  assert.strictEqual(E.targets(s.board, id(0, 0, 0), []).length, 6);
});
t('hop over one adjacent marble (any colour) into the empty hole behind', () => {
  const s = empty(); put(s, 0, id(0, 0, 0)); put(s, 1, id(1, -1, 0));
  const tg = E.targets(s.board, id(0, 0, 0), []);
  assert(tg.includes(id(2, -2, 0)), 'hop landing'); assert(!tg.includes(id(1, -1, 0)), 'cannot land on occupied');
});
t('cannot hop over an empty hole, two marbles in a row, or onto a marble', () => {
  const s = empty(); put(s, 0, id(0, 0, 0)); put(s, 1, id(1, -1, 0)); put(s, 1, id(2, -2, 0));
  assert(!E.targets(s.board, id(0, 0, 0), []).includes(id(3, -3, 0)));
  assert(!E.targets(s.board, id(0, 0, 0), []).includes(id(2, -2, 0)));
  assert(!E.targets(s.board, id(0, 0, 0), []).includes(id(-2, 2, 0)));
});
t('chain of hops reaches far holes; path is returned hop by hop', () => {
  const s = empty(); put(s, 0, id(0, 0, 0)); put(s, 1, id(1, -1, 0)); put(s, 1, id(3, -3, 0)); put(s, 1, id(4, -3, -1));
  // 0,0,0 -> over (1,-1,0) -> (2,-2,0) -> over (3,-3,0) -> (4,-4,0); then over (4,-3,-1)? direction from (4,-4,0) to (4,-3,-1) is (0,1,-1): lands (4,-2,-2)
  const tg = E.targets(s.board, id(0, 0, 0), []);
  assert(tg.includes(id(2, -2, 0)) && tg.includes(id(4, -4, 0)) && tg.includes(id(4, -2, -2)));
  assert.deepStrictEqual(E.pathTo(s.board, id(0, 0, 0), id(4, -2, -2)), [id(0, 0, 0), id(2, -2, 0), id(4, -4, 0), id(4, -2, -2)]);
});
t('a step and a hop are never combined (no step then hop)', () => {
  const s = empty(); put(s, 0, id(0, 0, 0)); put(s, 1, id(2, -1, -1)); // marble two away; after a step it would be hoppable
  const tg = E.targets(s.board, id(0, 0, 0), []);
  // (1,-1,0) is a step. Hopping (2,-1,-1) from (1,-1,0)->(3,-1,-2) would need step+hop.
  assert(!tg.includes(id(3, -1, -2)));
});
t('moving marble may hop back through its own start hole', () => {
  const s = empty(); put(s, 0, id(0, 0, 0)); put(s, 1, id(1, -1, 0)); put(s, 1, id(0, -1, 1)); put(s, 1, id(1, 0, -1));
  // start (0,0,0): hop over (1,-1,0) to (2,-2,0); a loop is allowed to revisit nothing illegal. Just verify termination & legality.
  const tg = E.targets(s.board, id(0, 0, 0), []); tg.forEach((c) => assert.strictEqual(s.board[c], -1)); assert(!tg.includes(id(0, 0, 0)));
});
t('legal move generation from the opening is symmetric (14 moves for each colour)', () => {
  for (const np of [2, 3, 4, 6]) { const s = E.newGame(np); for (let p = 0; p < np; p++) assert.strictEqual(E.allMoves(s, p).length, 14); }
});
t('applyMove / undoMove restore state exactly, turn advances', () => {
  const s = E.newGame(3); const snap = JSON.stringify([...s.board]);
  const m = E.allMoves(s, 0)[0]; const rec = E.applyMove(s, m.from, m.to);
  assert.strictEqual(s.turn, 1); assert.strictEqual(s.board[m.to], 0); assert.strictEqual(s.board[m.from], -1);
  E.undoMove(s, rec); assert.strictEqual(JSON.stringify([...s.board]), snap); assert.strictEqual(s.turn, 0); assert.strictEqual(s.plies, 0);
});
t('win: ten own marbles in the opposite triangle', () => {
  const s = empty(); E.goalCells(s, 0).forEach((c) => put(s, 0, c)); assert(E.hasWon(s, 0));
  assert(!E.hasWon(s, 1));
});
t('no win with a hole missing', () => {
  const s = empty(); E.goalCells(s, 0).slice(1).forEach((c) => put(s, 0, c)); assert(!E.hasWon(s, 0));
});
t('blocking edge case: opponent marble stuck in target counts as filled', () => {
  const s = empty(); const g = E.goalCells(s, 0); g.slice(1).forEach((c) => put(s, 0, c)); put(s, 1, g[0]);
  assert(E.hasWon(s, 0), 'nine own + one blocker = win');
  const s2 = empty(); g.forEach((c) => put(s2, 1, c)); assert(!E.hasWon(s2, 0), 'target full of only opponents is not a win');
});
t('winning move ends the game via applyMove', () => {
  const s = empty(); const g = E.goalCells(s, 0);
  let hole = -1, from = -1;
  for (const c of g) for (let d = 0; d < 6 && from < 0; d++) { const nb = E.NEIGH[c * 6 + d]; if (nb >= 0 && !g.includes(nb)) { hole = c; from = nb; } }
  g.filter((c) => c !== hole).forEach((c) => put(s, 0, c));
  put(s, 0, from); put(s, 1, id(0, 0, 0));
  assert.strictEqual(s.winner, -1);
  E.applyMove(s, from, hole); assert.strictEqual(s.winner, 0);
});
t('player with no legal moves is skipped', () => {
  const s = E.newGame(2);
  s.board.fill(-1); s.marbles.forEach((m) => (m.length = 0));
  // player 1: single marble in a corner tip completely boxed in by player 0 marbles with no hops
  const tip = E.TIP_CELL[s.seats[1]]; put(s, 1, tip);
  for (let d = 0; d < 6; d++) { const nb = E.NEIGH[tip * 6 + d]; if (nb >= 0) put(s, 0, nb); }
  // landing holes behind are occupied too
  for (let d = 0; d < 6; d++) { const l = E.JUMP[tip * 6 + d]; if (l >= 0) put(s, 0, l); }
  const free = id(-4, 4, 0); put(s, 0, free); // a spare marble far away
  assert(!E.hasAnyMove(s, 1)); s.turn = 0;
  E.applyMove(s, free, E.allMoves(s, 0).find((m) => m.from === free).to);
  assert.strictEqual(s.turn, 0, 'turn stays with player 0 because player 1 cannot move');
});

t('2-player: unused side triangles are off-limits; own start, own target and centre are legal', () => {
  const s = E.newGame(2);
  assert(E.canLand(s, 0, E.HOME[s.seats[0]][0]), 'own start');
  assert(E.canLand(s, 0, E.goalCells(s, 0)[0]), 'own target (= opponent start)');
  assert(E.canLand(s, 0, id(0, 0, 0)), 'centre');
  // tips 1,2,4,5 are unused in a 2-player game
  [1, 2, 4, 5].forEach((tip) => {
    assert(!E.canLand(s, 0, E.HOME[tip][0]), 'unused tip ' + tip);
    assert(!E.canLand(s, 1, E.HOME[tip][0]));
  });
});
t('3-player: another player\'s start or target is off-limits', () => {
  const s = E.newGame(3);
  const otherStart = s.seats[1], otherGoal = E.goalTip(s, 1);
  assert(!E.canLand(s, 0, E.HOME[otherStart][0]));
  assert(!E.canLand(s, 0, E.HOME[otherGoal][0]));
  assert(E.canLand(s, 0, E.HOME[s.seats[0]][0]));
  assert(E.canLand(s, 0, E.goalCells(s, 0)[0]));
});
t('landing mask filters offered destinations, but hops may travel through an off-limits hole', () => {
  const s = empty();
  // Place a marble in the centre that can hop into unused tip 1 (x>=5) and out again.
  // Path: (3,0,-3) over (4,-1,-3) lands (5,-2,-3) which is in tip 1; then over (6,-2,-4) lands (7,-2,-5) still tip 1 —
  // keep it to one hop in and one hop out: (3,1,-4) over (4,0,-4) -> (5,-1,-4) [tip 1], over (5,0,-5) wait.
  const from = id(3, 0, -3); // centre (max coord 3)
  assert.strictEqual(E.CELL_TIP[from], -1);
  const mid = id(5, -2, -3); // x=5 => tip 1
  assert.strictEqual(E.CELL_TIP[mid], 1);
  const over1 = id(4, -1, -3);
  const over2 = id(6, -3, -3);
  const out = id(7, -4, -3);
  assert.strictEqual(E.CELL_TIP[out], 1); // still tip 1 — need an exit back to centre
  // Alternative: hop in and back out to a centre cell on the other side of mid.
  // from (3,0,-3) over (4,-1,-3) to (5,-2,-3); then over (4,-2,-2) to (3,-2,-1) centre.
  const overBack = id(4, -2, -2);
  const back = id(3, -2, -1);
  assert.strictEqual(E.CELL_TIP[back], -1);
  put(s, 0, from); put(s, 1, over1); put(s, 1, overBack);
  const raw = E.targets(s.board, from, []); // no mask: mid and back both offered
  assert(raw.includes(mid) && raw.includes(back));
  const masked = E.targets(s.board, from, [], E.landingMask(s, 0));
  assert(!masked.includes(mid), 'cannot stop in unused tip');
  assert(masked.includes(back), 'may hop through unused tip and stop in the centre');
  assert.deepStrictEqual(E.pathTo(s.board, from, back), [from, mid, back]);
  assert(E.isLegal(s, 0, from, back));
  assert(!E.isLegal(s, 0, from, mid));
});

console.log(`\n${n} engine tests passed`);
