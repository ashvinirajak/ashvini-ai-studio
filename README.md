# ✨ Ashvini AI Studio

A responsive Hindi-first creative workspace for voice previews, AI image creation and AI video workflows.

## Current public release

- Responsive landing page and studio navigation.
- Hindi/English browser speech preview using the Web Speech API. Available voices depend on the visitor's device and browser.
- Separate AI Image and AI Video workspaces with prompt, aspect-ratio and style/duration inputs.
- Live health indicator for the existing Cloudflare Worker.
- Honest preview states: image/video generation controls stay disabled until their secure provider endpoints are connected and tested.

## Service readiness

| Service | Current state | What is still needed |
| --- | --- | --- |
| Text to Voice | Browser preview works where supported | Secure server-side speech API integration and MP3 download |
| AI Image | Workspace UI prepared | Verified image-generation endpoint, output handling and download |
| AI Video | Workspace UI prepared | Active provider plan, verified API endpoint, job polling and video download |

The public site must not claim that a generator is working until a real end-to-end generation test succeeds. Do not put provider API keys in browser JavaScript or commit them to this repository; secrets belong only in the backend environment.

## Project files

- `index.html` — page structure and studio panels
- `style.css` — responsive visual design
- `app.js` — navigation, browser voice preview and backend health check

## Publish

GitHub Pages is configured to publish the `main` branch from the repository root. New commits to `main` are published by GitHub Pages automatically.

Live site: https://ashvinirajak.github.io/ashvini-ai-studio/

## Backend

The frontend checks this Cloudflare Worker health route:

https://ashvini-ai-backend.ashvinirajak10.workers.dev/

The health route only confirms that the worker responds; it does not prove that voice, image or video generation endpoints are available.

## License

MIT — see [LICENSE](LICENSE).
