// Larsi Perfume Finder — Gemini proxy (runs inside a GitHub Action, v8.15)
// ---------------------------------------------------------------------------
// WHY: Gemini blocks requests from Iranian IPs (FAILED_PRECONDITION "User location is not
// supported"). This script runs on a GitHub Actions runner (US/EU IP), so Gemini sees a
// non-Iran origin and responds normally. The browser never holds the Gemini key — it lives
// only in the GitHub Secret GEMINI_API_KEY, read here at run time.
//
// FLOW:
//   1. The browser POSTs a repository_dispatch ({event_type:'gemini', client_payload:{rid,payload}})
//      with a fine-grained PAT (Actions:Write). That triggers the workflow that runs this script.
//   2. This script calls Gemini with the payload + the secret key, builds a result object.
//   3. It writes {rid}.json to the orphan branch `gemini-cache` via the GitHub Contents API
//      (PUT, using the auto-provided GITHUB_TOKEN).
//   4. The browser polls GET /contents/{rid}.json?ref=gemini-cache with the same PAT until 200,
//      then decodes the base64 content → the reply.
//
// LATENCY: GitHub Actions cold-start + runner assignment add ~10-20s per message. This is an
// inherent cost of using Actions as a proxy; the browser polls up to 70s.
//
// Env (provided by the workflow):
//   GITHUB_TOKEN  — auto-provided secret token (contents:write) for the Contents API.
//   GEMINI_API_KEY— the Gemini key (GitHub Secret). NEVER committed, NEVER sent to the browser.
//   RID           — request id from client_payload (timestamp-random format, used as filename).
//   PAYLOAD       — JSON string: {model, contents, systemInstruction, generationConfig}.
//   REPO          — owner/repo (github.repository).

const GH = 'https://api.github.com';
const BRANCH = 'gemini-cache';
const TTL_MS = 60 * 60 * 1000; // delete cached response files older than 1h

const TOKEN   = process.env.GITHUB_TOKEN   || '';
const GKEY    = process.env.GEMINI_API_KEY || '';
const RID     = process.env.RID            || '';
const PAYLOAD = process.env.PAYLOAD        || '{}';
const REPO    = process.env.REPO           || '';

function log(...a) { console.log('[gemini-proxy]', ...a); }

async function gh(path, opts = {}) {
  const res = await fetch(`${GH}/repos/${REPO}/${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers || {})
    }
  });
  return res;
}

// Ensure the orphan `gemini-cache` branch exists (create from default branch if missing).
async function ensureBranch() {
  let res = await gh(`git/refs/heads/${BRANCH}`);
  if (res.ok) return; // branch exists
  if (res.status !== 404) { log('ref check unexpected', res.status); }
  // Get default branch sha, then create the branch.
  const repoRes = await gh('');
  const repo = await repoRes.json();
  const def = repo.default_branch;
  const defRef = await (await gh(`git/refs/heads/${def}`)).json();
  const sha = defRef.object && defRef.object.sha;
  if (!sha) throw new Error('no-default-sha');
  const cre = await gh('git/refs', { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha }) });
  if (!cre.ok && cre.status !== 422) log('branch create', cre.status, await cre.text().catch(() => ''));
}

// Write {RID}.json to the branch with the result object.
async function publish(result) {
  await ensureBranch();
  const content = Buffer.from(JSON.stringify(result)).toString('base64');
  const body = JSON.stringify({
    message: `gemini ${RID} ${result.ok ? 'ok' : 'err'}`,
    content,
    branch: BRANCH,
    committer: { name: 'larsi-bot', email: 'bot@larsi.local' }
  });
  const res = await gh(`contents/${RID}.json`, { method: 'PUT', body });
  if (!res.ok && res.status !== 201) {
    // 201 = created. If 409/422 (race), retry once after fetching the file sha.
    if (res.status === 409 || res.status === 422) {
      const ex = await (await gh(`contents/${RID}.json?ref=${BRANCH}`)).json().catch(() => null);
      const sha = ex && ex.sha;
      if (sha) {
        const body2 = JSON.stringify({ message: `gemini ${RID} (retry)`, content, branch: BRANCH, sha,
          committer: { name: 'larsi-bot', email: 'bot@larsi.local' } });
        const res2 = await gh(`contents/${RID}.json`, { method: 'PUT', body: body2 });
        if (!res2.ok && res2.status !== 200) log('publish retry failed', res2.status);
        else log('published (retry)', RID);
        return;
      }
    }
    log('publish failed', res.status, await res.text().catch(() => ''));
  } else {
    log('published', RID, result.ok ? 'ok' : 'err');
  }
}

// Delete cached files older than TTL_MS (parses the timestamp prefix from the filename).
async function cleanup() {
  try {
    const res = await gh(`contents/?ref=${BRANCH}`);
    if (!res.ok) return;
    const files = await res.json();
    if (!Array.isArray(files)) return;
    const now = Date.now();
    const stale = files.filter(f => {
      const tsPart = String(f.name || '').split('-')[0];
      const ts = parseInt(tsPart, 36);
      if (!ts || isNaN(ts)) return false;
      return (now - ts) > TTL_MS;
    });
    for (const f of stale) {
      try {
        await gh(`contents/${f.name}`, {
          method: 'DELETE',
          body: JSON.stringify({ message: `cleanup ${f.name}`, sha: f.sha, branch: BRANCH,
            committer: { name: 'larsi-bot', email: 'bot@larsi.local' } })
        });
      } catch (_) { /* concurrent delete — ignore */ }
    }
    if (stale.length) log('cleaned', stale.length, 'stale files');
  } catch (e) { log('cleanup error', e.message); }
}

async function callGemini() {
  if (!GKEY) return { ok: false, error: 'no-key' };
  let payload;
  try { payload = JSON.parse(PAYLOAD); } catch { return { ok: false, error: 'bad-payload' }; }
  const model = payload.model || 'gemini-flash-latest';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-goog-api-key': GKEY },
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
      return { ok: false, error: code, detail: String(gerr.message || '').slice(0, 200) };
    }
    const cand = (data && data.candidates && data.candidates[0]) || null;
    const text = cand && cand.content && cand.content.parts && cand.content.parts.map(p => p.text || '').join('').trim();
    if (!text) return { ok: false, error: 'empty', finishReason: cand && cand.finishReason ? String(cand.finishReason) : '' };
    return { ok: true, text };
  } catch (e) {
    return { ok: false, error: 'network', detail: String(e && e.message || '').slice(0, 200) };
  }
}

(async () => {
  try {
    if (!TOKEN || !REPO || !RID) { log('missing env'); process.exit(1); }
    const result = await callGemini();
    await publish(result);
    await cleanup();
  } catch (e) {
    log('fatal', e && e.message);
    // Best-effort publish of the error so the browser isn't left polling forever.
    try { await publish({ ok: false, error: 'proxy-fatal', detail: String(e && e.message || '').slice(0, 200) }); } catch (_) {}
    process.exit(1);
  }
})();
