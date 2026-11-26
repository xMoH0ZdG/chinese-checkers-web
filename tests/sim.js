// Headless simulation: node tests/sim.js [gamesPerConfig]
const E = require('../www/js/engine.js');
const AI = require('../www/js/ai.js');
function play(n, levels, maxPlies = 4000) {
  const s = E.newGame(n);
  const mem = levels.map(() => []);
  const t0 = Date.now();
  let passes = 0;
  while (s.winner === -1 && s.plies < maxPlies) {
    const p = s.turn;
    const mv = AI.chooseMove(s, levels[p], mem[p]);
    if (!mv) { E.advanceTurn(s); passes++; continue; }
    if (!E.isLegal(s, p, mv.from, mv.to)) throw new Error('AI produced illegal move');
    E.applyMove(s, mv.from, mv.to);
    mem[p].push(AI.posKey(s, p)); if (mem[p].length > 12) mem[p].shift();
  }
  return { winner: s.winner, plies: s.plies, perPlayer: Math.round(s.plies / n), ms: Date.now() - t0, s };
}
module.exports = { play };
if (require.main === module) {
  const G = +process.argv[2] || 3;
  let fail = 0;
  for (const [n, lv] of [[2, 'hard'], [2, 'medium'], [2, 'easy'], [3, 'hard'], [3, 'medium'], [4, 'hard'], [6, 'hard'], [6, 'medium'], [6, 'easy']]) {
    const rs = [];
    for (let g = 0; g < G; g++) rs.push(play(n, Array(n).fill(lv)));
    const ok = rs.every((r) => r.winner >= 0);
    if (!ok) fail++;
    console.log(`${n}p ${lv}: ${ok ? 'OK ' : 'STALLED'} moves/player ${rs.map((r) => r.perPlayer).join(',')}  ms ${rs.map((r) => r.ms).join(',')}`);
  }
  process.exit(fail ? 1 : 0);
}
