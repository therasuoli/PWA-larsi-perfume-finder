/* Data repository: the catalogue is the bundled JSON in data/ (chunks listed by data/manifest.json),
   with a local IndexedDB cache for instant/offline boot + off-main-thread parsing via a Web Worker.
   v9.0: Supabase removed — no live fetch, no delta sync. Freshness = manifest watermark check
   (isCacheStale → clearCache → loadBundled). Soft-deleted records (payload.deleted) still honoured. */
(function () {
  'use strict';
  const LPF = (window.LPF = window.LPF || {});
  const cfg = LPF.config;
  const FA = LPF.fa;

  /* ---------- helpers ---------- */
  const list = v => (Array.isArray(v) ? v : String(v || '').split(/[;|]/)).map(x => (typeof x === 'object' && x ? x.name || x.note || x.title || '' : String(x)).trim()).filter(Boolean);
  const slugOf = (url, fb) => { try { return new URL(url).pathname.split('/').filter(Boolean).pop() || fb; } catch { return fb; } };
  const prepare = p => LPF.algo.prepare(p, FA);

  /* ---------- off-main-thread preparation ---------- */
  let worker = null, workerBroken = false, workerSeq = 0;
  const workerJobs = new Map();
  function getWorker() {
    if (workerBroken || typeof Worker === 'undefined') return null;
    if (worker) return worker;
    try {
      worker = new Worker('js/worker-catalog.js');
      worker.onmessage = e => { const d = e.data || {}; const job = workerJobs.get(d.id); if (!job) return; workerJobs.delete(d.id); d.error ? job.reject(new Error(d.error)) : job.resolve(d.items); };
      worker.onerror = () => { workerBroken = true; workerJobs.forEach(j => j.reject(new Error('worker-error'))); workerJobs.clear(); try { worker.terminate(); } catch { } worker = null; };
    } catch { workerBroken = true; return null; }
    return worker;
  }
  function prepareAll(rawItems) {
    const w = getWorker();
    if (!w) return Promise.resolve(rawItems.map(prepare)); // graceful fallback: prepare on the main thread
    return new Promise((resolve, reject) => {
      const id = ++workerSeq;
      const timer = setTimeout(() => { workerJobs.delete(id); reject(new Error('worker-timeout')); }, 20000);
      workerJobs.set(id, { resolve: items => { clearTimeout(timer); resolve(items); }, reject: err => { clearTimeout(timer); reject(err); } });
      try { w.postMessage({ id, items: rawItems }); } catch (err) { clearTimeout(timer); workerJobs.delete(id); reject(err); }
    }).catch(() => rawItems.map(prepare)); // never let a worker failure break a catalogue load
  }

  /* ---------- IndexedDB cache ---------- */
  const CACHE_DB = 'lpf-catalog-cache-v1', CACHE_STORE = 'catalog';
  function openCacheDB() {
    if (!('indexedDB' in window)) return Promise.resolve(null);
    return new Promise(resolve => {
      const req = indexedDB.open(CACHE_DB, 1);
      req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains(CACHE_STORE)) db.createObjectStore(CACHE_STORE); };
      req.onsuccess = () => resolve(req.result); req.onerror = () => resolve(null); req.onblocked = () => resolve(null);
    });
  }
  async function cacheRead() {
    const db = await openCacheDB(); if (!db) return null;
    return new Promise(resolve => { const tx = db.transaction(CACHE_STORE, 'readonly'); const req = tx.objectStore(CACHE_STORE).get('catalog'); req.onsuccess = () => { db.close(); resolve(req.result || null); }; req.onerror = () => { db.close(); resolve(null); }; });
  }
  async function cacheWrite(items, watermark) {
    const db = await openCacheDB(); if (!db) return false;
    return new Promise(resolve => { const tx = db.transaction(CACHE_STORE, 'readwrite'); tx.objectStore(CACHE_STORE).put({ updatedAt: Date.now(), watermark: watermark || '', items }, 'catalog'); tx.oncomplete = () => { db.close(); resolve(true); }; tx.onerror = tx.onabort = () => { db.close(); resolve(false); }; });
  }
  async function cacheClear() {
    const db = await openCacheDB(); if (!db) return false;
    return new Promise(resolve => { const tx = db.transaction(CACHE_STORE, 'readwrite'); tx.objectStore(CACHE_STORE).delete('catalog'); tx.oncomplete = () => { db.close(); resolve(true); }; tx.onerror = tx.onabort = () => { db.close(); resolve(false); }; });
  }

  /* (v9.0: Supabase REST helpers removed — the catalogue is bundled JSON in data/, no live fetch.) */

  /* ---------- catalogue API ---------- */
  const catalog = {
    meta: null, source: 'bundled-json',
    /** Instant cache read; sets catalog.meta and returns prepared items (or null). */
    async loadCache() {
      const cached = await cacheRead();
      if (!cached || !Array.isArray(cached.items) || !cached.items.length) return null;
      catalog.meta = { total: cached.items.length, source: 'indexeddb', updatedAt: cached.updatedAt, watermark: cached.watermark || '' };
      return cached.items;
    },
    /** Drop the IndexedDB catalogue cache. Called when the manifest watermark changed (new
     *  products extracted) so the next load fetches fresh chunks instead of serving stale.
     *  v10.2 fix: removed the duplicate method-form declaration here — the object literal
     *  below also declares `clearCache: cacheClear` (both were identical; the duplicate
     *  silently overrode this one and would drift if either copy were edited). */
    /** Compare the cached catalogue watermark against the live manifest watermark. Returns true
     *  only when both are non-empty AND differ — i.e. new products landed since the cache was
     *  seeded. A fresh browser (empty cached watermark) isn't stale; a network failure isn't
     *  stale either (don't clear the cache when offline + we can't confirm a change). */
    async isCacheStale() {
      try {
        const cached = await cacheRead();
        const cachedWm = (cached && cached.watermark) || '';
        const res = await fetch('data/manifest.json', { cache: 'no-cache' });
        if (!res.ok) return false;
        const manifest = await res.json();
        const liveWm = (manifest && manifest.watermark) || '';
        return !!(cachedWm && liveWm && cachedWm !== liveWm);
      } catch { return false; }
    },
    /** Load the catalogue from the chunked JSON files bundled in the repo (data/perfumes-NN.json).
     *  This is the FASTEST source on GitHub Pages because the files are served from the CDN
     *  alongside the rest of the app — no network round-trip to Supabase. Falls back to null
     *  if the manifest can't be loaded (e.g. running locally without data/ files). */
    async loadBundled() {
      try {
        const res = await fetch('data/manifest.json', { cache: 'no-cache' });
        if (!res.ok) return null;
        const manifest = await res.json();
        if (!manifest || !Array.isArray(manifest.chunks) || !manifest.chunks.length) return null;
        // Fetch all chunks in parallel — total ~3MB over HTTP/2 = ~100ms on GitHub Pages CDN
        const parts = await Promise.all(manifest.chunks.map(async c => {
          const r = await fetch('data/' + c.file);
          if (!r.ok) throw new Error('bundled-chunk-failed: ' + c.file);
          return r.json();
        }));
        const items = parts.flat();
        if (!items.length) return null;
        const prepared = await prepareAll(items);
        catalog.meta = {
          total: prepared.length,
          source: 'bundled-json',
          updatedAt: Date.now(),
          watermark: manifest.watermark || '',
        };
        catalog.source = 'bundled-json';
        // Seed the IndexedDB cache so future loads are instant and offline-friendly
        cacheWrite(prepared, manifest.watermark || '').catch(() => { });
        return prepared;
      } catch (e) {
        // Likely a network error or the manifest doesn't exist yet (first deploy without data/)
        return null;
      }
    },
    clearCache: cacheClear,
    prepare
  };

  /* ---------- Images ---------- */
  const isImageUrl = s => {
    if (typeof s !== 'string' || !s.startsWith('https://')) return false;
    try { const u = new URL(s); return u.protocol === 'https:' && (/\.(png|jpe?g|webp|avif)(\?.*)?$/i.test(u.pathname) || u.pathname.startsWith('/storage/')); } catch { return false; }
  };
  const images = {
    get(p) {
      const candidates = [p.image, p.image_url, p.imageUrl, p.photo, p.photo_url, p.primary_image, p.cover, p.image && (p.image.primary || p.image.src || p.image.url), p.image && p.image.gallery, ...(Array.isArray(p.images) ? p.images : [])].flat();
      const found = candidates.map(x => typeof x === 'string' ? x : x && (x.url || x.image || x.src)).find(isImageUrl);
      // Derive the Fragrantica thumbnail URL from the perfume's id when no explicit image is
      // stored. Fragrantica serves every perfume page a thumbnail at
      // https://fimgs.net/mdimg/perfume-thumbs/375x500.{id}.jpg.
      const id = p.fragranticaId || (p.fragranticaUrl && String(p.fragranticaUrl).match(/-(\d+)\.html/) || [])[1];
      const derived = id ? `https://fimgs.net/mdimg/perfume-thumbs/375x500.${id}.jpg` : '';
      const url = found || derived;
      if (!url) return '';
      // Route fimgs.net through the images.weserv.nl proxy (Cloudflare-backed image CDN that
      // re-fetches + caches the image WITH CORS headers). fimgs.net itself is (a) frequently
      // blocked in Iran — the app's primary audience — so product images silently failed for
      // ~all users there, and (b) sends no CORS headers so any canvas read taints. weserv fixes
      // both + is faster (CDN edge cache). Verified: returns the identical JPEG at 200.
      if (url.includes('fimgs.net')) return 'https://images.weserv.nl/?url=' + url.replace(/^https?:\/\//, '');
      return url;
    },
    gallery(p) { const g = Array.isArray(p.images) ? p.images : (Array.isArray(p.gallery) ? p.gallery : (p.image && Array.isArray(p.image.gallery) ? p.image.gallery : [])); return g.map(x => typeof x === 'string' ? x : x && (x.url || x.image || x.src)).filter(isImageUrl); },
    isImageUrl
  };

  LPF.repo = { catalog, images, list, slugOf, prepare };
})();
