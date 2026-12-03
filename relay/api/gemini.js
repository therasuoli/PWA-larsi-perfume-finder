// Larsi Perfume Finder — Gemini relay (Vercel serverless function, US region iad1)
// ---------------------------------------------------------------------------
// WHY THIS EXISTS: the Cloudflare Worker (the PWA's entry) runs on Cloudflare's FREE plan, which
// cannot pin a region — so it executes at the PoP nearest the caller (often a Google-restricted
// region such as HKG / a PoP near Iran), and Google returns geo-blocked ("User location is not
// supported"). This Vercel function runs in a US region (vercel.json -> regions:["iad1"]), so its
// outbound IP is US-based and Gemini accepts the call. The Worker forwards to here; this function
// is a thin, authenticated pass-through that calls Gemini and returns the RAW Gemini JSON, which
// the Worker parses exactly as it parses a direct Gemini response (response format unchanged).
//
// AUTH: only the Worker may call this. The Worker sends header X-Relay-Token = env.RELAY_TOKEN
// (a shared secret). Without it, 401. The Worker keeps ALL abuse-resistance (origin allowlist,
// per-IP rate limit, model allowlist, payload validation, size cap); this relay only re-checks the
// model + contents as defense-in-depth and adds the Gemini key.
//
// ENV VARS (set in Vercel project settings → Environment Variables):
//   GEMINI_API_KEY  — the Google AI Studio key (same one you put in Cloudflare; move it here).
//   RELAY_TOKEN     — the shared secret the Worker sends. Must equal the Worker's RELAY_TOKEN secret.
//
// DEPLOY: see relay/README.md (import this repo into Vercel with root directory = relay/).

const ALLOWED_MODELS = new Set([
  'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-lite',
  'gemini-1.5-flash', 'gemini-1.5-flash-8b'
]);
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const UPSTREAM_TIMEOUT_MS = 45000; // vision can be slower than text; matches the Worker's timeout

function geminiError(message, status, code) {
  // Gemini-shaped error so the Worker's existing error parser handles it uniformly.
  return { error: { message: String(message || '').slice(0, 300), status: code || 'RELAY_ERROR' } };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).setHeader('Allow', 'POST').json(geminiError('method not allowed', 405, 'METHOD_NOT_ALLOWED'));
    return;
  }

  // AUTH — only the Worker (which knows RELAY_TOKEN) may call this.
  const token = req.headers['x-relay-token'];
  if (!process.env.RELAY_TOKEN || !token || token !== process.env.RELAY_TOKEN) {
    res.status(401).json(geminiError('relay token missing or wrong', 401, 'UNAUTHENTICATED'));
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json(geminiError('GEMINI_API_KEY not set on relay', 500, 'NO_KEY'));
    return;
  }

  // PARSE + VALIDATE (defense-in-depth; the Worker already validated).
  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body && typeof req.body === 'object' ? req.body : null);
  } catch {
    res.status(400).json(geminiError('bad json body', 400, 'INVALID_ARGUMENT'));
    return;
  }
  if (!body || typeof body !== 'object') { res.status(400).json(geminiError('bad payload', 400, 'INVALID_ARGUMENT')); return; }
  const model = typeof body.model === 'string' ? body.model : '';
  if (!ALLOWED_MODELS.has(model)) { res.status(400).json(geminiError('model not allowed: ' + model, 400, 'INVALID_ARGUMENT')); return; }
  const contents = body.contents;
  if (!Array.isArray(contents) || contents.length === 0) { res.status(400).json(geminiError('contents missing', 400, 'INVALID_ARGUMENT')); return; }

  // BUILD the Gemini payload (model goes in the URL; the rest in the body).
  const payload = { contents };
  if (body.systemInstruction) payload.systemInstruction = body.systemInstruction;
  if (body.generationConfig) payload.generationConfig = body.generationConfig;

  // CALL GEMINI from this US region. Abort on timeout.
  let r;
  try {
    r = await fetch(`${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
    });
  } catch (e) {
    const code = (e && e.name === 'TimeoutError') || (e && e.name === 'AbortError') ? 'upstream-timeout' : 'upstream-network';
    res.status(502).json(geminiError(String((e && e.message) || code), 502, code.toUpperCase()));
    return;
  }

  // RETURN the RAW Gemini response (status + body) — the Worker parses it.
  const text = await r.text();
  res.status(r.status).setHeader('Content-Type', 'application/json; charset=utf-8').setHeader('Cache-Control', 'no-store').send(text);
}
