// Score distribution check: for popular perfumes, what are the top similar scores?
// Decides whether PARTIAL_THRESHOLD=40 produces a meaningful partial/full split.
global.window = global;
require('/home/z/my-project/perfume-finder-audit/js/lang-fa.js');
require('/home/z/my-project/perfume-finder-audit/js/algo.js');
const fs = require('fs');
const data = JSON.parse(fs.readFileSync('/home/z/my-project/perfume-finder-audit/data/perfumes.json', 'utf8'));
const A = window.LPF.algo, FA = window.LPF.fa;
const items = data.filter(p => !p.deleted).map(p => A.prepare(p, FA));
const ctx = A.similarContext(items);
// sample 40 popular perfumes (by rank, then by note richness)
const sample = items.filter(p => p.rank && p.rank < 2000 && (p.allNotes||[]).length >= 4)
  .sort((a,b)=>(a.rank||1e9)-(b.rank||1e9)).slice(0, 40);
const topScores = [];
for (const p of sample) {
  const sims = A.similarLocal(p, items, ctx, {});
  if (sims.length) topScores.push(sims[0].score);
}
topScores.sort((a,b)=>a-b);
const pct = (arr, q) => arr[Math.floor(arr.length * q)] || 0;
const over40 = topScores.filter(s => s >= 40).length;
console.log('sample size:', topScores.length);
console.log('top-match score min/median/max:', topScores[0], pct(topScores,0.5), topScores[topScores.length-1]);
console.log('top-match p25/p50/p75/p90:', pct(topScores,0.25), pct(topScores,0.5), pct(topScores,0.75), pct(topScores,0.9));
console.log('perfumes whose TOP match >= 40:', over40, '/', topScores.length, '=', (over40/topScores.length*100).toFixed(0)+'%');
// what threshold would make ~50% of top matches "full"?
const allTop = topScores;
for (const th of [25, 30, 35, 40]) {
  const over = allTop.filter(s => s >= th).length;
  console.log(`  threshold ${th}: ${over}/${allTop.length} top matches are "full" (${(over/allTop.length*100).toFixed(0)}%)`);
}
