// Larsi Perfume Finder — Gemini model config (v8.16)
// ---------------------------------------------------------------------------
// The Gemini API KEY is NOT here, NOT in the browser, NOT in the repo. It lives ONLY in the
// Cloudflare Worker secret `GEMINI_API_KEY`, set via the Cloudflare dashboard or
// `wrangler secret put GEMINI_API_KEY` (see worker/wrangler.toml). The browser holds only a
// low-privilege APP_TOKEN (entered in تنظیمات → «دستیار هوشمند (Gemini)») which it sends as
// Bearer to the Worker (cfg.gemini.workerUrl). The Worker validates APP_TOKEN, then calls Gemini
// from Cloudflare's edge (non-Iran IP) — so Gemini never sees an Iranian IP and the geo-block
// (FAILED_PRECONDITION "User location is not supported") is bypassed WITHOUT a VPN. Latency ~0.5s.
//
// This file only pins the Gemini model name the frontend sends in the proxy payload.
// ---------------------------------------------------------------------------
window.GEMINI_MODEL = 'gemini-flash-latest';
