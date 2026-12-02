/* Larsi Perfume Finder — settings view (v8.2): font family, text size, theme, update check,
   about and disliked management. Personal data (favourites, wardrobe, ratings) is never touched
   by any of these tools. (The cache-clear, full-reset and intro-replay controls were removed in
   v8.2 — cache is now managed automatically via dataVersion + Service Worker version bumps, so
   manual cache controls are no longer needed and only confused users.) */
(function () {
  'use strict';
  const LPF = window.LPF, cfg = LPF.config, ST = LPF.store, S = ST.state, FA = LPF.fa;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const fa = FA.num;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  let toastFn = () => { };
  const catalog = { items: [], byId: new Map(), images: 0 };

  /* ================= theme / font / size ================= */
  const THEME_NAMES = { auto: 'پیروی از سیستم', dark: 'دارک', light: 'روشن', noir: 'شامپاینی (۲۰۲۶)', atelier: 'آتلیه' };
  const mqLight = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function applyTheme(pref, announce) {
    if (pref === 'sand') pref = 'dark';
    S.theme = pref; ST.saveTheme();
    // v7.9.6: mark that the user has explicitly chosen a theme, so boot.js won't migrate them again.
    try { localStorage.setItem('lpf:v5:themeChosen', JSON.stringify(true)); } catch (e) {}
    const eff = pref === 'auto' ? (mqLight && mqLight.matches ? 'light' : 'dark') : pref;
    const root = document.documentElement;
    root.dataset.theme = eff; root.dataset.themePref = pref;
    const meta = $('meta[name=theme-color]'); if (meta) meta.content = eff === 'light' ? '#E8EDE4' : eff === 'noir' ? '#0B0B0D' : eff === 'atelier' ? '#f7f3ec' : '#0E1F1B';
    $$('#themeSeg [data-theme-choice]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.themeChoice === pref)));
    if (announce) toastFn('تم: ' + (THEME_NAMES[pref] || pref));
  }
  function applyFont(v, save) {
    S.font = Math.min(150, Math.max(90, Math.round(v)));
    document.documentElement.style.setProperty('--fs', S.font / 100);
    const range = $('#fontRange'); if (range) range.value = S.font;
    const out = $('#fontOut'); if (out) out.textContent = fa(S.font) + '٪';
    if (save) ST.saveFont();
  }
  function applyFontFamily(f, save) {
    if (!['vazir', 'naskh', 'system'].includes(f)) f = 'vazir';
    S.fontFamily = f;
    document.documentElement.dataset.font = f;
    $$('#fontSeg [data-font-family]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.fontFamily === f)));
    if (save) ST.saveFontFamily();
  }

  /* ================= about ================= */
  function renderAbout() {
    const total = catalog.items.filter(p => !p.deleted).length;
    const brands = new Set(catalog.items.filter(p => !p.deleted && p.brand && p.brand !== 'نامشخص').map(p => p.brand)).size;
    const el = $('#aboutBody'); if (!el) return;
    el.innerHTML = `
      <div class="about-hero"><img src="icons/icon-192.png" alt="" width="84" height="84"><div>
        <h3>${cfg.nameFa} <span style="color:var(--mut);font-weight:400">(${esc(cfg.name)})</span></h3>
      </div></div>
      <p>لارسی، نخستین سوپراپلیکیشن هوشمند و دستیار خرید ادکلن در ایران است که با هدف ارتقای تجربه انتخاب و خرید عطر طراحی شده است.</p>
      <p>بانک اطلاعاتی این اپلیکیشن در آینده‌ای نزدیک به بیش از ۵۰۰ هزار نوع ادکلن و هزاران برند معتبر تکمیل خواهد شد. در نسخهٔ کنونی، ${fa(total)} عطر از ${fa(brands)} برند با ${fa(catalog.images)} تصویر در دسترس است.</p>
      <p><b>قابلیت‌های کلیدی:</b></p>
      <ul class="vision">
        <li>شناسایی ادکلن — آپلود عکس بطری و یافتن تطبیق در بانک</li>
        <li>پیشنهاد هوشمند و معرفی رایحه‌های مشابه یا نزدیک بر اساس فیلترها و نت‌های عطری</li>
        <li>چت زنده و ارائه پیشنهادات دقیق و شخصی‌سازی‌شده با دستیار هوشمند لارسی</li>
      </ul>
      <p>تمامی حقوق مادی و معنوی این اپلیکیشن متعلق به فروشگاه لارسی است. هرگونه کپی‌برداری از ایده و استفاده از اطلاعات این سوپراپلیکیشن پیگرد قانونی دارد.</p>`;
  }

  /* ================= update check (v7.9.15: real SW update + auto reload) ================= */
  async function checkUpdate() {
    const btn = $('#updateBtn');
    if (!('serviceWorker' in navigator)) { toastFn('مرورگر از به‌روزرسانی خودکار پشتیبانی نمی‌کند'); return; }
    btn.disabled = true; btn.textContent = 'در حال بررسی…';
    try {
      // Force the browser to re-fetch sw.js (bypassing HTTP cache) and check for a new version.
      const reg = await navigator.serviceWorker.getRegistration('./');
      if (reg) { try { await reg.update(); } catch { /* offline or no update */ } }
      let remote = cfg.version;
      try {
        const res = await fetch('sw.js?v=' + Date.now(), { cache: 'no-store' });
        if (res.ok) { const m = (await res.text()).match(/VERSION\s*=\s*'([^']+)'/); if (m) remote = m[1]; }
      } catch { /* offline: fall back to the registration check */ }
      const freshReg = await navigator.serviceWorker.getRegistration('./');
      const hasNewer = (remote !== cfg.version) || (freshReg && freshReg.waiting);
      if (hasNewer) {
        toastFn('نسخه جدید ' + remote + ' پیدا شد؛ در حال بارگذاری…');
        // Apply it for real: tell the waiting SW to skip waiting, then reload.
        const r = await navigator.serviceWorker.getRegistration('./');
        if (r && r.waiting) { r.waiting.postMessage({ type: 'SKIP_WAITING' }); }
        // Give the new SW a moment to activate, then hard-reload.
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
        setTimeout(() => location.reload(), 1200);
      } else {
        toastFn('برنامه به‌روز است (' + cfg.versionFa + ')');
        btn.disabled = false; btn.textContent = 'بررسی به‌روزرسانی';
      }
    } catch { toastFn('بررسی به‌روزرسانی انجام نشد؛ اتصال اینترنت را بررسی کن'); btn.disabled = false; btn.textContent = 'بررسی به‌روزرسانی'; }
  }

  /* ================= disliked management ================= */
  function renderDisliked() {
    const box = $('#dislikeBox'), list = $('#dislikeList');
    if (!box || !list) return;
    const ids = [...S.disliked];
    box.hidden = !ids.length;
    list.innerHTML = ids.map(id => {
      const p = catalog.byId.get(id);
      const label = p ? `${p.brand} — ${p.name}` : id;
      return `<div class="dislike-item"><span>${esc(label)}</span><button type="button" data-undislike="${esc(id)}" aria-label="نمایش دوباره ${esc(label)}"><svg class="ic"><use href="#i-trash"/></svg></button></div>`;
    }).join('');
  }

  /* ================= onboarding ================= */
  const SLIDES = [
    { k: 'WELCOME TO LARSI', h: 'امروز دلت چه بویی می‌خواهد؟', t: 'لارسی یک راهنمای فارسی برای دنیای عطر است؛ بانک بزرگ، جست‌وجوی هوشمند و دستیار شخصی — بدون ثبت‌نام.' },
    { k: 'SEARCH · EXPLORE', h: 'عطر را با هر نشانه‌ای پیدا کن', t: 'نام عطر، برند، نت یا حال و دل. جست‌وجوی هوشمند در بانکی بزرگ، عطر مناسب سلیقه‌ات را پیدا می‌کند.' },
    { k: 'AI · ASSISTANT', h: 'دستیار هوشمند لارسی، همراه تو', t: 'بگو چه می‌خواهی، با دلیل پیشنهاد می‌دهد. رایحه‌های مشابه، پیشنهاد روز و کشف تازه — همه با زبان طبیعی.' }
  ];
  function showOnboarding(force) {
    const root = $('#onboard'); if (!root) return;
    const seen = () => localStorage.getItem('lpf:onboarding') === 'done' || localStorage.getItem('lpf:onboarding:7.1.1') === 'done';
    if (!force && seen()) return;
    const markDone = () => { try { localStorage.setItem('lpf:onboarding', 'done'); } catch { } };
    let i = 0;
    const progressBar = $('#onboardProgressBar');
    const draw = () => {
      const x = SLIDES[i];
      $('#onboardKicker').textContent = x.k;
      $('#onboardTitle').textContent = x.h;
      $('#onboardText').textContent = x.t;
      $('#onboardNext').textContent = i === SLIDES.length - 1 ? 'شروع تجربه' : 'ادامه';
      $('#onboardDots').innerHTML = SLIDES.map((_, j) => `<i class="${j === i ? 'active' : ''}"></i>`).join('');
      if (progressBar) {
        progressBar.style.width = ((i + 1) / SLIDES.length * 100) + '%';
        root.setAttribute('aria-valuenow', String(i + 1));
      }
    };
    const close = () => {
      root.hidden = true;
      document.body.classList.remove('lock');
      markDone();
    };
    // Reset and show (the CSS transition handles the slide-in animation)
    root.hidden = false;
    document.body.classList.add('lock');
    draw();
    // Wire up the new close (X) button + skip + next
    const closeBtn = $('#onboardClose');
    const nextBtn = $('#onboardNext');
    const skipBtn = $('#onboardSkip');
    if (closeBtn) closeBtn.onclick = close;
    if (nextBtn) {
      nextBtn.onclick = () => { if (i < SLIDES.length - 1) { i++; draw(); } else close(); };
      // Delay focus so the slide-in animation finishes first
      setTimeout(() => nextBtn.focus(), 250);
    }
    if (skipBtn) skipBtn.onclick = close;
    // Click outside the panel closes too
    root.onclick = e => { if (e.target === root) close(); };
    // Escape closes
    root.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  }

  /* ================= bindings ================= */
  function bind() {
    $$('#themeSeg [data-theme-choice]').forEach(b => b.addEventListener('click', () => applyTheme(b.dataset.themeChoice, true)));
    if (mqLight && mqLight.addEventListener) mqLight.addEventListener('change', () => { if (S.theme === 'auto') applyTheme('auto'); });
    $('#themeBtn').addEventListener('click', () => { const order = ['auto', 'dark', 'light', 'noir', 'atelier']; applyTheme(order[(order.indexOf(S.theme) + 1) % order.length], true); });
    $$('#fontSeg [data-font-family]').forEach(b => b.addEventListener('click', () => applyFontFamily(b.dataset.fontFamily, true)));
    // v8.2.1 audit (item 34): radiogroup keyboard navigation — role="radiogroup" with
    // role="radio" children must support arrow-key movement between options (WAI-ARIA
    // APG). Without this the theme/font choices were mouse-only. Arrows move + apply;
    // Home/End jump to first/last.
    const wireRadioKeys = (container, apply) => {
      if (!container) return;
      container.addEventListener('keydown', e => {
        const list = Array.from(container.querySelectorAll('[role="radio"]'));
        if (!list.length) return;
        const i = list.indexOf(document.activeElement);
        let n = i;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % list.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + list.length) % list.length;
        else if (e.key === 'Home') n = 0;
        else if (e.key === 'End') n = list.length - 1;
        else return;
        e.preventDefault();
        list[n].focus();
        apply(list[n]);
      });
    };
    wireRadioKeys($('#themeSeg'), b => applyTheme(b.dataset.themeChoice, true));
    wireRadioKeys($('#fontSeg'), b => applyFontFamily(b.dataset.fontFamily, true));
    const range = $('#fontRange');
    range.addEventListener('input', e => applyFont(+e.target.value, false));
    range.addEventListener('change', e => applyFont(+e.target.value, true));
    $('#updateBtn').addEventListener('click', checkUpdate);
    // v8.2: the clearCache / fullReset / replayIntro buttons were removed from the UI, so their
    // bindings are gone too. Cache invalidation is now automatic (dataVersion + SW version bump).
    $('#dislikeClear').addEventListener('click', () => { S.disliked.clear(); ST.saveDisliked(); renderDisliked(); toastFn('همه پیشنهادهای پنهان برگشتند'); });
    $('#dislikeList').addEventListener('click', e => {
      const b = e.target.closest('[data-undislike]'); if (!b) return;
      S.disliked.delete(b.dataset.undislike); ST.saveDisliked(); renderDisliked();
      toastFn('این عطر دوباره در پیشنهادها دیده می‌شود');
    });
    // v8.15: GitHub proxy token — a fine-grained PAT (Actions:Write + Contents:Read) stored in the
    // browser's localStorage. Used to trigger the Gemini proxy Action. The Gemini key itself lives
    // ONLY in the GitHub Secret (never in the browser). If leaked, the token can at most trigger
    // the proxy (quota drain) — it cannot read or modify the repo's code (read-only Contents).
    (function () {
      const TOKEN_LS = 'larsi_github_token';
      const inp = $('#ghTokenInput'), status = $('#ghTokenStatus');
      if (!inp || !status) return;
      function render() {
        const has = !!localStorage.getItem(TOKEN_LS);
        if (has) {
          status.innerHTML = '<b style="color:var(--ok)">✓ توکن GitHub ذخیره شد</b> — پروکسی Gemini فعال است (هر پاسخ ~۱۵-۲۵ ثانیه)';
        } else {
          status.textContent = 'توکنی ذخیره نشده — لارسی از دستیار محلی استفاده می‌کند.';
        }
      }
      render();
      $('#ghTokenSave').addEventListener('click', () => {
        const v = (inp.value || '').trim();
        if (!v) { toastFn('توکنی وارد نکرده‌ای'); return; }
        if (!/^github_pat_|^ghp_/.test(v)) { toastFn('این شبیه توکن GitHub نیست (باید github_pat_… شروع شود)'); return; }
        try { localStorage.setItem(TOKEN_LS, v); } catch { toastFn('ذخیره نشد — حافظهٔ مرورگر پر است'); return; }
        inp.value = '';
        render();
        toastFn('توکن GitHub ذخیره شد — دستیار از Gemini استفاده می‌کند');
        window.dispatchEvent(new Event('larsi:gemini-key'));
      });
      $('#ghTokenClear').addEventListener('click', () => {
        localStorage.removeItem(TOKEN_LS);
        inp.value = '';
        render();
        toastFn('توکن GitHub پاک شد — لارسی به حالت محلی برمی‌گردد');
        window.dispatchEvent(new Event('larsi:gemini-key'));
      });
    })();
    // PWA install
    let deferred = null;
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#installBtn').hidden = false; });
    $('#installBtn').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#installBtn').hidden = true; });
    window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; toastFn('برنامه با موفقیت نصب شد'); });
    if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone) $('#iosHint').hidden = false;
  }

  /* ================= boot ================= */
  function init(toast) {
    toastFn = toast;
    bind();
    applyTheme(S.theme); applyFont(S.font, false); applyFontFamily(S.fontFamily, false);
    renderAbout();        // 7.5: about is now its own view, render once on boot
    showOnboarding(false);
  }

  LPF.settings = {
    init, bind, applyTheme, applyFont, applyFontFamily, renderAbout, renderDisliked, showOnboarding,
    setCatalog(items, byId, imageCount) { catalog.items = items; catalog.byId = byId; catalog.images = imageCount; renderAbout(); renderDisliked(); },
    refresh() { applyTheme(S.theme); applyFont(S.font, false); applyFontFamily(S.fontFamily, false); renderAbout(); renderDisliked(); }
  };
})();
