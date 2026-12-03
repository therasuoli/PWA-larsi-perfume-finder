# larsi-gemini Worker

Cloudflare Worker that proxies Gemini from Cloudflare's edge (non-Iran IP) so the Larsi PWA can use
Gemini without a VPN. The Gemini API key lives only in the Worker secret `GEMINI_API_KEY` — never
in the browser or repo. Full setup + threat model: `../docs/OWNER-SETUP.md`.

## Files

- `index.js` — the Worker (module format). Origin allowlist + per-IP KV rate limit + 4MB body cap +
  model allowlist + payload validation + 45s upstream timeout. **No APP_TOKEN** — the browser holds
  nothing (CORS is not authentication).
- `wrangler.toml` — deploy config + the `RATE_LIMIT` KV namespace binding.

## Deploy

```bash
CLOUDFLARE_API_TOKEN=<token> CLOUDFLARE_ACCOUNT_ID=cf45a5506b23971a5fca97e3c13dde3e npx wrangler@latest deploy
echo "<gemini-key>" | CLOUDFLARE_API_TOKEN=<token> CLOUDFLARE_ACCOUNT_ID=cf45a5506b23971a5fca97e3c13dde3e npx wrangler@latest secret put GEMINI_API_KEY
```

Or let `.github/workflows/deploy-worker.yml` deploy on every push to `worker/` (needs GitHub Secrets
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `GEMINI_API_KEY`).

## Raising the abuse bar (optional)

The current layers (origin + per-IP rate limit + validation) cap a single source but a determined
actor with rotating IPs can still consume some quota. To add **human verification**, integrate
Cloudflare Turnstile: render the widget in the PWA, send its token with each request, and verify it
in the Worker via `https://challenges.cloudflare.com/turnstile/v0/siteverify` before calling Gemini.
The Turnstile site key is public (in the PWA); the secret key is a Worker secret.
