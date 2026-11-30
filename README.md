# ✨ Ashvini AI Studio

A responsive Hindi-first creative workspace for voice generation, AI image creation and AI video workflows.

## Current public release

- Responsive landing page and studio navigation.
- Text to Voice interface connected to the SonexLabs MP3 endpoint (`POST /api/tts`) with six Hindi voice choices, audio preview and MP3 download.
- AI Image interface connected to the Cloudflare Workers AI FLUX.1 schnell endpoint (`POST /api/image`) with image preview and download.
- AI Video workspace remains safely disabled until the Agnes account has an active plan/balance and its full create/status/download flow is verified.
- Worker health indicator checks `/health`.

## Important deployment step

The frontend changes are published automatically by GitHub Pages after commits to `main`.

The Cloudflare Worker source is stored in [cloudflare-worker.js](cloudflare-worker.js). **It must also be deployed to the existing Worker** before the GitHub Pages frontend can call it. The CORS allowlist in that file includes:

- `https://ashvinirajak.github.io`
- The previous Hugging Face Space origins.

In Cloudflare, open Workers & Pages → `ashvini-ai-backend` → Edit Code, replace the Worker code with `cloudflare-worker.js`, and Deploy. Keep existing Worker secrets configured; do not paste secrets into this repository or browser code.

## Required backend configuration

- Secret `SONEX_API_KEY` for SonexLabs voice generation.
- Workers AI binding named `AI` for FLUX image generation.
- Secret `AGNES_API_KEY` is used by the dormant video API routes; a funded/active Agnes plan is required before enabling video generation.

## Service readiness

| Service | Frontend integration | Remaining requirement |
| --- | --- | --- |
| Text to Voice | MP3 generation, playback and download wired | Deploy updated Worker and verify SonexLabs account access |
| AI Image | Generate, preview and download wired | Deploy updated Worker and confirm Workers AI binding/usage |
| AI Video | UI intentionally disabled | Active Agnes plan/balance; verify asynchronous job status and video download before enabling |

The public site must not claim a generator is working until real end-to-end generation succeeds. Do not put provider API keys in browser JavaScript or commit them to this repository; secrets belong only in the backend environment.

## Project files

- `index.html` — page structure and studio panels
- `style.css` — responsive visual design
- `app.js` — navigation, voice MP3 and image API integration
- `cloudflare-worker.js` — backend source with GitHub Pages CORS

## Publish

GitHub Pages publishes the `main` branch from the repository root.

Live site: https://ashvinirajak.github.io/ashvini-ai-studio/

## Backend

https://ashvini-ai-backend.ashvinirajak10.workers.dev/health

A successful health response only confirms that the Worker responds; generation endpoints require their own provider configuration and tests.

## License

MIT — see [LICENSE](LICENSE).
