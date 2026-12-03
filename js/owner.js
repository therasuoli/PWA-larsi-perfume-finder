/* Larsi Perfume Finder — owner console (v9.0).
   Unlisted page (owner.html). v9.0: Supabase removed — the bank-upload Edge Function is gone.
   Catalogue updates now flow through the build scripts (scripts/build-data.mjs → data/perfumes-*.json)
   + a git commit, deployed by GitHub Pages. This console keeps the local file preview + analytics;
   the upload/delete buttons explain the new path. No secrets reach the browser. */
(function () {
  'use strict';
  const LPF = window.LPF, cfg = LPF.config, algo = LPF.algo;
  const $ = s => document.querySelector(s);
  const fa = n => Number(n || 0).toLocaleString('fa-IR');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let toastTimer;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3000); }
  function status(msg, error) { const el = $('#bankDevStatus'); el.textContent = msg; el.classList.toggle('error', !!error); }

  const state = { file: null, rows: [] };

  /* ---- local SheetJS (pinned copy in the repo, lazy-loaded only for this page) ---- */
  let xlsxPromise = null;
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (xlsxPromise) return xlsxPromise;
    xlsxPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'lib/xlsx/xlsx.full.min.js'; s.async = true;
      s.onload = () => window.XLSX ? resolve(window.XLSX) : reject(new Error('کتابخانه Excel بارگذاری نشد'));
      s.onerror = () => { xlsxPromise = null; reject(new Error('دریافت کتابخانه Excel ناموفق بود')); };
      document.head.appendChild(s);
    });
    return xlsxPromise;
  }

  /* ---- file → normalised records ---- */
  async function readRecords(file) {
    if (!file) throw new Error('ابتدا فایل را انتخاب کن');
    if (file.size > 10 * 1024 * 1024) throw new Error('حجم فایل بیشتر از ۱۰ مگابایت است');
    const ext = file.name.split('.').pop().toLowerCase();
    let rawRows;
    if (ext === 'json') {
      const data = JSON.parse(await file.text());
      rawRows = Array.isArray(data) ? data : data.perfumes || data.items || data.data;
    } else if (ext === 'csv') {
      rawRows = algo.bankParseCSV(await file.text());
    } else if (ext === 'xlsx' || ext === 'xls') {
      const XLSX = await loadXlsx();
      const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      rawRows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { defval: '' });
    } else throw new Error('فرمت فایل پشتیبانی نمی‌شود');
    if (!Array.isArray(rawRows)) throw new Error('ساختار فایل باید آرایه عطرها یا جدول باشد');
    const records = algo.bankNormalizeAll(rawRows);
    if (!records.length) throw new Error('هیچ رکورد معتبر دارای نام عطر پیدا نشد');
    return records;
  }

  /* ---- catalogue management (v9.0: Supabase removed) ----
   * The bank-upload Edge Function + the Supabase backend are gone. Catalogue updates now happen via
   * the build scripts (scripts/build-data.mjs reads the enriched JSON → writes data/perfumes-*.json
   * chunks) + a git commit, deployed by GitHub Pages. The owner console keeps the local file
   * preview (parse + validate, no network) so the owner can sanity-check a batch before committing;
   * the "upload" + "delete" buttons now explain the new path instead of calling a dead endpoint. */

  /* ---- bindings ---- */
  const bankFile = $('#bankFile');
  if (bankFile) {
    bankFile.addEventListener('change', e => {
      state.file = e.target.files[0] || null;
      const previewBtn = $('#bankPreviewBtn'), uploadBtn = $('#bankUploadBtn');
      if (previewBtn) previewBtn.disabled = !state.file;
      if (uploadBtn) uploadBtn.disabled = true;
      const info = $('#bankFileInfo');
      if (info) info.textContent = state.file ? `${state.file.name} · ${fa(Math.round(state.file.size / 1024))} کیلوبایت` : 'فایلی انتخاب نشده است.';
      state.rows = [];
      status(state.file ? 'فایل انتخاب شد؛ برای بررسی روی «پیش‌نمایش و شمارش» بزن.' : 'هنوز فایلی انتخاب نشده است.');
    });
    const previewBtn = $('#bankPreviewBtn');
    if (previewBtn) previewBtn.addEventListener('click', async () => {
      try {
        state.rows = await readRecords(state.file);
        const withNotes = state.rows.filter(p => (p.top || []).length + (p.heart || []).length + (p.base || []).length || (p.notes || []).length).length;
        status(`${fa(state.rows.length)} رکورد معتبر (${fa(withNotes)} دارای نت). ارسال به سرور حذف شده — برای ثبت، خروجی build-data را commit کن.`);
      } catch (e) { status('خطا: ' + e.message, true); }
    });
    const uploadBtn = $('#bankUploadBtn');
    if (uploadBtn) uploadBtn.addEventListener('click', () => {
      status('در نسخه ۹٫۰ ارسال به سرور (Supabase) حذف شد. مسیر جدید: scripts/build-data.mjs → data/perfumes-*.json → git commit → GitHub Pages.', true);
      toast('ارسال غیرفعال است — از اسکریپت‌ها و git استفاده کن');
    });
  }
  const deleteBtn = $('#deleteBtn');
  if (deleteBtn) deleteBtn.addEventListener('click', () => {
    status('حذف نرم روی سرور حذف شد (Supabase برداشته شد). برای حذف عطر، رکورد را از data/perfumes-*.json پاک کن و commit کن.', true);
    toast('حذف غیرفعال است — از git استفاده کن');
  });

  /* ---- local analytics viewer (no cookies, per-device) ---- */
  function drawAnalytics() {
    const el = $('#analyticsSummary'); if (!el || !LPF.analytics) return;
    const s = LPF.analytics.summary();
    const row = (k, v) => `<tr><td>${esc(k)}</td><td style="text-align:end;font-weight:700">${fa(v)}</td></tr>`;
    el.innerHTML = `<table class="cmp-table" style="min-width:0;border:0"><thead><tr><th colspan="2">از ${esc(s.since.slice(0, 10))} · ${fa(s.events)} رویداد اخیر</th></tr></thead><tbody>
      ${row('جست‌وجوها', s.totals.searches)}${row('جست‌وجوهای بدون نتیجه', s.totals.emptySearches)}${row('باز شدن جزئیات', s.totals.detailOpens)}${row('پیام‌های دستیار', s.totals.agentMessages)}${row('راهنمای هدیه', s.totals.giftGuides)}${row('اشتراک کمد', s.totals.sharedWardrobes)}
      </tbody></table>
      ${s.topQueries.length ? `<h3 style="margin-top:14px">پرتکرارترین جست‌وجوها</h3><div class="chips">${s.topQueries.map(([q, n]) => `<span class="chip" style="pointer-events:none">${esc(q)} · ${fa(n)}</span>`).join('')}</div>` : ''}
      ${s.topPerfumes.length ? `<h3 style="margin-top:8px">پربازدیدترین عطرها</h3><div class="chips">${s.topPerfumes.map(([id, n]) => `<span class="chip" style="pointer-events:none;direction:ltr">${esc(id)} · ${fa(n)}</span>`).join('')}</div>` : ''}`;
  }
  if (LPF.analytics) {
    drawAnalytics();
    $('#analyticsRefresh').addEventListener('click', drawAnalytics);
    $('#analyticsReset').addEventListener('click', () => { LPF.analytics.reset(); drawAnalytics(); toast('آمار این دستگاه پاک شد'); });
  }

  // v8.5: Extraction brand list — fetch data/extraction-brands.txt + render as searchable tags.
  // Makes the owner's curated 312-brand list visible in the console so they can confirm their
  // brands are wired into the weekly Fragrantica sync (the file IS the --brands-file source).
  (async () => {
    const tags = $('#brandTags'), search = $('#brandSearch'), count = $('#brandCount');
    if (!tags || !search || !count) return;
    let brands = [];
    try {
      const res = await fetch('data/extraction-brands.txt?v=' + (cfg.version || Date.now()));
      if (!res.ok) throw new Error(String(res.status));
      brands = (await res.text()).split('\n').map(s => s.trim()).filter(Boolean);
    } catch (e) {
      tags.innerHTML = '<p class="hint" style="color:var(--acc)">بارگذاری فهرست برندها ناموفق بود: ' + esc(String(e.message || e)) + '</p>';
      return;
    }
    count.textContent = fa(brands.length) + ' برند';
    const render = (q) => {
      const needle = q.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
      const list = needle ? brands.filter(b => b.toLowerCase().replace(/[^a-z0-9]+/g, '').includes(needle)) : brands;
      tags.innerHTML = list.map(b => `<span class="chip brand-tag" role="listitem" style="pointer-events:none;direction:ltr">${esc(b.replace(/-/g, ' '))}</span>`).join('');
      count.textContent = fa(list.length) + (needle ? ' از ' + fa(brands.length) : '') + ' برند';
    };
    render('');
    search.addEventListener('input', () => render(search.value));
  })();
})();
