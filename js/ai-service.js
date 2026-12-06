/* Larsi Perfume Finder — Centralized AI Service (v10.0, Puter.js)
 * ---------------------------------------------------------------------------
 * WHY: v9.0 proxied Gemini through a Cloudflare Worker, but the free Worker plan
 * cannot pin a region → it ran at the PoP nearest the caller (HKG / a PoP near
 * Iran) → Google geo-blocked it ("User location is not supported"). Puter.js calls
 * the AI providers from ITS OWN backend, so the user's IP never touches the model
 * endpoint → the geo-block is gone, with no Worker, no relay, no API key in the
 * browser, and no VPN. This is the single interface to Puter; every other module
 * (agent.js chat, identify.js vision) goes through here.
 *
 * ARCHITECTURE (per the re-engineering directive — one facade, many engines):
 *   AI Service (this file) — the ONLY module that touches `puter.*`
 *     ├── Puter Initialization   (waitForPuter, ready, isPuterAvailable)
 *     ├── Authentication Manager (isSignedIn, signIn — Puter surfaces its own UI)
 *     ├── Text AI Engine         (chat(messages, opts) → string)
 *     ├── Image Recognition Eng. (vision(media, prompt, opts) → string)
 *     ├── Error Handler          (normalizeError → {code, message})
 *     └── Usage Manager          (client-side per-session cap; Puter is User-Pays)
 *   Higher-level orchestration sits on top:
 *     - agent.js      → LPF.ai.chat() for the conversational concierge (+ local fallback)
 *     - identify.js   → LPF.ai.vision() for bottle brand/name, then DB note matching
 *     - algo.js / recommend.js → ranking engines (pure, no AI) invoked by the above
 *   Swapping the provider later = editing this one file.
 *
 * SECURITY: no API key, token, or secret lives in the browser, repo, or any env
 * var. Puter.js authenticates the END USER via Puter's own sign-in (User-Pays);
 * the PWA holds nothing. CSP (index.html) allows only https://js.puter.com
 * (script-src) + https://api.puter.com (connect-src).
 *
 * PUTER API (https://docs.puter.com/AI/chat/):
 *   load:   <script src="https://js.puter.com/v2/"></script>
 *   text:   puter.ai.chat(messages|prompt, { model, temperature, max_tokens, top_p, normalize, signal })
 *   vision: puter.ai.chat(prompt, mediaURL|File, { model, ... })   // 2nd positional arg = media
 *   resp:   resp.message.content  (string when normalize:true)
 *   auth:   puter.auth.isSignedIn() / puter.auth.signIn()  — surfaced automatically by chat()
 */
(function () {
  'use strict';
  const LPF = (window.LPF = window.LPF || {});

  /* ===================== USAGE MANAGER (client-side cap) ================== */
  // Puter is User-Pays: every AI call bills the signed-in user's Puter account. To
  // protect the user from a runaway loop, a stuck "retry", or accidental abuse, cap
  // AI calls per rolling 60s window. Soft cap = warn; hard cap = refuse (+ fall back
  // to the local engine). KV/server-side limits are gone with the Worker — this is
  // the replacement abuse-resistance layer for a client-only architecture.
  const USAGE = { windowMs: 60_000, soft: 15, hard: 30, ts: [] };
  function usageState() {
    const now = Date.now();
    const recent = USAGE.ts.filter(t => now - t < USAGE.windowMs);
    USAGE.ts = recent;
    return { count: recent.length, soft: USAGE.soft, hard: USAGE.hard, windowMs: USAGE.windowMs };
  }
  function usageAllowed() { return usageState().count < USAGE.hard; }
  function usageTick() { usageState(); USAGE.ts.push(Date.now()); }

  /* ===================== PUTER INITIALIZATION ============================= */
  // The SDK loads async from js.puter.com (index.html, defer). waitForPuter resolves
  // when `window.puter.ai` is ready, or rejects after timeoutMs (→ 'no-puter'). The
  // promise is memoized so repeated callers share one wait; a failure clears it so a
  // later retry (e.g. after the script finally loads) can succeed.
  function waitForPuter(timeoutMs) {
    return new Promise((resolve, reject) => {
      if (typeof window.puter !== 'undefined' && window.puter && window.puter.ai) return resolve(window.puter);
      const start = Date.now();
      const t = setInterval(() => {
        if (typeof window.puter !== 'undefined' && window.puter && window.puter.ai) {
          clearInterval(t); resolve(window.puter);
        } else if (Date.now() - start > (timeoutMs || 8000)) {
          clearInterval(t); reject(new Error('puter-timeout'));
        }
      }, 100);
    });
  }
  let _ready = null;
  function ready() {
    if (_ready) return _ready;
    _ready = waitForPuter(8000).catch(e => { _ready = null; throw e; });
    return _ready;
  }
  function isPuterAvailable() {
    return typeof window.puter !== 'undefined' && !!(window.puter && window.puter.ai);
  }

  /* ===================== AUTHENTICATION MANAGER ========================== */
  // Puter surfaces its own sign-in dialog on the first AI call if the user isn't
  // signed in — we do NOT trigger it ourselves for chat/vision (that would spam the
  // user). We expose status for the UI badge + an explicit signIn() hook the owner
  // page / settings can call to pre-authenticate.
  function isSignedIn() {
    try { return !!(window.puter && window.puter.auth && window.puter.auth.isSignedIn && window.puter.auth.isSignedIn()); }
    catch { return false; }
  }
  function signIn() {
    try {
      if (window.puter && window.puter.auth && window.puter.auth.signIn) return Promise.resolve(window.puter.auth.signIn());
    } catch (e) { return Promise.reject(e); }
    return Promise.reject(new Error('puter-auth-unavailable'));
  }

  /* ===================== ERROR HANDLER ================================== */
  // Normalize any Puter/network/usage error into { code, message } so the UI maps to
  // a Persian reason. The Error thrown by chat()/vision() carries .code too.
  // Codes: 'no-puter'|'auth-required'|'auth-cancelled'|'usage-cap'|'timeout'|
  //        'network'|'empty'|'bad-response'|'model-error'|'unknown'.
  function normalizeError(e) {
    if (e && e.code) return { code: e.code, message: String((e && e.message) || e.code || '').slice(0, 200) };
    const raw = String((e && e.message) || e || '').toLowerCase();
    if (!isPuterAvailable()) return { code: 'no-puter', message: 'سرویس Puter بارگذاری نشده است.' };
    if (/cancel|dismiss|closed|user dismissed/.test(raw)) return { code: 'auth-cancelled', message: 'ورود به Puter لغو شد.' };
    if (/sign|auth|login|permission|forbidden|unauthorized|401|403/.test(raw)) return { code: 'auth-required', message: 'برای هوش مصنوعی باید به Puter وارد شوی.' };
    if (/timeout|abort/.test(raw)) return { code: 'timeout', message: 'پاسخ هوش مصنوعی خیلی طول کشید.' };
    if (/usage|cap|limit|rate|quota|too many/.test(raw)) return { code: 'usage-cap', message: 'سقف استفادهٔ هوش مصنوعی در این نشست پر شده.' };
    // v10.4: must come BEFORE the model-error check (which also matches "invalid") — 400/bad_request
    // / invalid_request is a request-shape problem (unknown param, empty payload), not a model issue.
    if (/bad_request|bad request|\b400\b|invalid_request|invalid_request_error|invalid input/.test(raw)) return { code: 'bad-request', message: 'درخواست نامعتبر به هوش مصنوعی — احتمالاً ورودی ناقص یا پارامتر ناشناخته.' };
    if (/model|not found|invalid|unsupported/.test(raw)) return { code: 'model-error', message: 'مدل هوش مصنوعی در دسترس نیست.' };
    if (/network|fetch|connect|failed to fetch/.test(raw)) return { code: 'network', message: 'خطای شبکه در رسیدن به Puter.' };
    return { code: 'unknown', message: String((e && e.message) || e || 'خطای ناشناخته').slice(0, 200) };
  }
  function toError(ne) { const e = new Error(ne.message); e.code = ne.code; return e; }

  /* ===================== RESPONSE EXTRACTION ============================ */
  // puter.ai.chat resolves to a ChatResponse; the text is at resp.message.content
  // (a string when normalize:true, or an array of blocks for some providers). Cover
  // the common shapes so a provider/response difference never breaks extraction.
  // Also handles the raw OpenAI shape {choices:[{message:{content}}]} in case
  // normalize isn't applied by the provider.
  function extractText(resp) {
    if (!resp) return '';
    if (typeof resp === 'string') return resp;
    // Shape 1: Puter normalized — resp.message.content (string | block[])
    if (resp.message && typeof resp.message === 'object') {
      const c = resp.message.content;
      if (typeof c === 'string') return c;
      if (Array.isArray(c)) return c.map(b => (b && typeof b === 'object' && typeof b.text === 'string') ? b.text : (typeof b === 'string' ? b : (typeof (b && b.content) === 'string' ? b.content : ''))).join('');
      if (typeof c === 'string') return c;
    }
    // Shape 2: raw OpenAI — resp.choices[0].message.content
    if (Array.isArray(resp.choices) && resp.choices[0] && resp.choices[0].message) {
      const c = resp.choices[0].message.content;
      if (typeof c === 'string') return c;
      if (Array.isArray(c)) return c.map(b => (b && typeof b.text === 'string') ? b.text : (typeof b === 'string' ? b : '')).join('');
    }
    // Shape 3: direct fields
    if (typeof resp.text === 'string') return resp.text;
    if (typeof resp.content === 'string') return resp.content;
    if (typeof resp.output === 'string') return resp.output;
    if (typeof resp.response === 'string') return resp.response;
    // Shape 4: toString — but NEVER return '[object Object]'
    if (typeof resp.toString === 'function') {
      const s = resp.toString();
      if (s && s !== '[object Object]' && s !== '[object Object]') return s;
    }
    // Extraction failed — log the shape once so the issue is diagnosable, then return ''.
    try { console.debug('[LPF.ai] unextractable response shape:', Object.keys(resp), JSON.stringify(resp).slice(0, 200)); } catch (_) {}
    return '';
  }

  /* ===================== SAFE TEXT (never [object Object]) =============== */
  // Coerce ANY value (string, object, array, Error, null) to a display string without
  // ever producing '[object Object]'. Used by render paths in app.js/identify.js so the
  // UI can never show '[object Object]' for a malformed reply or error.
  function safeText(v) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    if (v instanceof Error) return v.message || v.name || 'خطا';
    if (typeof v === 'object') {
      // try common text fields
      if (typeof v.text === 'string') return v.text;
      if (typeof v.message === 'string') return v.message;
      if (typeof v.content === 'string') return v.content;
      if (v.message && typeof v.message === 'object' && typeof v.message.content === 'string') return v.message.content;
      if (Array.isArray(v.choices) && v.choices[0] && v.choices[0].message && typeof v.choices[0].message.content === 'string') return v.choices[0].message.content;
      // last resort: a short JSON dump (never [object Object])
      try { const s = JSON.stringify(v); return typeof s === 'string' ? s.slice(0, 200) : ''; } catch (_) { return ''; }
    }
    return String(v);
  }

  /* ===================== TEXT AI ENGINE ================================ */
  // chat(messages, opts) → Promise<string>. `messages` = array of {role,content}
  // (system/user/assistant) OR a plain string prompt. opts: { model, temperature,
  // max_tokens, topP, signal }. Callers pass `topP` (camelCase); it is forwarded to Puter
  // as `top_p` (snake_case) — OpenAI rejects the camelCase form with 400 bad_request.
  // Returns the model's text. Throws Error(.code) on failure so agent.js can fall back.
  async function chat(messages, opts) {
    const o = opts || {};
    // v10.4: validate input BEFORE calling Puter — an empty messages array or falsy string prompt
    // makes Puter return 400 bad_request. Fail fast with a clear code (no usage tick consumed).
    if (Array.isArray(messages)) {
      if (!messages.length || !messages.some(m => m && String(m.content || '').trim())) {
        throw toError({ code: 'bad-request', message: 'پیام خالی برای هوش مصنوعی ارسال شد.' });
      }
    } else if (!String(messages || '').trim()) {
      throw toError({ code: 'bad-request', message: 'پیام خالی برای هوش مصنوعی ارسال شد.' });
    }
    if (!usageAllowed()) throw toError({ code: 'usage-cap', message: 'سقف استفادهٔ هوش مصنوعی در این نشست پر شده.' });
    const puter = await ready();
    usageTick();
    const cfg = (LPF.config && LPF.config.ai) || {};
    const model = o.model || cfg.textModel || null; // null → Puter's default model
    // v10.4: Puter forwards opts to OpenAI, which expects snake_case. `topP` (camelCase) was an
    // unknown param → 400 bad_request. Pass `top_p`; still accept camelCase `o.topP` from callers.
    const callOpts = { temperature: o.temperature != null ? o.temperature : 0.7, max_tokens: o.max_tokens || 600, top_p: o.topP != null ? o.topP : 0.95, normalize: true };
    if (model) callOpts.model = model;
    // Hard timeout (vision can be slow; 60s mirrors the old Worker timeout).
    const controller = o.signal ? null : new AbortController();
    if (controller) { callOpts.signal = controller.signal; setTimeout(() => controller.abort(), 60000); }
    else if (o.signal) callOpts.signal = o.signal;
    let resp;
    try {
      resp = await puter.ai.chat(messages, callOpts);
    } catch (e) {
      // If a pinned model string is wrong/deprecated, retry once with Puter's default.
      if (model && /model|not found|invalid|unsupported/i.test(String((e && e.message) || ''))) {
        try {
          const fallbackOpts = { ...callOpts }; delete fallbackOpts.model;
          resp = await puter.ai.chat(messages, fallbackOpts);
        } catch (e2) { throw toError(normalizeError(e2)); }
      } else {
        throw toError(normalizeError(e));
      }
    }
    let text = extractText(resp);
    // v10.2: if the messages-array form returned an unextractable shape (provider/shape
    // difference), retry ONCE with a flattened STRING prompt — puter.ai.chat(promptString, opts)
    // is the most documented form + avoids any messages-array/testMode signature ambiguity.
    // The system + user content are concatenated; no behaviour change, just a safer call shape.
    if (!text && Array.isArray(messages) && messages.length) {
      try {
        const flat = messages.map(m => String((m && m.content) || '')).filter(Boolean).join('\n\n');
        if (flat) {
          const resp2 = await puter.ai.chat(flat, callOpts);
          text = extractText(resp2);
          if (!text) try { console.debug('[LPF.ai] string-prompt retry also unextractable:', Object.keys(resp2 || {})); } catch (_) {}
        }
      } catch (e2) { try { console.debug('[LPF.ai] string-prompt retry threw:', (e2 && e2.message) || e2); } catch (_) {} }
    }
    if (!text) throw toError({ code: 'empty', message: 'هوش مصنوعی پاسخ خالی داد.' });
    return text;
  }

  /* ===================== IMAGE RECOGNITION ENGINE ====================== */
  // vision(media, prompt, opts) → Promise<string>. `media` = a data URL string
  // (data:image/jpeg;base64,...) OR a File object OR a public URL. Sends the image +
  // prompt to a vision-capable model via puter.ai.chat(prompt, media, opts). Returns
  // the model's text. Throws Error(.code) on failure → identify.js falls back to the
  // on-device colour matcher.
  async function vision(media, prompt, opts) {
    const o = opts || {};
    // v10.4: validate inputs BEFORE calling Puter — empty media/prompt makes Puter return 400.
    if (!media) throw toError({ code: 'bad-request', message: 'تصویری برای شناسایی ارسال نشده است.' });
    if (!prompt || !String(prompt).trim()) throw toError({ code: 'bad-request', message: 'درخواست شناسایی خالی است.' });
    if (!usageAllowed()) throw toError({ code: 'usage-cap', message: 'سقف استفادهٔ هوش مصنوعی در این نشست پر شده.' });
    const puter = await ready();
    usageTick();
    const cfg = (LPF.config && LPF.config.ai) || {};
    const model = o.model || cfg.visionModel || 'gpt-4o';
    // v10.4: top_p (snake_case) — see chat(). topP camelCase caused 400 bad_request.
    const callOpts = { model, temperature: o.temperature != null ? o.temperature : 0.2, max_tokens: o.max_tokens || 800, top_p: o.topP != null ? o.topP : 0.95, normalize: true };
    const controller = o.signal ? null : new AbortController();
    if (controller) { callOpts.signal = controller.signal; setTimeout(() => controller.abort(), 60000); }
    else if (o.signal) callOpts.signal = o.signal;
    let resp;
    try {
      resp = await puter.ai.chat(prompt, media, callOpts);
    } catch (e) {
      // Retry once with gpt-4o (universally vision-capable) if the configured model fails.
      if (model !== 'gpt-4o' && /model|not found|invalid|unsupported/i.test(String((e && e.message) || ''))) {
        try { resp = await puter.ai.chat(prompt, media, { ...callOpts, model: 'gpt-4o' }); }
        catch (e2) { throw toError(normalizeError(e2)); }
      } else {
        throw toError(normalizeError(e));
      }
    }
    const text = extractText(resp);
    if (!text) throw toError({ code: 'empty', message: 'هوش مصنوعی پاسخ خالی داد.' });
    return text;
  }

  LPF.ai = {
    /* init */ ready, isPuterAvailable, waitForPuter,
    /* auth */ isSignedIn, signIn,
    /* engines */ chat, vision,
    /* error */ normalizeError, extractText, safeText,
    /* usage */ usage: usageState, usageAllowed
  };
})();
