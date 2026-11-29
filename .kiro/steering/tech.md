# Tech Stack

- pnpm monorepo (workspaces: `packages/*`, `apps/*`)
- TypeScript 5.6, strict mode
- `apps/web`: React 18 + Vite 5
- `packages/core`: Vitest + fast-check (property-based tests)
- Audio: ggwave compiled to WASM, via the Web Audio API
- `apps/checkin-api`: Netlify Functions v2 (Web `Request`/`Response` handlers), deployed with the web app on Netlify
- Routing: each function sets its own path through `config.path`; `netlify.toml` has no `/api/*` redirects
- Storage: Netlify Blobs, always opened with `consistency: 'strong'` so a check-in is visible to the next read
- Local work: `pnpm dev` (`netlify dev --filter @screech/web`) serves the app and the functions together over one port

## Conventions
- All protocol, compression and crypto logic lives in packages/core as pure functions; apps only call it
- No `any`; prefer explicit types for public APIs
- Every core function gets property-based tests (fast-check) as well as unit tests
- Run tests with `pnpm test` from the root
- Must work on both mobile Safari (iOS) and Chrome (Android and desktop)
- Mic access needs HTTPS and a user gesture; create or resume the AudioContext inside a tap handler
- Request the mic with echoCancellation, noiseSuppression and autoGainControl turned off, so the browser doesn't filter out the tones
- Never hardcode the sample rate (Safari often uses 44.1 kHz, Chrome 48 kHz); read it from the AudioContext