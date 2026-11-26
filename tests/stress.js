// Mixed-level stress test: node tests/stress.js [games]  (random level per seat, all player counts)
const { play } = require('./sim.js');
const G = +process.argv[2] || 30; let bad = 0, maxPer = 0;
for (let g = 0; g < G; g++) for (const n of [2, 3, 4, 6]) {
  const lv = Array.from({ length: n }, () => ['easy', 'medium', 'hard'][Math.floor(Math.random() * 3)]);
  const r = play(n, lv, 6000); maxPer = Math.max(maxPer, r.perPlayer);
  if (r.winner < 0) { bad++; console.log('STALL', n, lv.join(',')); }
}
console.log(`${G * 4} mixed games, stalled: ${bad}, longest game (moves per player): ${maxPer}`); process.exit(bad ? 1 : 0);
