/* Larsi Perfume Finder — configuration (single source of truth for version, links and endpoints)
   SECURITY: no secrets live here. The Gemini API key stays only in the Cloudflare Worker secret
   GEMINI_API_KEY (set via the dashboard or the deploy-worker GitHub Action) — never in the browser
   or the repo. Supabase was removed in v9.0; the catalogue is the bundled JSON in data/. */
(function () {
  'use strict';
  const LPF = (window.LPF = window.LPF || {});
  LPF.config = {
    name: 'Larsi Perfume Finder',
    nameFa: 'لارسی پرفیوم فایندر',
    version: '9.0',
    versionFa: '۹٫۰',
    releaseFa: 'آذر ۱۴۰۵ · نسخه ۹٫۰: حذف Supabase و Puter، پروکسی Gemini روی Cloudflare Worker با محدودیت نرخ و اعتبارسنجی، کلید Gemini فقط در Secretهای Worker، شناسایی تصویر با Gemini Vision',
    releaseISO: '2026-12-03',
    author: 'هادی رسولی',
    /* Store link intentionally disabled. No code path may build a store link while enabled === false. */
    store: { enabled: false, url: '' },
    /* DATA_VERSION: when this changes, boot.js clears the IndexedDB catalogue cache + all Service
     * Worker caches on next load. Bump whenever the database is rebuilt or its shape changes.
     * Unchanged in v9.0 — removing Supabase is a transport change, not a data-shape change, so
     * returning users keep their cached catalogue (the prepared-item shape is identical). */
    dataVersion: 'olfactory-profile-2026-12',
    fonts: {
      default: 'vazir',
      keys: { vazir: 'وزیرمتن', naskh: 'نوتو نسخ', system: 'فونت سیستم' }
    },
    weather: {
      latitude: 29.5918, longitude: 52.5836, // شیراز
      cacheMinutes: 15,
      refreshMinutes: 30
    },
    // v9.0: Gemini is the ONLY AI provider. The browser calls the Cloudflare Worker (no browser-held
    // secret); the Worker holds GEMINI_API_KEY + enforces origin allowlist + per-IP rate limit +
    // payload validation. Puter + the manual key/APP_TOKEN settings were removed. The local
    // rule-based engine is the fallback when Gemini errors.
    agent: { enabled: true, gemini: true },
    // v9.0: Cloudflare Worker that proxies Gemini from Cloudflare's edge (non-Iran IP → bypasses
    // the geo-block, no VPN). The browser POSTs a Gemini payload here (NO token); the Worker
    // validates the Origin header, rate-limits per IP, and holds the GEMINI_API_KEY secret.
    // Source: worker/index.js. Deploy: .github/workflows/deploy-worker.yml (wrangler).
    gemini: {
      workerUrl: 'https://larsi-gemini.didav2ry.workers.dev'
    },
    /* Bumped storagePrefix from v5 to v6 to force-clear all old personal data keys.
     * The store.js migrate() function copies over favourites/wardrobe/ratings. */
    storagePrefix: 'lpf:v6:',
    docs: { changelog: 'CHANGELOG.md' },
    changelog: []
  };
})();
