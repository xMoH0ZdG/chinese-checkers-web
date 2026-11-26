/* Computer players: Easy / Medium / Hard. Pure logic, no DOM. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.CCAI = factory(root.CCEngine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { DIST, DIST_TO_TIP, IN_TIP, HOME } = E;

  // Cost of a player's position (lower = closer to winning).
  //  - hex distance of every marble to the apex of the target triangle (so the deepest holes fill first)
  //  - small square term so stragglers get dragged along
  //  - for marbles still outside the target: distance to the nearest target hole not already held by an own marble
  //    (this is what stops end-game shuffling: the last marbles are pulled to the actual remaining holes)
  function cost(s, p) {
    const gt = E.goalTip(s, p);
    const D = DIST_TO_TIP[gt];
    const inG = IN_TIP[gt];
    const goal = HOME[gt];
    const m = s.marbles[p];
    let total = 0;
    for (let i = 0; i < m.length; i++) {
      const c = m[i];
      const d = D[c];
      total += d + 0.04 * d * d;
      if (!inG[c]) {
        let best = 99;
        const row = DIST[c];
        for (let k = 0; k < goal.length; k++) {
          const g = goal[k];
          if (s.board[g] !== p && row[g] < best) best = row[g];
        }
        total += 0.8 * best;
      }
    }
    return total;
  }

  function posKey(s, p) { return s.marbles[p].slice().sort((a, b) => a - b).join('.'); }

  function scoredMoves(s, p, memory) {
    const moves = E.allMoves(s, p);
    for (const mv of moves) {
      E.shift(s, p, mv.from, mv.to);
      mv.cost = cost(s, p);
      if (memory && memory.length && memory.includes(posKey(s, p))) mv.cost += 2.5; // don't undo / repeat positions
      E.shift(s, p, mv.to, mv.from);
    }
    moves.sort((a, b) => a.cost - b.cost);
    return moves;
  }
  const rnd = (n) => Math.floor(Math.random() * n);

  function bestReply(s, p) { // greedy best move cost for player p (returns {from,to,cost} or null)
    const moves = scoredMoves(s, p);
    return moves.length ? moves[0] : null;
  }

  // memory: array of recent posKey strings for this player (caller owns it; chooseMove does not mutate state).
  function chooseMove(state, level, memory) {
    const s = E.cloneState(state);
    const p = s.turn;
    const moves = scoredMoves(s, p, memory);
    if (!moves.length) return null;

    if (level === 'easy') {
      const r = Math.random();
      if (r < 0.2) return moves[rnd(moves.length)];             // a blunder / random move
      const top = moves.slice(0, Math.min(6, moves.length));       // otherwise "roughly forward"
      return top[rnd(top.length)];
    }
    if (level === 'medium') {
      // greedy with a little noise
      let best = null, bestScore = Infinity;
      for (const mv of moves.slice(0, 12)) {
        const sc = mv.cost + Math.random() * 0.9;
        if (sc < bestScore) { bestScore = sc; best = mv; }
      }
      return best;
    }
    // hard: me -> next opponent's greedy reply -> my best follow-up
    const K = Math.min(14, moves.length);
    const next = (p + 1) % s.n;
    let best = moves[0], bestScore = Infinity;
    for (let i = 0; i < K; i++) {
      const mv = moves[i];
      E.shift(s, p, mv.from, mv.to);
      let score = mv.cost;
      if (E.hasWon(s, p)) { E.shift(s, p, mv.to, mv.from); return mv; }
      let oppGain = 0;
      let oppMove = null;
      if (next !== p) {
        const before = cost(s, next);
        oppMove = bestReply(s, next);
        if (oppMove) {
          oppGain = before - oppMove.cost;
          E.shift(s, next, oppMove.from, oppMove.to);
        }
      }
      const follow = bestReply(s, p);
      const myAfter = follow ? follow.cost : mv.cost;
      score = 0.45 * mv.cost + 0.55 * myAfter + 0.35 * oppGain + Math.random() * 0.05;
      if (oppMove) E.shift(s, next, oppMove.to, oppMove.from);
      E.shift(s, p, mv.to, mv.from);
      if (score < bestScore) { bestScore = score; best = mv; }
    }
    return best;
  }

  return { cost, chooseMove, posKey };
});
