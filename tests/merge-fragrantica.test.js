import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFile, writeFile, mkdir, rm, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const MERGE = resolve(ROOT, 'scripts/merge-fragrantica-into-catalog.mjs');
const FIXTURE = resolve(ROOT, 'tests/fixtures/merge-test');

const SAUVAGE_URL = 'https://www.fragrantica.com/perfume/Dior/Sauvage-100.html';
const BLEU_URL = 'https://www.fragrantica.com/perfume/Chanel/Bleu-200.html';

async function runMerge() {
  const res = spawnSync(process.execPath, [MERGE, '--data-dir', resolve(FIXTURE, 'data')], {
    encoding: 'utf8',
    cwd: ROOT,
  });
  if (res.status !== 0) throw new Error('merge failed: ' + (res.stderr || res.stdout).slice(-500));
  return res.stdout;
}

async function readCatalog() {
  const p = resolve(FIXTURE, 'data/perfumes.json');
  if (existsSync(p)) return JSON.parse(await readFile(p, 'utf8'));
  // fall back to chunks if perfumes.json absent
  const dir = resolve(FIXTURE, 'data');
  const files = (await readdir(dir)).filter(f => /^perfumes-\d+\.json$/.test(f)).sort();
  const out = [];
  for (const f of files) out.push(...JSON.parse(await readFile(resolve(dir, f), 'utf8')));
  return out;
}

beforeAll(async () => {
  await rm(FIXTURE, { recursive: true, force: true });
  await mkdir(resolve(FIXTURE, 'data'), { recursive: true });
});

afterAll(async () => { await rm(FIXTURE, { recursive: true, force: true }); });

describe('merge-fragrantica-into-catalog', () => {
  it('merges duplicate-fid records (keeps owner id, takes richer fields)', async () => {
    // extracted: the real Fragrantica record for fid 100
    const extracted = [
      {
        fragranticaId: 100, brand: 'Dior', name: 'Sauvage',
        rating: 4.5, ratingVotes: 2000,
        accords: [{ nameEn: 'woody', nameFa: 'چوبی', percent: 100 }],
        topNotes: ['Bergamot'], middleNotes: ['Lavender'], baseNotes: ['Cedar'],
        fragranticaUrl: SAUVAGE_URL,
      },
      {
        fragranticaId: 200, brand: 'Chanel', name: 'Bleu',
        rating: 4.2, ratingVotes: 1500,
        accords: [{ nameEn: 'citrus', nameFa: 'مرکبات', percent: 100 }],
        topNotes: ['Lemon'], middleNotes: ['Mint'], baseNotes: ['Sandalwood'],
        fragranticaUrl: BLEU_URL,
      },
    ];
    // catalog: an owner-imported STUB with the SAME fid (100) but different brand spelling +
    // no volatile data — this is the "duplicate-fid stub" the audit flagged. Plus a stale record
    // (fid 200) with an OLD rating 3.0 to verify volatile overwrite.
    const catalog = [
      { id: 'owner-sauvage', slug: 'sauvage-dior', brand: 'Dior', name: 'Sauvage',
        fragranticaId: '100', fragranticaUrl: SAUVAGE_URL, deleted: false },  // stub: no accords/top/rating
      { id: '200', slug: 'bleu-chanel', brand: 'Chanel', name: 'Bleu',
        fragranticaId: '200', rating: 3.0, ratingVotes: 100,
        accords: [{ nameEn: 'citrus', percent: 80 }], top: ['OldTop'],
        fragranticaUrl: BLEU_URL, deleted: false },  // stale rating + thinner accords
    ];
    await writeFile(resolve(FIXTURE, 'data/fragrantica-extracted.json'), JSON.stringify(extracted));
    await writeFile(resolve(FIXTURE, 'data/perfumes.json'), JSON.stringify(catalog));

    await runMerge();
    const out = await readCatalog();

    // fid 100: the stub + the fragrantica record were ONE physical perfume (same fid). After
    // fid-dedupe there must be a SINGLE record, with the OWNER id preserved (favourites key).
    const fid100 = out.filter(p => String(p.fragranticaId) === '100');
    expect(fid100.length, 'duplicate-fid records must be merged into one').toBe(1);
    expect(fid100[0].id, 'owner-style id must survive the fid-dedupe').toBe('owner-sauvage');
    expect(fid100[0].accords?.length, 'accords must be filled from the fragrantica record').toBeGreaterThan(0);
    expect(fid100[0].top?.length, 'top notes must be filled').toBeGreaterThan(0);

    // fid 200: the stale rating 3.0 must be overwritten with the fresh 4.2 (volatile refresh).
    const fid200 = out.find(p => String(p.fragranticaId) === '200');
    expect(fid200.rating, 'stale rating must be refreshed to the extracted value 4.2').toBeCloseTo(4.2, 5);
    expect(fid200.ratingVotes, 'stale ratingVotes must be refreshed to 1500').toBe(1500);
    // accords: new has 1, old had 1 — asRich (>=) so overwrite with the richer (nameFa present) one
    expect(fid200.accords[0].nameFa, 'accords refreshed with nameFa from extracted').toBe('مرکبات');
  });

  it('is idempotent — a second merge run changes nothing', async () => {
    // snapshot the catalog after the first run (already done above)
    const before = JSON.stringify(await readCatalog());
    const out1 = await runMerge();
    const after = JSON.stringify(await readCatalog());
    expect(after, 'second merge must produce byte-identical catalog').toBe(before);
    expect(out1, 'second run must report no chunk rewrites').toMatch(/Chunks:.*0 rewritten/);
  });
});
