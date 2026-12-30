# ✨ Ashvini AI Studio

A responsive Hindi-first creative workspace for voice, images and creator video workflows.

## Free Video Studio (new)

- Script-to-scene editor: blank lines split the script into scenes.
- Optional AI still-image generation for up to six scenes per click through the existing Cloudflare Workers AI image endpoint; this consumes account usage/quota and does not create motion video clips.
- Browser-side video rendering with Canvas + MediaRecorder; exports WebM.
- 16:9 YouTube, 9:16 Shorts and square layouts.
- Optional local voice-over or background audio file.
- PNG thumbnail export, local project save/load and calendar publishing reminder.
- Does not call a paid video-generation API. Rendering runs in the user's browser, not on a cloud server.
- YouTube auto-upload and unattended scheduled publishing are not enabled in this free static-site release. Use YouTube Studio to upload the exported video and schedule it.

## YouTube publishing (beta foundation)\n\n- The YouTube Publish panel supports Google OAuth browser authorization and resumable upload of a selected rendered video.\n- It can request YouTube scheduled publishing by uploading as private with a future `publishAt` timestamp. Verify the scheduled item in YouTube Studio.\n- Requires a Google Cloud OAuth Web Client ID, YouTube Data API v3 enabled, and the GitHub Pages origin added as an authorized JavaScript origin. Never put a client secret or refresh token in frontend code.\n- This is browser-assisted publishing, not unattended cloud automation. Background generation/upload after the browser closes still requires a secured persistent backend, OAuth refresh-token storage, queue/storage and scheduled worker.\n\n## Cloud YouTube automation backend (deployment required)

This Worker adds a protected job API, encrypted Google refresh-token storage, Google Drive media storage, and a five-minute Cron publisher. It uploads queued videos to YouTube as private scheduled videos shortly before their requested publish time. It does not generate videos in the cloud: use the free browser editor to render a video, then send the rendered file to the backend.

### Cloudflare setup

1. Create a D1 database named `ashvini-ai-studio`. No Google Drive bucket or paid storage activation is required; scheduled video files are stored in the connected Google Drive account (within its available storage quota).
2. Put the D1 database ID into `wrangler.toml` and bind D1 as `DB`.
3. Apply `migrations/0001_youtube_automation.sql` with `wrangler d1 migrations apply ashvini-ai-studio --remote`.
4. Set Worker secrets: `AUTOMATION_API_TOKEN` (long random API bearer token), `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, and `TOKEN_ENCRYPTION_KEY` (base64 encoding of exactly 32 random bytes). Set `YOUTUBE_REDIRECT_URI` to `https://YOUR-WORKER.workers.dev/api/youtube/oauth-callback`.
5. In Google Cloud, enable YouTube Data API v3 and Google Drive API, configure the OAuth consent screen, and add the exact Worker callback URL as an authorized redirect URI. The OAuth flow requests `youtube.upload` and `drive.file` permissions. Connect once through the protected `POST /api/youtube/oauth-url` endpoint; Google returns to the callback and the refresh token is encrypted before storage.
6. Deploy the Worker and verify `GET /health`. Keep the API token and OAuth client secret out of GitHub Pages and source control.

### Job API

All management endpoints require `Authorization: Bearer YOUR_AUTOMATION_API_TOKEN`.
- `POST /api/automation/jobs` JSON: `{"title":"...","description":"...","tags":["..."],"publish_at":"2030-01-01T12:00:00Z"}`. Returns a job ID and upload path.
- `PUT /api/automation/jobs/{id}/video` with the rendered video as the raw request body and its video MIME type.
- `GET /api/automation/jobs` lists the latest 50 jobs.
- `POST /api/youtube/oauth-url` returns the one-time Google authorization URL.
- `GET /api/youtube/status` checks whether a channel refresh token is stored.

Cron checks every five minutes and processes at most two videos per run in the 2–30 minute future window. Jobs must be uploaded before that window. YouTube API quota, account eligibility, upload processing and Cloudflare plan limits apply. A 90 MB upload cap is enforced for this free-tier setup; Google Drive storage quota and Cloudflare Worker request limits apply. This is a cloud publishing queue, not a free unlimited cloud video renderer.

## Existing tools

- Text to Voice uses the existing Worker route `POST /api/tts` and requires the configured SonexLabs account/key.
- AI Image uses Cloudflare Workers AI FLUX through `POST /api/image`; usage depends on the Cloudflare account's available free allocation and limits.
- The old external AI video API is disabled in the UI so the free edition does not unexpectedly call a paid provider.

## Important deployment notes

GitHub Pages publishes the frontend from `main`. This feature is prepared on a separate branch and must be merged to `main` before the live site changes.

The existing Cloudflare Worker remains separate. Do not paste API keys into browser code or commit secrets. A future cloud-render/upload release requires a persistent backend, storage, OAuth consent and YouTube Data API configuration; static GitHub Pages alone cannot run unattended jobs after the browser closes.

## Project files

- `index.html` — page structure and studio panels
- `style.css` — responsive styling
- `app.js` — navigation and existing voice/image integrations
- `free-video-studio.js` — free browser video editor and export
- `cloudflare-worker.js` — existing backend source

## Publish

Live site: https://ashvinirajak.github.io/ashvini-ai-studio/

## License

MIT — see [LICENSE](LICENSE).
