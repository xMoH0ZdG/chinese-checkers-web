// Strength check: node tests/strength.js [games]  (2 players, alternating seats)
const E = require('../www/js/engine.js'); const AI = require('../www/js/ai.js');
function match(a, b, swap) {
  const lv = swap ? [b, a] : [a, b]; const s = E.newGame(2); const mem = [[], []];
  while (s.winner === -1 && s.plies < 3000) {
    const p = s.turn; const mv = AI.chooseMove(s, lv[p], mem[p]); if (!mv) { E.advanceTurn(s); continue; }
    E.applyMove(s, mv.from, mv.to); mem[p].push(AI.posKey(s, p)); if (mem[p].length > 12) mem[p].shift();
  }
  const w = s.winner; return { win: w < 0 ? null : (swap ? (w === 1 ? a : b) : (w === 0 ? a : b)), own: w >= 0 ? E.inGoalCount(s, w) : 0, plies: s.plies };
}
const G = +process.argv[2] || 10;
for (const [a, b] of [['hard', 'medium'], ['medium', 'easy'], ['hard', 'easy']]) {
  let wa = 0, wb = 0, none = 0, ownMin = 10;
  for (let g = 0; g < G; g++) { const r = match(a, b, g % 2); if (r.win === a) wa++; else if (r.win === b) wb++; else none++; ownMin = Math.min(ownMin, r.own); }
  console.log(`${a} ${wa} - ${wb} ${b}  (undecided ${none}, fewest own marbles in goal at a win: ${ownMin})`);
}
