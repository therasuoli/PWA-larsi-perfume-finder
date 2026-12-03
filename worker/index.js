// Larsi Perfume Finder — Gemini proxy (Cloudflare Worker, v9.1)
// ---------------------------------------------------------------------------
// WHY: Gemini geo-blocks the regions the Worker lands in. The Worker runs on Cloudflare's FREE
// plan, which CANNOT pin a region — so it executes at the PoP nearest the CALLER (for users in
// Iran, a PoP near Iran; from the test sandbox, HKG). Google returns "User location is not
// supported" from those PoPs. So the Worker does NOT call Gemini directly in production: it
// forwards to a US-region Vercel relay (env.RELAY_URL) that calls Gemini from a US IP. The relay
// is authenticated with a shared secret (env.RELAY_TOKEN, header X-Relay-Token) and holds
// GEMINI_API_KEY itself; it returns the RAW Gemini JSON, which this Worker parses below. A direct
// fallback (env.GEMINI_API_KEY) is kept for when RELAY_URL is unset.
//
// ABUSE RESISTANCE (this is a PUBLIC PWA — there is NO browser-held secret; CORS is NOT
// authentication). Layers, in order:
//   1. ORIGIN allowlist: only the app's origin (https://therasuoli.github.io) + local dev may call
//      from a browser. CORS reflects that single origin (never "*") AND the Worker checks the
//      Origin header server-side. Stops cross-site browser abuse. (curl can spoof Origin — that is
//      exactly what layers 2-4 are for.)
//   2. PER-IP RATE LIMIT (Cloudflare KV namespace RATE_LIMIT): max RATE_LIMIT.max requests per
//      RATE_LIMIT.windowSec per client IP (CF-Connecting-IP). Caps any single source. KV is
//      eventually-consistent so the count is approximate — good enough for abuse throttling.
//   3. REQUEST SIZE LIMIT + INPUT VALIDATION: body ≤ MAX_BODY_BYTES; model must be in
//      ALLOWED_MODELS; contents a bounded array of valid text/inlineData parts; generationConfig
//      bounded. Rejects malformed/oversized/unsupported-model requests before they reach the relay.
//   4. UPSTREAM TIMEOUT: the Worker aborts the relay/Gemini call after GEMINI_TIMEOUT_MS so a
//      stalled request cannot tie up a request slot.
// The relay (relay/api/gemini.js) re-checks model + X-Relay-Token, so even if its URL leaks it is
// not an open proxy. Residual risk: a determined actor with many rotating IPs + a spoofed Origin
// header could still consume some quota — the ceiling for a public, signup-less PWA.
//
// DEPLOY: worker/wrangler.toml (KV binding RATE_LIMIT). `npx wrangler deploy`, or the GitHub
// Action .github/workflows/deploy-worker.yml (secrets CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID
// / GEMINI_API_KEY). Secrets in relay mode: RELAY_URL + RELAY_TOKEN (the relay holds GEMINI_API_KEY).
// In direct-fallback mode: GEMINI_API_KEY. See relay/README.md for the Vercel relay setup.

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
const ALLOWED_ORIGINS = new Set([
  'https://therasuoli.github.io'   // the PWA (GitHub Pages). Origin = scheme+host, no path.
]);
const ALLOWED_MODELS = new Set([
  'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-lite',
  'gemini-1.5-flash', 'gemini-1.5-flash-8b'
]);
const MAX_BODY_BYTES = 4 * 1024 * 1024;        // 4MB — fits a base64 image (vision) at ~1024px JPEG
const RATE_LIMIT = { max: 20, windowSec: 60 }; // 20 req/min/IP — generous for chat, caps abuse
const GEMINI_TIMEOUT_MS = 45000;               // vision can be slower than text

function allowedOrigin(origin) {
  if (ALLOWED_ORIGINS.has(origin)) return true;
  // Local dev on any port (no real abuse risk; the Worker is public anyway).
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}
function corsHeaders(origin) {
  if (!allowedOrigin(origin)) return { Vary: 'Origin' }; // no ACAO → browser blocks the request
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin'
  };
}
function json(body, status, origin, extra) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders(origin), ...(extra || {}) }
  });
}

// Per-IP rate limit via KV. Returns true if allowed, false if over the limit. Fail-open (allow) if
// KV is unbound or the IP is missing — availability over strictness for a public PWA.
async function rateLimitOk(env, ip) {
  if (!env.RATE_LIMIT || !ip) return true;
  const key = 'rl:' + ip;
  const now = Date.now();
  let rec = null;
  try { rec = await env.RATE_LIMIT.get(key, 'json'); } catch {}
  const arr = Array.isArray(rec) ? rec : [];
  const cutoff = now - RATE_LIMIT.windowSec * 1000;
  const recent = arr.filter(t => typeof t === 'number' && t > cutoff);
  if (recent.length >= RATE_LIMIT.max) return false;
  recent.push(now);
  try { await env.RATE_LIMIT.put(key, JSON.stringify(recent), { expirationTtl: RATE_LIMIT.windowSec + 10 }); } catch {}
  return true;
}

// Validate the Gemini payload shape. Returns {ok:true} or {ok:false,error}.
function validatePayload(p) {
  if (!p || typeof p !== 'object') return { ok: false, error: 'bad-payload' };
  const model = typeof p.model === 'string' ? p.model : '';
  if (!ALLOWED_MODELS.has(model)) return { ok: false, error: 'bad-model' };
  const contents = p.contents;
  if (!Array.isArray(contents) || !contents.length) return { ok: false, error: 'bad-contents' };
  if (contents.length > 8) return { ok: false, error: 'too-many-turns' };
  for (const c of contents) {
    if (!c || typeof c !== 'object') return { ok: false, error: 'bad-contents' };
    const parts = c.parts;
    if (!Array.isArray(parts) || !parts.length || parts.length > 12) return { ok: false, error: 'bad-parts' };
    for (const part of parts) {
      if (!part || typeof part !== 'object') return { ok: false, error: 'bad-parts' };
      if (typeof part.text === 'string') { if (part.text.length > 32000) return { ok: false, error: 'text-too-long' }; continue; }
      const inline = part.inlineData;
      if (inline && typeof inline === 'object' && typeof inline.data === 'string' && typeof inline.mimeType === 'string') continue;
      return { ok: false, error: 'bad-parts' };
    }
  }
  const gc = p.generationConfig;
  if (gc && typeof gc === 'object') {
    if (gc.temperature != null && (typeof gc.temperature !== 'number' || gc.temperature < 0 || gc.temperature > 2)) return { ok: false, error: 'bad-config' };
    if (gc.maxOutputTokens != null && (typeof gc.maxOutputTokens !== 'number' || gc.maxOutputTokens < 1 || gc.maxOutputTokens > 2048)) return { ok: false, error: 'bad-config' };
    if (gc.topP != null && (typeof gc.topP !== 'number' || gc.topP < 0 || gc.topP > 1)) return { ok: false, error: 'bad-config' };
  }
  return { ok: true };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';

    // CORS preflight
    if (request.method === 'OPTIONS') {
      if (!allowedOrigin(origin)) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: { ...corsHeaders(origin), 'Access-Control-Max-Age': '86400' } });
    }
    if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405, origin);

    // 1. ORIGIN allowlist (server-side). Reject browsers from other origins.
    if (!allowedOrigin(origin)) return json({ ok: false, error: 'bad-origin' }, 403, origin);

    // 2. REQUEST SIZE LIMIT (Content-Length + re-check after read).
    const cl = Number(request.headers.get('Content-Length') || 0);
    if (cl > MAX_BODY_BYTES) return json({ ok: false, error: 'too-large' }, 413, origin);

    let payload;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) return json({ ok: false, error: 'too-large' }, 413, origin);
      payload = JSON.parse(text);
    } catch { return json({ ok: false, error: 'bad-payload' }, 400, origin); }

    // 3. INPUT VALIDATION (model allowlist + payload shape).
    const v = validatePayload(payload);
    if (!v.ok) return json({ ok: false, error: v.error }, 400, origin);

    // 4. PER-IP RATE LIMIT.
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const allowed = await rateLimitOk(env, ip);
    if (!allowed) return json({ ok: false, error: 'rate-limited' }, 429, origin);

    // 5. UPSTREAM CALL — relay mode (preferred) or direct Gemini (fallback).
    // RELAY MODE (env.RELAY_URL + env.RELAY_TOKEN set): forward the validated payload to a Vercel
    // serverless function running in US region iad1. That function calls Gemini from a US IP, so
    // Google's region restriction is bypassed (the free Cloudflare Worker cannot pin a region, so
    // it runs at the caller's nearest PoP — often a restricted region — and Gemini geo-blocks it).
    // The relay returns the RAW Gemini JSON, parsed below exactly as the direct path. The relay is
    // authenticated with a shared secret (X-Relay-Token) so it is not an open proxy; it holds
    // GEMINI_API_KEY itself, so in relay mode the Worker does NOT need GEMINI_API_KEY.
    // DIRECT FALLBACK (RELAY_URL unset): call Gemini directly with env.GEMINI_API_KEY. Kept so the
    // Worker still functions if the relay is undeployed/removed (will hit geo-block in restricted
    // regions, but does not break the contract). Response format is identical in both modes.
    const useRelay = !!(env.RELAY_URL && env.RELAY_TOKEN);
    if (!useRelay && !env.GEMINI_API_KEY) return json({ ok: false, error: 'no-key' }, 500, origin);

    const model = payload.model;
    const upBody = JSON.stringify({
      model,
      contents: payload.contents,
      systemInstruction: payload.systemInstruction,
      generationConfig: payload.generationConfig || { temperature: 0.7, maxOutputTokens: 600, topP: 0.95 }
    });

    // 6. CALL UPSTREAM with a hard timeout.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
    let res;
    try {
      if (useRelay) {
        res = await fetch(env.RELAY_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Relay-Token': env.RELAY_TOKEN },
          body: upBody,
          signal: controller.signal
        });
      } else {
        const url = GEMINI_BASE + encodeURIComponent(model) + ':generateContent';
        res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-goog-api-key': env.GEMINI_API_KEY },
          body: upBody,
          signal: controller.signal
        });
      }
    } catch (e) {
      clearTimeout(timer);
      return json({ ok: false, error: (e && e.name === 'AbortError') ? 'upstream-timeout' : 'network', detail: String((e && e.message) || '').slice(0, 160) }, 502, origin);
    }
    clearTimeout(timer);

    let data;
    try { data = await res.json(); } catch { return json({ ok: false, error: 'bad-upstream' }, 502, origin); }
    if (!res.ok) {
      const gerr = (data && data.error) || {};
      const combined = `${gerr.message || ''} ${gerr.status || ''}`;
      let code;
      if (res.status === 400 && /location is not supported|FAILED_PRECONDITION/i.test(combined)) code = 'geo-blocked';
      else if (res.status === 403) code = 'forbidden';
      else if (res.status === 429) code = 'quota';
      else if (res.status === 404) code = 'bad-model';
      else code = 'http-' + res.status;
      return json({ ok: false, error: code, detail: String(gerr.message || '').slice(0, 200) }, 502, origin);
    }
    const cand = (data && data.candidates && data.candidates[0]) || null;
    const text = cand && cand.content && cand.content.parts && cand.content.parts.map(p => p.text || '').join('').trim();
    if (!text) return json({ ok: false, error: 'empty', finishReason: cand && cand.finishReason ? String(cand.finishReason) : '' }, 502, origin);
    return json({ ok: true, text }, 200, origin);
  }
};
