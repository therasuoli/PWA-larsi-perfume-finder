// Larsi Perfume Finder — Gemini model config (v8.15)
// ---------------------------------------------------------------------------
// The Gemini API KEY is NOT here, NOT in the browser, NOT in the repo. It lives ONLY in the
// GitHub repository Secret `GEMINI_API_KEY`, read at run time by the proxy Action
// (.github/scripts/gemini-proxy.mjs). The browser holds only a fine-grained PAT (entered in
// تنظیمات → «دستیار هوشمند (Gemini)») which triggers that Action. The Action calls Gemini from
// a GitHub Actions runner (US/EU IP) — so Gemini never sees an Iranian IP and the geo-block
// (FAILED_PRECONDITION "User location is not supported") is bypassed WITHOUT a VPN.
//
// This file only pins the Gemini model name the frontend sends in the proxy payload.
// ---------------------------------------------------------------------------
window.GEMINI_MODEL = 'gemini-flash-latest';
