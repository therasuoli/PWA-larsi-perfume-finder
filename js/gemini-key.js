// Larsi Perfume Finder — Gemini model config (v9.0)
// ---------------------------------------------------------------------------
// The Gemini API KEY is NOT here, NOT in the browser, NOT in the repo. It lives ONLY in the
// Cloudflare Worker secret `GEMINI_API_KEY`, set via the Cloudflare dashboard or
// `wrangler secret put GEMINI_API_KEY` (see worker/wrangler.toml + .github/workflows/deploy-worker.yml).
//
// v9.0: the browser holds NO secret. It POSTs a Gemini payload to the Worker (cfg.gemini.workerUrl)
// with no token; the Worker enforces an origin allowlist + per-IP rate limiting (KV) + a model
// allowlist + payload validation, then calls Gemini from Cloudflare's edge (non-Iran IP) — so
// Gemini never sees an Iranian IP and the geo-block (FAILED_PRECONDITION "User location is not
// supported") is bypassed WITHOUT a VPN. Latency ~0.5s. There is no APP_TOKEN / manual key field.
//
// This file only pins the Gemini model name the frontend sends in the chat payload. Image
// recognition (identify.js) uses 'gemini-2.0-flash' (vision-capable) explicitly.
// ---------------------------------------------------------------------------
window.GEMINI_MODEL = 'gemini-flash-latest';
