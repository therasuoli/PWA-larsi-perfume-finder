/* Larsi Perfume Finder — configuration (single source of truth for version, links and endpoints)
   SECURITY: only the public anon/publishable key lives here. The service-role key must NEVER
   be committed or shipped to the browser — it stays in Supabase secrets / GitHub Actions secrets. */
(function () {
  'use strict';
  const LPF = (window.LPF = window.LPF || {});
  LPF.config = {
    name: 'Larsi Perfume Finder',
    nameFa: 'لارسی پرفیوم فایندر',
    version: '8.15',
    versionFa: '۸٫۱۰',
    releaseFa: 'آذر ۱۴۰۵ · نسخه ۸٫۱۰: پروفایل بویایی ۷محوره + moodScore، جستجوی این‌دکس‌شده با تحمل غلط، دستیار با CONTEXT واقعی، کش هوشمند خودکار',
    releaseISO: '2026-12-02',
    author: 'هادی رسولی',
    /* Store link intentionally disabled. No code path may build a store link while enabled === false. */
    store: { enabled: false, url: '' },
    /* Cache freshness window. The PWA fetches a delta from Supabase only when the cache
     * is older than this. Lower = fresher data + more network traffic; higher = faster
     * first paint + less traffic. The fallback for offline users is always the last
     * cached version, regardless of age, so this only controls the "is the cache fresh
     * enough to skip the sync?" decision. */
    data: { syncIntervalHours: 1 },
    /* DATA_VERSION: When this changes, the app automatically clears IndexedDB cache
     * and Service Worker cache on next load. Bump this whenever the database is
     * rebuilt or significantly changed. Bumped 2026-12-02: Phase 2 added p._prof (olfactory
     * vector) to prepared items — old IndexedDB caches seeded before this lack _prof, so
     * moodScore/weather/agent would break until the cache was re-seeded. This bump forces a
     * one-time clear so every user gets fresh prepared items with the profile. */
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
    agent: { enabled: true, puter: true, gemini: true },  // v8.15: Gemini primary via GitHub Action proxy (key in GitHub Secret); Puter = local fallback
    supabase: {
      url: 'https://eixzihvihoammvremxrl.supabase.co',
      anonKey: 'sb_publishable_7OdhTeZxaRGSBDSutX4vxw_yZ4aiBjl',
      table: 'perfumes',
      pageSize: 1000,
      timeoutMs: 8000,
      functionsBase: 'https://eixzihvihoammvremxrl.supabase.co/functions/v1'
    },
    // v8.15: GitHub repo for the Gemini Action proxy. The browser POSTs repository_dispatch to
    // api.github.com/repos/{repo}/dispatches + polls .../contents/{rid}.json?ref=gemini-cache.
    github: {
      repo: 'therasuoli/PWA-larsi-perfume-finder',
      cacheBranch: 'gemini-cache'
    },
    /* Bumped storagePrefix from v5 to v6 to force-clear all old personal data keys.
     * The store.js migrate() function will copy over favourites/wardrobe/ratings. */
    storagePrefix: 'lpf:v6:',
    docs: { changelog: 'CHANGELOG.md' },
    changelog: []
  };
})();
