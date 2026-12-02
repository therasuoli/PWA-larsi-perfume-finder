// Phase 4 verification: inverted-index search (exact, stop-word, prefix, typo, Persian).
// Replicates the app.js searchIds logic against the real catalogue + prints result counts.
import { readFileSync } from 'node:fs';
globalThis.window = globalThis; globalThis.self = globalThis; globalThis.LPF = { config: { supabase: {} }, fa: {} };
await import('../js/lang-fa.js');
await import('../js/algo.js');
await import('../js/repo.js');
const FA = globalThis.LPF.fa, A = globalThis.LPF.algo;
const man = JSON.parse(readFileSync('data/manifest.json', 'utf8'));
const all = [];
for (const c of man.chunks) for (const p of JSON.parse(readFileSync('data/' + c.file, 'utf8'))) if (!p.deleted) { A.prepare(p, FA); all.push(p); }

const STOP = new Set(['the','a','an','and','or','of','for','to','in','on','at','by','with','de','la','le','et','و','از','به','در','با','برای','که','این','آن','را','هم','است','بود','یک','خود','ها','های']);
const tok = s => FA.norm(s).split(' ').filter(t => t.length > 1 && !STOP.has(t));
const idx = new Map();
for (const p of all) { const ts = new Set(tok(p._s)); for (const t of ts) { if (!idx.has(t)) idx.set(t, new Set()); idx.get(t).add(p.id); } }
console.log('index:', idx.size, 'unique tokens over', all.length, 'perfumes');

function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  if (Math.abs(m - n) > 2) return 99;
  let p = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c.push(Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))); p = c; }
  return p[n];
}
function search(q) {
  const ts = tok(q);
  if (!ts.length) return null;
  let r = null;
  for (const t of ts) {
    let ids = idx.get(t);
    if (!ids) {
      ids = new Set();
      for (const [k, v] of idx) if (k.length >= 3 && (k.startsWith(t) || (t.length >= 3 && t.startsWith(k)))) for (const id of v) ids.add(id);
      if (!ids.size && t.length >= 4) { let h = 0; for (const [k, v] of idx) { if (k.length >= 3 && lev(k, t) <= 2) { for (const id of v) ids.add(id); if (++h > 30) break; } } }
    }
    r = r ? new Set([...r].filter(id => ids.has(id))) : ids;
    if (!r.size) return r;
  }
  return r;
}

const cases = [
  ['oud', 'exact'], ['the oud', 'stop-word + exact'], ['oude', 'typo (oude→oud)'],
  ['ros', 'prefix (ros→rose/roses)'], ['vanila', 'typo (vanila→vanilla)'], ['عود', 'persian oud'],
  ['و', 'stop-word only → match-all'], ['oud vanilla', 'AND two tokens'],
];
for (const [q, label] of cases) {
  const r = search(q);
  const n = r === null ? 'null (match-all)' : r.size;
  const sample = r && r.size ? all.find(p => r.has(p.id)) : null;
  console.log(`${label}: "${q}" → ${n} results${sample ? ` (sample: ${sample.brand} ${sample.name})` : ''}`);
}
