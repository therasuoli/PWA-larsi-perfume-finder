# Larsi Gemini Relay (Vercel, US region)

This is the **free, US-region relay** that calls Gemini on behalf of the Cloudflare Worker.

## Why this exists

The PWA calls the Cloudflare Worker (`larsi-gemini`). The Worker does all the abuse-resistance
(origin allowlist, per-IP rate limit, model allowlist, payload validation, size cap) and keeps the
PWA-facing response format (`{ok:true,text}` / `{ok:false,error}`) unchanged.

But the Worker runs on Cloudflare's **free** plan, which **cannot pin a region** — so it executes at
the Cloudflare PoP nearest the caller (for users in Iran, a PoP near Iran; from the test sandbox,
HKG). Google geo-blocks those regions ("User location is not supported for the API use"), so the
Worker cannot call Gemini directly from there.

This Vercel function runs in **`iad1` (US East)** (`vercel.json` → `regions:["iad1"]`), so its
outbound IP is US-based and Gemini accepts the call. The Worker forwards the validated payload here
(with a shared secret `X-Relay-Token`); this function adds the Gemini key, calls Gemini, and
returns the raw Gemini JSON. The Worker then parses it exactly as before.

```
PWA  →  Cloudflare Worker (free, edge, abuse-resistance)  →  Vercel iad1 (US, this relay)  →  Gemini
```

## Deploy (one-time, ~5 minutes, free)

1. Go to **https://vercel.com** and sign in (GitHub login is easiest).
2. **Add New… → Project → Import Git Repository**. Select the repo
   `therasuoli/PWA-larsi-perfume-finder`.
3. In the import screen, under **Root Directory**, click **Edit** and select the **`relay/`**
   folder (so Vercel only sees `api/gemini.js` + `vercel.json` + `package.json`, not the PWA).
4. **Environment Variables** — add these two (Production + Preview + all environments):
   - `GEMINI_API_KEY` = your Google AI Studio key (the **same key** you put in Cloudflare).
   - `RELAY_TOKEN` = `relay_aee41308f37e6a692d31da9c9ec5e6da`  ← use **exactly this value** (it must
     match the Worker's `RELAY_TOKEN` secret, which I set for you).
5. Click **Deploy**. Wait ~30s. Copy the deployed URL, e.g. `https://larsi-gemini-relay.vercel.app`
   (Vercel assigns a random subdomain; use whatever it gives you).
6. **Tell me the Vercel URL.** I will then set `RELAY_URL=<that url>/api/gemini` in the Cloudflare
   Worker (secret) and the Worker will start using the relay. No PWA change, no rebuild — the PWA
   keeps calling the same Cloudflare Worker URL.

> The endpoint is `https://<your-vercel-url>/api/gemini` (the function lives at `api/gemini.js`).

## Verify it yourself (optional)

After I wire the Worker, a quick test from a browser/terminal:

```bash
curl -X POST https://larsi-gemini.didav2ry.workers.dev \
  -H "Origin: https://therasuoli.github.io" -H "Content-Type: application/json" \
  -d '{"model":"gemini-flash-latest","contents":[{"role":"user","parts":[{"text":"Say hello in one word."}]}]}'
# expect:  {"ok":true,"text":"Hello"}
```

If you instead see `{"ok":false,"error":"http-401", ...}`, the `RELAY_TOKEN` on Vercel does not
match the Worker's — re-paste the exact value above. If you see `{"ok":false,"error":"http-500",
...","detail":"GEMINI_API_KEY not set on relay"}`, the `GEMINI_API_KEY` env var is missing on Vercel.

## Files

- `api/gemini.js` — the relay function (auth via `X-Relay-Token`, calls Gemini, returns raw JSON).
- `vercel.json` — pins the region to `iad1` (US East).
- `package.json` — declares Node ≥18 (global `fetch` + `AbortSignal.timeout`).

## Cost / limits

Vercel **Hobby (free)**: 100 GB-hours of serverless execution per month, plenty for a PWA at
≤20 req/min/IP. No credit card required. The function sleeps between calls but cold-starts in
~1s — acceptable for a perfume-finder assistant.
