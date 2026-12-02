// Larsi Perfume Finder — Gemini proxy (Cloudflare Worker, v8.16)
// ---------------------------------------------------------------------------
// WHY: Gemini blocks requests from Iranian IPs (FAILED_PRECONDITION "User location is not
// supported"). This Worker runs on Cloudflare's edge (non-Iran IP), so Gemini sees a non-Iran
// origin + responds normally. The browser never holds the Gemini key — it lives only in the
// Worker secret GEMINI_API_KEY, set via the Cloudflare dashboard (or `wrangler secret put`).
//
// ACCESS CONTROL: the Worker validates a low-privilege APP_TOKEN (Bearer header) from the
// browser. The browser stores APP_TOKEN in localStorage (entered once in تنظیمات). If leaked,
// APP_TOKEN can at most trigger Gemini chats (quota drain) — it cannot read the Gemini key.
//
// FLOW: browser POSTs {model, contents, systemInstruction, generationConfig} + Authorization:
// Bearer APP_TOKEN → Worker validates APP_TOKEN → calls Gemini with env.GEMINI_API_KEY →
// returns {ok:true, text} or {ok:false, error}. Latency ~200-800ms (no cold-start polling).
//
// Deploy: see worker/wrangler.toml. Secrets (set via dashboard or wrangler secret put):
//   GEMINI_API_KEY — the Gemini key (high value, NEVER in the browser/repo).
//   APP_TOKEN      — a random string the browser sends (low privilege).

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Cache-Control': 'no-store',
      ...extra
    }
  });
}

export default {
  async fetch(request, env) {
    // CORS preflight
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Max-Age': '86400'
    }});
    if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);

    // Access control: validate APP_TOKEN.
    const auth = request.headers.get('Authorization') || '';
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    if (!env.APP_TOKEN) return json({ ok: false, error: 'no-app-token-configured' }, 500);
    if (!token || token !== env.APP_TOKEN) return json({ ok: false, error: 'bad-token' }, 401);

    // Gemini key must be set as a Worker secret.
    if (!env.GEMINI_API_KEY) return json({ ok: false, error: 'no-key' }, 500);

    let payload;
    try { payload = await request.json(); }
    catch { return json({ ok: false, error: 'bad-payload' }, 400); }

    const model = payload.model || 'gemini-flash-latest';
    const url = GEMINI_BASE + encodeURIComponent(model) + ':generateContent';

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-goog-api-key': env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: payload.contents,
          systemInstruction: payload.systemInstruction,
          generationConfig: payload.generationConfig || { temperature: 0.7, maxOutputTokens: 600, topP: 0.95 }
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const gerr = (data && data.error) || {};
        const combined = `${gerr.message || ''} ${gerr.status || ''}`;
        let code;
        if (res.status === 400 && /location is not supported|FAILED_PRECONDITION/i.test(combined)) code = 'geo-blocked';
        else if (res.status === 403) code = 'forbidden';
        else if (res.status === 429) code = 'quota';
        else if (res.status === 404) code = 'bad-model';
        else code = 'http-' + res.status;
        return json({ ok: false, error: code, detail: String(gerr.message || '').slice(0, 200) }, 502);
      }
      const cand = (data && data.candidates && data.candidates[0]) || null;
      const text = cand && cand.content && cand.content.parts && cand.content.parts.map(p => p.text || '').join('').trim();
      if (!text) return json({ ok: false, error: 'empty', finishReason: cand && cand.finishReason ? String(cand.finishReason) : '' }, 502);
      return json({ ok: true, text });
    } catch (e) {
      return json({ ok: false, error: 'network', detail: String((e && e.message) || '').slice(0, 200) }, 502);
    }
  }
};
