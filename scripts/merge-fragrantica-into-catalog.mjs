#!/usr/bin/env node
/**
 * Larsi Perfume Finder — merge-fragrantica-into-catalog.mjs
 * ===========================================================================
 * Bridges the critical schema gap between the Fragrantica extractor output
 * (camelCase: topNotes/middleNotes/baseNotes/concentration/rating/imageUrl/...)
 * and the PWA record schema (top/heart/base/notes/conc/images/...).
 *
 * It reads data/fragrantica-extracted.json, normalizes every record to the PWA
 * schema, merges into data/perfumes.json (enriching existing owner-imported
 * stubs by brand+name match — preserving their ids so user favourites/wardrobe
 * stay intact — and adding genuinely new perfumes as fresh records), then drops
 * soft-deleted and nameless records, deduplicates, and rebuilds the chunked
 * files + manifest.json + meta.json in place.
 *
 * Self-contained: NO Supabase dependency. This is the fix that makes the rich
 * Fragrantica data (real product images, note pyramids, accords, ratings,
 * descriptions) reach the live PWA catalog that users see.
 *
 * Run locally or in a GitHub Action:
 *   node scripts/merge-fragrantica-into-catalog.mjs
 *
 * Exit codes: 0 success, 1 missing input.
 * ===========================================================================
 */
import { readFile, writeFile, readdir, unlink, appendFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, dflt) => { const i = process.argv.indexOf('--' + name); return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : dflt; };
const DATA = resolve(ROOT, arg('data-dir', 'data'));   // --data-dir for tests (points at a fixture)
const EXTRACTED = resolve(DATA, 'fragrantica-extracted.json');
const PERFUMES = resolve(DATA, 'perfumes.json');
const PKG = resolve(ROOT, 'package.json');

// appVersion is read from package.json (single source of truth) instead of being hardcoded —
// the old code pinned '8.2.0' here while config.js shipped '8.2.1', so meta.json always lied
// about the app version. Falls back to '8.2.0' only if package.json is unreadable.
let APP_VERSION = '8.2.0';
try { APP_VERSION = JSON.parse(await readFile(PKG, 'utf8')).version || APP_VERSION; } catch {}

const slugify = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const hash6 = s => { let h = 5381; for (let i = 0; i < String(s).length; i++) h = ((h * 33) ^ String(s).charCodeAt(i)) >>> 0; return h.toString(36).slice(0, 6).padStart(6, '0'); };
const list = v => Array.isArray(v) ? v.map(x => typeof x === 'object' && x ? (x.name || x.note || x.title || '') : String(x)).map(x => x.trim()).filter(Boolean) : (v ? [v] : []);

/** Map a Fragrantica concentration string to the PWA short code (edp/edt/parfum/...). */
function mapConc(c) {
  const s = String(c || '').toLowerCase();
  if (!s) return '';
  if (/extrait|pure parfum|parfum extrait/.test(s)) return 'extrait';
  if (/eau de parfum|\bedp\b/.test(s)) return 'edp';
  if (/eau de toilette|\bedt\b/.test(s)) return 'edt';
  if (/eau de cologne|\bedc\b/.test(s)) return 'edc';
  if (/parfum/.test(s)) return 'parfum';
  return s.slice(0, 12);
}
/** Map a Fragrantica gender string to the PWA token (men/women/unisex). */
function mapGender(g) {
  const s = String(g || '').toLowerCase();
  if (!s) return '';
  if (/women and men|unisex/.test(s)) return 'unisex';
  if (/^men|\bmale\b/.test(s)) return 'men';
  if (/women|female/.test(s)) return 'women';
  return '';
}

/** Normalize a Fragrantica-extracted record to the PWA record schema. */
function normalize(f) {
  if (!f || (!f.name && !f.nameFa)) return null;
  const brand = String(f.brand || 'Unknown').trim();
  const name = String(f.name || f.nameFa || '').trim();
  if (!name) return null;
  const fid = f.fragranticaId != null ? String(f.fragranticaId) : '';
  const slug = slugify(`${brand}-${f.baseName || name}`) || `frag-${hash6(brand + '|' + name)}`;
  const id = fid || slug;
  const top = list(f.topNotes), heart = list(f.middleNotes), base = list(f.baseNotes);

  const p = { id, slug, name, brand, deleted: false };
  if (f.nameFa) p.nameFa = f.nameFa;
  if (f.brandFa) p.brandFa = f.brandFa;
  const conc = mapConc(f.concentration); if (conc) p.conc = conc;
  if (f.concentrationFa) p.concFa = f.concentrationFa;
  if (f.family) p.family = f.family;
  if (f.familyFa) p.familyFa = f.familyFa;
  const gender = mapGender(f.gender); if (gender) p.gender = gender;
  if (f.genderFa) p.genderFa = f.genderFa;
  if (Number.isFinite(f.year) && f.year > 0) p.year = f.year;
  if (f.perfumer) p.perfumers = [String(f.perfumer).trim()];
  if (top.length) p.top = top;
  if (heart.length) p.heart = heart;
  if (base.length) p.base = base;
  // `notes` is deliberately omitted: algo.prepare() derives allNotes from top+heart+base,
  // and the detail view's pyramid renders those three directly (falling back to allNotes).
  // Dropping the redundant union slims each record ~100B with no behaviour change.
  if (Array.isArray(f.accords) && f.accords.length) p.accords = f.accords;
  if (Number.isFinite(f.rating) && f.rating > 0) p.rating = f.rating;
  if (Number.isFinite(f.ratingVotes) && f.ratingVotes > 0) p.ratingVotes = f.ratingVotes;
  if (f.imageUrl) { p.image = f.imageUrl; p.images = [f.imageUrl]; }
  if (f.description) p.desc = f.description;
  if (f.descriptionFa) { p.descriptionFa = f.descriptionFa; p.description_fa = f.descriptionFa; }
  if (Array.isArray(f.seasons) && f.seasons.length) p.seasons = f.seasons;
  else if (f.primarySeason) p.seasons = [f.primarySeason];
  if (f.timeOfDay) p.times = [f.timeOfDay];
  if (fid) p.fragranticaId = fid;
  if (f.fragranticaUrl) p.fragranticaUrl = f.fragranticaUrl;
  return p;
}

/** Richness score: how many meaningful fields are populated (for dedupe tie-break). */
const RICH_FIELDS = ['top','heart','base','notes','accords','images','image','rating','desc','family','year','perfumers','gender','conc','seasons','fragranticaId'];
function richness(p) {
  let s = 0;
  for (const k of RICH_FIELDS) {
    const v = p[k];
    if (Array.isArray(v) ? v.length : (v != null && v !== '')) s++;
  }
  return s;
}
const brandNameKey = p => `${String(p.brand || '').toLowerCase().trim()}|${String(p.name || '').toLowerCase().trim()}`;

// ── Load existing catalog ──
// perfumes.json is the merge working file. When it is absent (fresh checkout, or because it is
// gitignored to avoid 7.3MB/commit bloat), we rebuild the catalog from the committed chunk
// files (data/perfumes-NN.json) — those are the PWA's actual data source, always present, and
// carry the owner ids that favourites/wardrobe depend on. Either way ids are preserved.
let catalog = [];
if (existsSync(PERFUMES)) {
  try { catalog = JSON.parse(await readFile(PERFUMES, 'utf8')); } catch { catalog = []; }
} else {
  try {
    const files = (await readdir(DATA)).filter(f => /^perfumes-\d+\.json$/.test(f)).sort();
    for (const f of files) {
      const part = JSON.parse(await readFile(resolve(DATA, f), 'utf8'));
      if (Array.isArray(part)) catalog.push(...part);
    }
    console.log(`Rebuilt catalog from ${files.length} chunk files (perfumes.json absent)`);
  } catch { catalog = []; }
}
if (!Array.isArray(catalog)) catalog = [];
console.log(`Existing catalog: ${catalog.length} records`);

// ── Load fragrantica-extracted ──
if (!existsSync(EXTRACTED)) { console.error(`ERROR: ${EXTRACTED} not found. Run the extractor first.`); process.exit(1); }
const frag = JSON.parse(await readFile(EXTRACTED, 'utf8'));
if (!Array.isArray(frag)) { console.error('fragrantica-extracted.json is not an array'); process.exit(1); }
console.log(`Fragrantica records: ${frag.length}`);

// ── Pre-merge: dedupe the catalog by fragranticaId. Two records sharing a fid are the same
//    physical perfume (typically an owner-imported stub mis-attributed to a different brand
//    spelling + the real Fragrantica record). Without this, byFid maps fid→only the last record,
//    the other is never enriched, and both survive the final brand|name dedupe (different
//    spellings) — leaving a stub with empty volatile fields that re-flips on every run. This is
//    the audit's "95 empty stubs whose data is in extracted.json" root cause.
//    Merge strategy: keep the owner-style (non-numeric) id when available so favourites/wardrobe
//    keys survive; take the richer value of every other field. ──
const isOwnerStyleId = id => id && !/^\d+$/.test(String(id));
const MERGE_FIELDS = ['name','brand','nameFa','brandFa','conc','concFa','family','familyFa','gender','genderFa','year','perfumers','top','heart','base','accords','rating','ratingVotes','image','images','desc','descriptionFa','description_fa','seasons','times','fragranticaUrl'];
let fidDeduped = 0;
{
  const byFidMerge = new Map();
  const mergedList = [];
  for (const p of catalog) {
    if (!p || p.deleted === true) { mergedList.push(p); continue; }
    const fid = p.fragranticaId ? String(p.fragranticaId) : '';
    if (fid && byFidMerge.has(fid)) {
      const ex = byFidMerge.get(fid);
      if (isOwnerStyleId(p.id) && !isOwnerStyleId(ex.id)) ex.id = p.id;   // keep owner id
      if (!ex.slug && p.slug) ex.slug = p.slug;
      for (const k of MERGE_FIELDS) {
        const ev = ex[k], pv = p[k];
        const eHas = Array.isArray(ev) ? ev.length : (ev != null && ev !== '');
        const pHas = Array.isArray(pv) ? pv.length : (pv != null && pv !== '');
        if (!eHas && pHas) ex[k] = pv;
        else if (eHas && pHas && Array.isArray(pv) && Array.isArray(ev) && pv.length > ev.length) ex[k] = pv;
      }
      fidDeduped++;
    } else {
      const copy = { ...p };
      if (fid) byFidMerge.set(fid, copy);
      mergedList.push(copy);
    }
  }
  catalog = mergedList;
}
if (fidDeduped) console.log(`Pre-merge fid dedupe: merged ${fidDeduped} duplicate-fid records → ${catalog.length} records`);

// ── Index existing by brand|name AND by fragranticaId ──
// The fragranticaId index is what makes the merge IDEMPOTENT: re-running on an
// already-merged catalogue (exactly what continuous-fragrantica-sync does every hour) must
// enrich the existing record in place, not re-add it. Matching by brand|name alone is not
// enough — source brand/name spelling can drift from the stored value, which re-adds the
// same perfume on every run and silently inflates the catalogue (observed: 3659 → 3886 on
// a second run before this fix).
const byBN = new Map(), byFid = new Map();
catalog.forEach((p, i) => {
  if (!p || p.deleted === true) return;   // never match against soft-deleted stubs: a Fragrantica
    // record whose brand|name only matches a deleted stub must be ADDED as a new active record,
    // not enrich a stub that the clean phase then drops. Matching deleted stubs silently lost
    // ~227 legitimate perfumes on a fresh merge from origin/main (which ships 3030 deleted stubs).
  byBN.set(brandNameKey(p), i);
  if (p.fragranticaId) byFid.set(String(p.fragranticaId), i);
});

// ── Merge: enrich matching stubs (keep their id), add new records otherwise ──
let enriched = 0, added = 0, skipped = 0;
// FILL_ONLY — owner/manual + stable identity fields: fill ONLY if empty. Never overwrite,
//   so a manually-edited nameFa, a curated family, or an owner-set year survives every re-merge.
//   id/slug are intentionally absent (set in normalize, immutable here).
const FILL_ONLY = ['nameFa','brandFa','conc','concFa','family','familyFa','gender','genderFa','year','perfumers','fragranticaId','fragranticaUrl'];
// VOLATILE — re-fetched every run. Overwrite when the new value is non-empty (for arrays, only
//   when at least as rich as the old one). This is the fix for the audit finding "rating,
//   ratingVotes, accords and image never refresh after the first fetch" — the old FILL_FIELDS
//   logic only filled empty fields, so a stale rating/missing image stuck forever once set.
//   top/heart/base are included so a later extraction with a richer pyramid can replace a thin one.
const VOLATILE = ['rating','ratingVotes','accords','image','images','desc','descriptionFa','description_fa','top','heart','base','seasons','times'];
const nonEmpty = v => Array.isArray(v) ? v.length : (v != null && v !== '');
const asRich = (nv, ov) => Array.isArray(nv) ? (Array.isArray(ov) ? nv.length >= ov.length : true) : true;
let volatileUpdated = 0;
for (const f of frag) {
  const nf = normalize(f);
  if (!nf) { skipped++; continue; }
  const fid = nf.fragranticaId ? String(nf.fragranticaId) : '';
  // Idempotency: prefer the fragranticaId match (same physical perfume) over brand|name, so a
  // re-run never re-adds a perfume already present under a slightly different spelling.
  const idx = (fid && byFid.has(fid)) ? byFid.get(fid) : byBN.get(brandNameKey(nf));
  if (idx != null) {
    const ex = catalog[idx];
    // Owner fields: fill-if-empty only.
    for (const k of FILL_ONLY) {
      if (!nonEmpty(ex[k]) && nonEmpty(nf[k])) ex[k] = nf[k];
    }
    // Volatile fields: overwrite when new is non-empty and (old empty OR new at least as rich).
    for (const k of VOLATILE) {
      if (nonEmpty(nf[k]) && (!nonEmpty(ex[k]) || asRich(nf[k], ex[k]))) {
        if (JSON.stringify(ex[k]) !== JSON.stringify(nf[k])) { ex[k] = nf[k]; volatileUpdated++; }
      }
    }
    if (ex.deleted !== true) ex.deleted = false;
    enriched++;
  } else {
    catalog.push(nf);
    const ni = catalog.length - 1;
    byBN.set(brandNameKey(nf), ni);
    if (fid) byFid.set(fid, ni);
    added++;
  }
}
console.log(`Merge: enriched ${enriched} existing stubs (volatile fields updated on ${volatileUpdated}), added ${added} new, skipped ${skipped} invalid`);

// ── Clean: drop soft-deleted and nameless records; ensure id/slug ──
const cleaned = [];
let droppedDeleted = 0, droppedNameless = 0;
for (let p of catalog) {
  if (!p) continue;
  if (p.deleted === true) { droppedDeleted++; continue; }
  if (!p.name) { droppedNameless++; continue; }
  if (!p.id) p.id = p.slug || (slugify(p.brand) || 'unknown') + '-' + hash6((p.brand || '') + '|' + (p.name || ''));
  if (!p.slug) p.slug = p.id;
  p.deleted = false;
  cleaned.push(p);
}
console.log(`Clean: dropped ${droppedDeleted} soft-deleted, ${droppedNameless} nameless → ${cleaned.length} remaining`);

// ── Dedupe by id, then by brand|name (keep richest) ──
const byIdFinal = new Map();
for (const p of cleaned) {
  const ex = byIdFinal.get(p.id);
  if (!ex || richness(p) > richness(ex)) byIdFinal.set(p.id, p);
}
let deduped = [...byIdFinal.values()];
const byBNFinal = new Map();
for (const p of deduped) {
  const k = brandNameKey(p);
  const ex = byBNFinal.get(k);
  if (!ex || richness(p) > richness(ex)) byBNFinal.set(k, p);
}
deduped = [...byBNFinal.values()];
console.log(`Dedupe: ${cleaned.length} → ${deduped.length} records`);

// ── Slug uniqueness: flankers that share a base name (e.g. "Acqua di Gio" EDT vs Profumo)
//    collapse to the same slug because baseName strips the concentration variant, which
//    silently overwrites one perfume's SEO page (build-seo.mjs writes p/<slug>.html) and
//    makes the second record unreachable via a slug deep-link. Disambiguate ONLY the
//    colliding slugs (append concentration / year / numeric suffix) so non-colliding
//    slugs stay byte-stable for SEO continuity. ids are already unique (byIdFinal dedupe),
//    so only the slug changes — in-app routing (which is id-first) is unaffected. ──
const slugCounts = new Map();
for (const p of deduped) { const s = p.slug || p.id; slugCounts.set(s, (slugCounts.get(s) || 0) + 1); }
const seenSlug = new Set();
let slugFixed = 0;
for (const p of deduped) {
  let s = p.slug || p.id;
  if ((slugCounts.get(s) || 0) > 1) {
    const parts = [];
    if (p.conc) parts.push(p.conc);
    if (p.year) parts.push(String(p.year));
    const base = parts.length ? s + '-' + parts.join('-') : s;
    let cand = base, n = 2;
    while (seenSlug.has(cand)) { cand = base + '-' + n; n++; }
    s = cand; slugFixed++;
  }
  seenSlug.add(s);
  p.slug = s;
}
console.log(`Slug uniqueness: disambiguated ${slugFixed} colliding slugs`);

// ── Rank by popularity and sort so the PWA's default 'popular' view shows the best,
//    most-voted, image-rich perfumes first — chunk 1 carries the most useful 500, so the
//    first paint and first scroll are immediately relevant. The 1-based `rank` also
//    pre-bakes the client's rank-asc sort, so no re-sort is needed on load. ──
const hasImg = p => ((p.images && p.images.length) || p.image) ? 1 : 0;
deduped.sort((a, b) => {
  const av = a.ratingVotes || 0, bv = b.ratingVotes || 0; if (av !== bv) return bv - av;
  const ar = a.rating || 0, br = b.rating || 0;        if (ar !== br) return br - ar;
  const ai = hasImg(a), bi = hasImg(b);                if (ai !== bi) return bi - ai;
  const ab = String(a.brand || '').toLowerCase(), bb = String(b.brand || '').toLowerCase();
  if (ab !== bb) return ab < bb ? -1 : 1;
  const an = String(a.name || '').toLowerCase(), bn = String(b.name || '').toLowerCase();
  return an < bn ? -1 : (an > bn ? 1 : 0);
});
for (let i = 0; i < deduped.length; i++) deduped[i].rank = i + 1;

// ── Write perfumes.json (working file; write only if changed) ──
const newPerfumesJson = JSON.stringify(deduped);
let oldPerfumesJson = '';
try { oldPerfumesJson = await readFile(PERFUMES, 'utf8'); } catch {}
if (newPerfumesJson !== oldPerfumesJson) {
  await writeFile(PERFUMES, newPerfumesJson);
  console.log(`Wrote perfumes.json (${deduped.length} records, ${(newPerfumesJson.length / 1024 / 1024).toFixed(2)} MB)`);
} else {
  console.log(`perfumes.json unchanged — skipped write`);
}

// ── Sync fragrantica-extracted.json ← catalog so the extraction file + catalogue agree on the
//    record count. Before this, extracted.json held only fully-fetched records (3310) while the
//    catalogue also held discovered-but-unfetched URL stubs (4898), so the two counts never
//    matched — the owner saw "extracted 3310" in the sync log but "4898 عطر" in the app. Now
//    both files report the same total. The extractor loads this on --resume and indexes by
//    fragranticaUrl; re-fetching a stub replaces it with a full record. id/rank are re-assigned
//    by the merge on the next run, so there is no drift. Stubs stay in the catalogue chunks so
//    --from-catalog-stubs can still backfill them. ──
const newExtractedJson = JSON.stringify(deduped);
let oldExtractedJson = '';
try { oldExtractedJson = await readFile(EXTRACTED, 'utf8'); } catch {}
if (newExtractedJson !== oldExtractedJson) {
  await writeFile(EXTRACTED, newExtractedJson);
  console.log(`Synced fragrantica-extracted.json ← catalogue (${deduped.length} records — counts now match perfumes.json)`);
} else {
  console.log(`fragrantica-extracted.json already in sync — skipped write`);
}

// ── Rebuild chunked files (500/chunk) — write ONLY chunks whose content changed.
//    This is what makes a no-op merge a true no-op for git: if extraction added no new data,
//    every chunk is byte-identical to the previous run, none get rewritten, and `git diff` is
//    empty so the workflow's commit step skips the commit (no spurious "hourly sync" commits). ──
const CHUNK = 500;
const newChunkNames = new Set();
const chunks = [];
let chunksWritten = 0;
for (let i = 0; i < deduped.length; i += CHUNK) {
  const slice = deduped.slice(i, i + CHUNK);
  const n = Math.floor(i / CHUNK) + 1;
  const file = `perfumes-${String(n).padStart(2, '0')}.json`;
  const content = JSON.stringify(slice);
  const fullPath = resolve(DATA, file);
  newChunkNames.add(file);
  let old = '';
  try { old = await readFile(fullPath, 'utf8'); } catch {}
  if (old !== content) { await writeFile(fullPath, content); chunksWritten++; }
  chunks.push({ file, count: slice.length, start: i, end: i + slice.length });
}
// Remove stale chunk files (catalog shrank below a chunk boundary)
let chunksRemoved = 0;
for (const f of await readdir(DATA)) {
  if (/^perfumes-\d+\.json$/.test(f) && !newChunkNames.has(f)) { await unlink(resolve(DATA, f)); chunksRemoved++; }
}
const catalogShapeChanged = chunksWritten > 0 || chunksRemoved > 0;
console.log(`Chunks: ${chunks.length} total, ${chunksWritten} rewritten, ${chunksRemoved} removed${catalogShapeChanged ? '' : ' (no change)'}`);

// ── manifest.json + meta.json — only when data actually changed, so the watermark is a
//    meaningful "new data available" signal for the PWA cache, not a per-run heartbeat. ──
const MANIFEST = resolve(DATA, 'manifest.json');
let watermark;
if (catalogShapeChanged) {
  watermark = new Date().toISOString();
} else {
  try { watermark = JSON.parse(await readFile(MANIFEST, 'utf8')).watermark; } catch { watermark = new Date().toISOString(); }
}

const brands = new Set(), families = new Set();
let withNotes = 0, withImages = 0, withAccords = 0, withRating = 0;
for (const p of deduped) {
  if (p.brand) brands.add(p.brand);
  if (p.family) families.add(p.family);
  if ((p.notes && p.notes.length) || (p.top && p.top.length)) withNotes++;
  if ((p.images && p.images.length) || p.image) withImages++;
  if (p.accords && p.accords.length) withAccords++;
  if (p.rating) withRating++;
}

if (catalogShapeChanged) {
  const manifest = { total: deduped.length, chunk_size: CHUNK, chunks, watermark, generatedAt: new Date().toISOString() };
  await writeFile(MANIFEST, JSON.stringify(manifest));
  const meta = {
    generatedAt: new Date().toISOString(), count: deduped.length,
    brands: brands.size, families: families.size, deletedCount: 0,
    withNotes, withImages, withAccords, withRating,
    source: 'fragrantica-merge', appVersion: APP_VERSION, watermark,
  };
  await writeFile(resolve(DATA, 'meta.json'), JSON.stringify(meta));
  console.log(`Wrote manifest.json (${chunks.length} chunks) + meta.json (appVersion ${APP_VERSION})`);
} else {
  console.log(`manifest.json + meta.json unchanged — skipped write (watermark preserved)`);
}

// Machine-readable signal for the workflow: NEW_PERFUMES>0 means fresh slugs exist and build-seo
// should regenerate the p/<slug>.html pages. Rating/accords refreshes do NOT need new SEO pages.
// Written to $GITHUB_OUTPUT (modern Actions) so the build-seo step can gate on it; the console
// line is for local visibility.
if (process.env.GITHUB_OUTPUT) {
  try { await appendFile(process.env.GITHUB_OUTPUT, `new_perfumes=${added}\nshape_changed=${catalogShapeChanged ? 1 : 0}\n`); } catch {}
}
console.log(`NEW_PERFUMES=${added} SHAPE_CHANGED=${catalogShapeChanged ? 1 : 0}`);

console.log(`\n========== SUMMARY ==========`);
console.log(`Total live records: ${deduped.length}`);
console.log(`Brands: ${brands.size} | Families: ${families.size}`);
console.log(`withNotes:   ${withNotes} (${Math.round(100 * withNotes / deduped.length)}%)`);
console.log(`withImages:  ${withImages} (${Math.round(100 * withImages / deduped.length)}%)`);
console.log(`withAccords: ${withAccords} (${Math.round(100 * withAccords / deduped.length)}%)`);
console.log(`withRating:  ${withRating} (${Math.round(100 * withRating / deduped.length)}%)`);
console.log(`appVersion:  ${APP_VERSION}`);
console.log(`DONE`);
