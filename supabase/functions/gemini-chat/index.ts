// Larsi Perfume Finder — Edge Function: gemini-chat (v8.13)
// PRIMARY AI provider for the دستیار هوشمند (smart assistant). The browser holds NO API key:
// the Gemini key lives in the SupABASE secret GEMINI_API_KEY, and this function calls Gemini
// from Supabase's cloud location — which bypasses the Iran geographic block that returns
// FAILED_PRECONDITION "User location is not supported" when called from a browser inside Iran.
//
// The frontend tries this function first. If it is unavailable (404 = not deployed, 401/403 =
// bad key, 429 = quota, 5xx, or network), the app asks the user for confirmation before
// switching to the local fallback (Puter.js → rule-based engine). See js/app.js runRemote().
//
// Deploy (owner only — needs the Supabase CLI + project access):
//   supabase functions deploy gemini-chat --no-verify-jwt
//   supabase secrets set GEMINI_API_KEY='<your Gemini API key>'
//   supabase secrets set ALLOWED_ORIGIN='https://therasuoli.github.io'
//   # (optional) pin a different model:
//   supabase secrets set GEMINI_MODEL='gemini-flash-latest'
//
// Requests:
//   POST { messages: [{role:'system'|'user'|'model', content:string}], model?:string }
// Headers: content-type: application/json
// Response 200: { text: string }
// Response 4xx/5xx: { error: string, code: string }

const CORS = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') || '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}

const GEMINI_KEY = Deno.env.get('GEMINI_API_KEY') || '';
const DEFAULT_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Gemini generateContent accepts a separate systemInstruction + a contents array of
// {role:'user'|'model', parts:[{text}]}. We split the OpenAI-style messages accordingly.
function toGeminiPayload(messages, model) {
  const systemParts = [];
  const contents = [];
  for (const m of messages) {
    const content = String((m && m.content) || '').slice(0, 8000);
    if (!content) continue;
    if (m.role === 'system') {
      systemParts.push({ text: content });
    } else {
      // Gemini only knows 'user' and 'model'; coerce anything else to 'user'.
      const role = m.role === 'model' ? 'model' : 'user';
      // Merge consecutive same-role parts (Gemini rejects two user turns in a row).
      const last = contents[contents.length - 1];
      if (last && last.role === role && Array.isArray(last.parts)) {
        last.parts.push({ text: content });
      } else {
        contents.push({ role, parts: [{ text: content }] });
      }
    }
  }
  const payload = { contents };
  if (systemParts.length) payload.systemInstruction = { parts: systemParts };
  // Keep replies short + grounded (the system prompt already asks for 3-4 sentences).
  payload.generationConfig = {
    temperature: 0.7,
    maxOutputTokens: 600,
    topP: 0.95,
  };
  return payload;
}

export default async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method-not-allowed', code: '405' }, 405);

  if (!GEMINI_KEY) return json({ error: 'Gemini not configured (GEMINI_API_KEY secret missing). Deploy the function + set the secret.', code: 'no-key' }, 503);

  let body;
  try { body = await req.json(); }
  catch { return json({ error: 'invalid-json', code: '400' }, 400); }

  const messages = Array.isArray(body && body.messages) ? body.messages : null;
  if (!messages || !messages.length) return json({ error: 'messages-required', code: '400' }, 400);
  if (messages.length > 12) return json({ error: 'too-many-messages', code: '400' }, 400);
  // Total payload size guard (prevents abuse).
  const totalChars = messages.reduce((n, m) => n + String((m && m.content) || '').length, 0);
  if (totalChars > 24000) return json({ error: 'payload-too-large', code: '413' }, 413);

  const model = (body.model && String(body.model).slice(0, 64)) || DEFAULT_MODEL;
  const payload = toGeminiPayload(messages, model);

  // Race against a timeout so a stalled Gemini stream never hangs the assistant UI.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(`${API_BASE}/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-goog-api-key': GEMINI_KEY },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      let detail = '';
      try { const e = await res.json(); detail = (e && e.error && (e.error.message || e.error.status)) || ''; } catch (_) {}
      // Surface a short, user-safe reason. 429/quota + 403 are the common ones.
      const code = res.status === 429 ? 'quota' : res.status === 403 ? 'forbidden' : `http-${res.status}`;
      return json({ error: `Gemini error: ${code}${detail ? ' — ' + String(detail).slice(0, 160) : ''}`, code }, res.status);
    }

    const data = await res.json();
    // Candidates → content → parts → text. Handle refusals (no candidate) gracefully.
    const cand = (data && data.candidates && data.candidates[0]) || null;
    const text = cand && cand.content && cand.content.parts && cand.content.parts.map(p => p.text || '').join('').trim();
    if (!text) {
      const reason = cand && cand.finishReason ? String(cand.finishReason) : 'no-content';
      return json({ error: `Gemini returned no text (${reason})`, code: 'empty' }, 502);
    }
    return json({ text }, 200);
  } catch (e) {
    clearTimeout(timeout);
    if (e && e.name === 'AbortError') return json({ error: 'gemini-timeout', code: 'timeout' }, 504);
    return json({ error: 'gemini-fetch-failed', code: 'network', detail: String(e && e.message || '').slice(0, 160) }, 502);
  }
};
