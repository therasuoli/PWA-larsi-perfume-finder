// Larsi Perfume Finder — Gemini API key holder (v8.14)
// ---------------------------------------------------------------------------
// This file is committed to the GitHub repo but holds NO secret: the key is EMPTY here.
// GitHub Push Protection blocks any live GCP API key committed to a public repo, so the key
// is NOT stored in the repo. Instead the OWNER enters it once in تنظیمات → «دستیار هوشمند»,
// and it is saved in the browser's localStorage (key: larsi_gemini_key). geminiChat() reads
// it from window.GEMINI_API_KEY (below) OR localStorage at call time.
//
// If you prefer the key to be committed in the repo itself (so every visitor uses Gemini
// with your key — note: this makes the key PUBLIC), you must click GitHub's push-protection
// unblock link for the blocked commit, then set the value below + redeploy. The empty default
// below is what ships by default.
//
// ⚠️ REGIONAL BLOCK (Iran): Gemini returns FAILED_PRECONDITION "User location is not
// supported" for requests from Iranian IPs. Users inside Iran without a VPN will fall back to
// the local rule-based assistant (after a one-time confirmation). Google-side limit.
// ---------------------------------------------------------------------------
window.GEMINI_API_KEY = '';
window.GEMINI_MODEL = 'gemini-flash-latest';
