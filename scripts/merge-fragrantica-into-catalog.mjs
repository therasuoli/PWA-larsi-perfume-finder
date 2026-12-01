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
import { readFile, writeFile, readdir, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = resolve(ROOT, 'data');
const EXTRACTED = resolve(DATA, 'fragrantica-extracted.json');
const PERFUMES = resolve(DATA, 'perfumes.json');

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
let catalog = [];
try { catalog = JSON.parse(await readFile(PERFUMES, 'utf8')); } catch { catalog = []; }
if (!Array.isArray(catalog)) catalog = [];
console.log(`Existing catalog: ${catalog.length} records`);

// ── Load fragrantica-extracted ──
if (!existsSync(EXTRACTED)) { console.error(`ERROR: ${EXTRACTED} not found. Run the extractor first.`); process.exit(1); }
const frag = JSON.parse(await readFile(EXTRACTED, 'utf8'));
if (!Array.isArray(frag)) { console.error('fragrantica-extracted.json is not an array'); process.exit(1); }
console.log(`Fragrantica records: ${frag.length}`);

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
const FILL_FIELDS = ['nameFa','brandFa','conc','concFa','family','familyFa','gender','genderFa','year','perfumers','top','heart','base','notes','accords','rating','ratingVotes','image','images','desc','descriptionFa','description_fa','seasons','times','fragranticaId','fragranticaUrl'];
for (const f of frag) {
  const nf = normalize(f);
  if (!nf) { skipped++; continue; }
  const fid = nf.fragranticaId ? String(nf.fragranticaId) : '';
  // Idempotency: prefer the fragranticaId match (same physical perfume) over brand|name, so a
  // re-run never re-adds a perfume already present under a slightly different spelling.
  const idx = (fid && byFid.has(fid)) ? byFid.get(fid) : byBN.get(brandNameKey(nf));
  if (idx != null) {
    const ex = catalog[idx];
    for (const k of FILL_FIELDS) {
      const ev = ex[k];
      const has = Array.isArray(ev) ? ev.length : (ev != null && ev !== '');
      if (!has) {
        const nv = nf[k];
        const nhas = Array.isArray(nv) ? nv.length : (nv != null && nv !== '');
        if (nhas) ex[k] = nv;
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
console.log(`Merge: enriched ${enriched} existing stubs, added ${added} new, skipped ${skipped} invalid`);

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

// ── Write perfumes.json (minified) ──
await writeFile(PERFUMES, JSON.stringify(deduped));
console.log(`Wrote perfumes.json (${deduped.length} records, ${(JSON.stringify(deduped).length / 1024 / 1024).toFixed(2)} MB)`);

// ── Rebuild chunked files (remove old, write new, 500/chunk) ──
const CHUNK = 500;
for (const f of await readdir(DATA)) {
  if (/^perfumes-\d+\.json$/.test(f)) await unlink(resolve(DATA, f));
}
const chunks = [];
for (let i = 0; i < deduped.length; i += CHUNK) {
  const slice = deduped.slice(i, i + CHUNK);
  const n = Math.floor(i / CHUNK) + 1;
  const file = `perfumes-${String(n).padStart(2, '0')}.json`;
  await writeFile(resolve(DATA, file), JSON.stringify(slice));
  chunks.push({ file, count: slice.length, start: i, end: i + slice.length });
}

// ── manifest.json + meta.json ──
const watermark = new Date().toISOString();
const manifest = { total: deduped.length, chunk_size: CHUNK, chunks, watermark, generatedAt: new Date().toISOString() };
await writeFile(resolve(DATA, 'manifest.json'), JSON.stringify(manifest));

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
const meta = {
  generatedAt: new Date().toISOString(), count: deduped.length,
  brands: brands.size, families: families.size, deletedCount: 0,
  withNotes, withImages, withAccords, withRating,
  source: 'fragrantica-merge', appVersion: '8.2.0', watermark,
};
await writeFile(resolve(DATA, 'meta.json'), JSON.stringify(meta));

console.log(`Wrote manifest.json (${chunks.length} chunks) + meta.json`);
console.log(`\n========== SUMMARY ==========`);
console.log(`Total live records: ${deduped.length}`);
console.log(`Brands: ${brands.size} | Families: ${families.size}`);
console.log(`withNotes:   ${withNotes} (${Math.round(100 * withNotes / deduped.length)}%)`);
console.log(`withImages:  ${withImages} (${Math.round(100 * withImages / deduped.length)}%)`);
console.log(`withAccords: ${withAccords} (${Math.round(100 * withAccords / deduped.length)}%)`);
console.log(`withRating:  ${withRating} (${Math.round(100 * withRating / deduped.length)}%)`);
console.log(`DONE`);
