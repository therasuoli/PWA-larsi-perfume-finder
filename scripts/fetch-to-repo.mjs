#!/usr/bin/env node
/**
 * Larsi Perfume Finder — fetch-to-repo.mjs (v7.5)
 *
 * Pulls the full perfume catalogue from Supabase and writes it to the repo as
 * compact chunked JSON files. The PWA reads these local files first (instant
 * from GitHub Pages CDN), then falls back to a delta sync from Supabase.
 *
 * Run locally or in a GitHub Action:
 *   node scripts/fetch-to-repo.mjs
 *
 * Environment (server-side only when running locally):
 *   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY)
 *
 * Output:
 *   data/manifest.json      — { total, chunk_size, chunks: [{file, count, start, end}] }
 *   data/perfumes-01.json   — chunked, minified (no whitespace)
 *   data/perfumes.json      — single minified file for the SEO builder
 *   data/meta.json          — counts, brands, families, generatedAt
 */
import { writeFile, mkdir, readdir, unlink, readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Read the public publishable key from config.js so we always use the same source of truth.
const cfgSrc = await readFile(resolve(ROOT, 'js/config.js'), 'utf8');
const SB_URL  = (cfgSrc.match(/url:\s*'(https:\/\/[^']+)'/) || [])[1] || process.env.SUPABASE_URL;
const SB_KEY  = (cfgSrc.match(/anonKey:\s*'([^']+)'/) || [])[1] || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const TABLE   = (cfgSrc.match(/table:\s*'([^']+)'/) || [])[1] || 'perfumes';

if (!SB_URL || !SB_KEY) {
  console.error('Missing Supabase URL or publishable key in js/config.js');
  process.exit(1);
}

console.log(`Fetching catalogue from ${SB_URL}/rest/v1/${TABLE}...`);

/* ---- fetch all rows in pages of 1000 ---- */
const PAGE = 1000;
const all = [];
let updatedAtMax = '';
for (let offset = 0; ; offset += PAGE) {
  const url = `${SB_URL}/rest/v1/${TABLE}?select=payload,updated_at&order=id.asc`;
  const headers = {
    apikey: SB_KEY,
    Authorization: 'Bearer ' + SB_KEY,
    Accept: 'application/json',
    Range: `${offset}-${offset + PAGE - 1}`,
    'Range-Unit': 'items',
  };
  const res = await fetch(url, { headers });
  if (!res.ok) {
    console.error(`HTTP ${res.status} on offset ${offset}: ${(await res.text()).slice(0, 400)}`);
    process.exit(2);
  }
  const rows = await res.json();
  if (!Array.isArray(rows)) { console.error('Unexpected response shape'); process.exit(3); }
  for (const r of rows) {
    if (r && r.payload && typeof r.payload === 'object') {
      all.push(r.payload);
      if (r.updated_at && r.updated_at > updatedAtMax) updatedAtMax = r.updated_at;
    }
  }
  console.log(`  fetched ${Math.min(offset + PAGE, all.length)} / ${all.length} (page ${Math.floor(offset / PAGE) + 1})`);
  if (rows.length < PAGE) break;
}

console.log(`Total records fetched: ${all.length}`);
if (!all.length) { console.error('Catalogue is empty — refusing to write empty data.'); process.exit(4); }

/* ---- Map the Supabase payload schema onto the PWA's expected record shape.
   The Supabase rows use Persian-English field names; the PWA's algo.prepare()
   expects the canonical English schema. This conversion keeps the PWA's logic
   in sync with whatever the database stores. ---- */
const slugify = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Deterministic 6-char hash so Persian-only names still get unique stable slugs (matches algo.hash6). */
const hash6 = s => { let h = 5381; for (let i = 0; i < String(s).length; i++) h = ((h * 33) ^ String(s).charCodeAt(i)) >>> 0; return h.toString(36).slice(0, 6).padStart(6, '0'); };
/** Flatten several note sources (arrays of strings or {name} objects) into a clean string array. */
const noteList = (...srcs) => srcs.flat().map(x => x && typeof x === 'object' ? (x.name || x.note || x.title || '') : String(x ?? '')).map(x => x.trim()).filter(Boolean);
/** Map a concentration string (Fragrantica long form or PWA short code) to the canonical short code. */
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

function toPwaRecord(p) {
  // Some "records" are actually auxiliary brand dictionaries (object with brand-name keys, no id).
  // Skip them — they would corrupt the catalogue.
  if (!p || (!p.id && !p.name_en && !p.name_fa && !p.name && !p.nameFa)) return null;
  // Soft-deleted records are NOT shipped to clients: they waste bandwidth and IndexedDB
  // storage on every device. Both this fetcher and the merge script drop them. Physical
  // removal of the row from Supabase still requires a manual SQL delete.
  if (p.deleted === true) return null;

  const name = (p.name || p.name_en || p.nameFa || p.name_fa || '').trim();
  if (!name) return null;

  const brand = (p.brand || p.brandFa || p.brand_fa || 'نامشخص').trim();
  const fid = p.fragranticaId != null ? String(p.fragranticaId).trim() : '';
  const id = String(p.id || '').trim() || fid;
  let slug = id;
  if (!slug) {
    const brandSlug = slugify(brand) || 'unknown';
    const nameSlug  = slugify(p.name_en || p.nameFa || name);
    slug = nameSlug ? brandSlug + '-' + nameSlug : brandSlug + '-' + hash6(brand + '|' + name);
  }

  const out = { id, slug, name, brand };

  // Persian name + brand (camelCase + snake_case aliases)
  if (p.nameFa || p.name_fa) out.nameFa = p.nameFa || p.name_fa;
  if (p.brandFa || p.brand_fa) out.brandFa = p.brandFa || p.brand_fa;

  // Concentration: normalise to short code (edp/edt/parfum/...). Accepts Fragrantica long form.
  const concRaw = p.conc || p.concentration;
  if (concRaw) out.conc = mapConc(concRaw);
  if (p.concentrationFa || p.conc_fa) out.concFa = p.concentrationFa || p.conc_fa;

  // Family (English key) + Persian family
  if (p.family) out.family = p.family;
  if (p.familyFa || p.family_fa) out.familyFa = p.familyFa || p.family_fa;
  else if (p.family2) out.family2 = p.family2;

  // Year
  const yr = Number(p.launch_year || p.year);
  if (Number.isFinite(yr) && yr > 0) out.year = yr;

  // Pyramid notes — accept BOTH the PWA schema (top/heart/base) AND the Fragrantica camelCase
  // schema (topNotes/middleNotes/baseNotes) plus snake_case and Persian aliases, then derive a
  // flat `notes` array used by algo.prepare() for similarity matching.
  const top = noteList(p.top, p.topNotes, p.top_notes, p['نت‌های ابتدایی']);
  const heart = noteList(p.heart, p.middleNotes, p.heart_notes, p['نت‌های میانی']);
  const base = noteList(p.base, p.baseNotes, p.base_notes, p['نت‌های پایانی']);
  if (top.length) out.top = top;
  if (heart.length) out.heart = heart;
  if (base.length) out.base = base;
  const flat = [...new Set([...top, ...heart, ...base, ...noteList(p.notes)])];
  if (flat.length) out.notes = flat;

  // Description (English + Persian; camelCase + snake_case aliases)
  if (p.desc || p.description) out.desc = p.desc || p.description;
  if (p.descriptionFa || p.description_fa) out.descriptionFa = p.descriptionFa || p.description_fa;
  if (p.short_description_fa) out.short_description_fa = p.short_description_fa;

  // Seasons / times / character / accords (camelCase + snake_case + Fragrantica timeOfDay)
  const seasons = noteList(p.seasons, p.primarySeason ? [p.primarySeason] : null);
  if (seasons.length) out.seasons = seasons;
  const times = noteList(p.times, p.timeOfDay ? [p.timeOfDay] : null);
  if (times.length) out.times = times;
  const character = noteList(p.character);
  if (character.length) out.character = character;
  if (Array.isArray(p.accords) && p.accords.length) out.accords = p.accords;
  if (Array.isArray(p.tags) && p.tags.length) out.tags = p.tags;
  if (Array.isArray(p.aliases) && p.aliases.length) out.aliases = p.aliases;

  // Perfumers (array, or a single `perfumer` string from Fragrantica)
  const perf = noteList(p.perfumers, p.perfumer ? [p.perfumer] : null);
  if (perf.length) out.perfumers = perf;

  // Rating (Fragrantica 0..5 + vote count)
  const rating = Number(p.rating);
  if (Number.isFinite(rating) && rating > 0) out.rating = rating;
  const votes = Number(p.ratingVotes || p.rating_votes);
  if (Number.isFinite(votes) && votes > 0) out.ratingVotes = votes;

  // Images — accept images[], image, imageUrl (Fragrantica single URL) and snake_case.
  // Only HTTPS URLs survive (the PWA's repo.isImageUrl() filter rejects http anyway).
  const imgs = [];
  if (Array.isArray(p.images)) imgs.push(...p.images);
  if (typeof p.image === 'string') imgs.push(p.image);
  if (typeof p.imageUrl === 'string') imgs.push(p.imageUrl);
  if (typeof p.image_url === 'string') imgs.push(p.image_url);
  const cleanImgs = [...new Set(imgs.filter(u => typeof u === 'string' && u.startsWith('https://')))];
  if (cleanImgs.length) { out.images = cleanImgs; out.image = cleanImgs[0]; }

  // Fragrantica linkage (lets the merge script match records by id across runs)
  if (fid) out.fragranticaId = fid;
  if (p.fragranticaUrl) out.fragranticaUrl = p.fragranticaUrl;

  // Country
  if (p.country) out.country = p.country;
  else if (p.country_fa || p.countryFa) out.countryFa = p.country_fa || p.countryFa;

  // Auxiliary UI metadata (sizes, gender, longevity, sillage) — small, useful for the detail view
  if (Array.isArray(p.sizes) && p.sizes.length) out.sizes = p.sizes;
  if (p.gender) out.gender = p.gender;
  else if (p.genderFa || p.gender_fa) out.genderFa = p.genderFa || p.gender_fa;
  if (typeof p.longevity === 'number') out.longevity = p.longevity;
  if (typeof p.sillage === 'number') out.sillage = p.sillage;
  if (p.price_irt || p.priceIrt) out.priceIrt = p.price_irt || p.priceIrt;

  return out;
}

const items = all.map(toPwaRecord).filter(Boolean);
console.log(`Valid perfume records: ${items.length} (skipped ${all.length - items.length} auxiliary rows)`);
if (!items.length) { console.error('No valid perfume records after mapping.'); process.exit(5); }

// Ranked records first (stable), unranked after — improves default sort performance
items.sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9));

await mkdir(resolve(ROOT, 'data'), { recursive: true });

/* ---- remove old chunk files ---- */
for (const n of await readdir(resolve(ROOT, 'data'))) {
  if (/^perfumes-\d+\.json$/.test(n)) await unlink(resolve(ROOT, 'data', n));
}

/* ---- write chunked files (500 per chunk, minified) ---- */
const CHUNK_SIZE = 500;
const chunks = [];
for (let i = 0; i < items.length; i += CHUNK_SIZE) {
  const file = `perfumes-${String(Math.floor(i / CHUNK_SIZE) + 1).padStart(2, '0')}.json`;
  const part = items.slice(i, i + CHUNK_SIZE);
  await writeFile(resolve(ROOT, 'data', file), JSON.stringify(part));
  chunks.push({ file, count: part.length, start: i + 1, end: i + part.length });
}

await writeFile(resolve(ROOT, 'data', 'perfumes.json'), JSON.stringify(items));

const manifest = {
  total: items.length,
  chunk_size: CHUNK_SIZE,
  chunks,
  watermark: updatedAtMax || new Date().toISOString(),
  generatedAt: new Date().toISOString(),
};
await writeFile(resolve(ROOT, 'data', 'manifest.json'), JSON.stringify(manifest));

const brands = new Set(items.map(p => p.brand).filter(Boolean));
const families = new Set(items.flatMap(p => [p.family, p.familyFa]).filter(Boolean));
const appVersion = (cfgSrc.match(/version:\s*'([^']+)'/) || [])[1] || 'unknown';
const meta = {
  generatedAt: new Date().toISOString(),
  count: items.length,
  brands: brands.size,
  families: families.size,
  deletedCount: items.filter(p => p.deleted).length,
  withNotes: items.filter(p => (p.notes && p.notes.length) || (p.top && p.top.length)).length,
  withImages: items.filter(p => p.image || (p.images && p.images.length)).length,
  source: 'supabase-fetched-to-repo',
  appVersion,
  watermark: manifest.watermark,
};
await writeFile(resolve(ROOT, 'data', 'meta.json'), JSON.stringify(meta));

const avgBytes = Math.round(JSON.stringify(items).length / items.length);
console.log('');
console.log(`✓ Wrote ${items.length} records in ${chunks.length} chunks (avg ${avgBytes} bytes/record)`);
console.log(`  Brands: ${brands.size} · Families: ${families.size} · With notes: ${meta.withNotes} · With images: ${meta.withImages} · Soft-deleted: ${meta.deletedCount}`);
console.log(`  Watermark: ${manifest.watermark}`);
console.log(`  Files: data/manifest.json, data/perfumes-01.json … data/perfumes-${String(chunks.length).padStart(2, '0')}.json`);
