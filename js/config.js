/* Larsi Perfume Finder — configuration (single source of truth for version, links and endpoints)
   SECURITY: no secrets live here — not in the browser, not in the repo, not in any env var. The AI
   engine is Puter.js, which authenticates the END USER via Puter's own sign-in (User-Pays) and
   calls the models from its own backend; the PWA holds no key. The catalogue is the bundled JSON
   in data/ (no Supabase, no Cloudflare Worker, no Vercel relay — all removed in v10.0). */
(function () {
  'use strict';
  const LPF = (window.LPF = window.LPF || {});
  LPF.config = {
    name: 'Larsi Perfume Finder',
    nameFa: 'لارسی پرفیوم فایندر',
    version: '11.0',
    versionFa: '۱۱٫۰',
    releaseFa: 'دی ۱۴۰۵ · نسخه ۱۱٫۰: بازطراحی صفحهٔ اصلی و هیرو («آئورا آتلیه»: لکه‌های نور متحرک، شیشهٔ مات، کارت عطر روز با اسکریم خوانا و نشانگر اسلاید)، بهینه‌سازی تولبار کشف (دکمهٔ هوشمند درون نوار جستجو + گروه بخش‌نمایی فیلتر/مرتب‌سازی) و رفع ۹ خطای واقعی کد',
    releaseISO: '2026-12-19',
    author: 'هادی رسولی',
    /* Store link intentionally disabled. No code path may build a store link while enabled === false. */
    store: { enabled: false, url: '' },
    /* DATA_VERSION: when this changes, boot.js clears the IndexedDB catalogue cache + all Service
     * Worker caches on next load. Bump whenever the database is rebuilt or its shape changes.
     * Unchanged in v10.0 — the Puter migration is an AI-engine change, not a data-shape change, so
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
    // v10.0: Puter.js is the ONLY AI provider. The browser loads the Puter SDK (js.puter.com/v2)
    // + calls puter.ai.chat via the centralized AI Service (js/ai-service.js). No browser-held
    // secret — Puter authenticates the end user + bills usage to their Puter account (User-Pays).
    // The local rule-based engine is the fallback when Puter errors or the user declines sign-in.
    agent: { enabled: true, ai: true },
    // v10.0: Puter.js AI config. textModel null → Puter's default model (always works). visionModel
    // is a vision-capable model; if the string is wrong/deprecated, ai-service.js retries once with
    // 'gpt-4o' (universally vision-capable). Override here to pin a specific model.
    ai: {
      textModel: null,        // null = Puter default
      visionModel: 'gpt-4o'   // vision-capable; ai-service.js falls back to this on model errors too
    },
    /* Bumped storagePrefix from v5 to v6 to force-clear all old personal data keys.
     * The store.js migrate() function copies over favourites/wardrobe/ratings. */
    storagePrefix: 'lpf:v6:',
    docs: { changelog: 'CHANGELOG.md' },
    changelog: []
  };
})();
