# ✨ Ashvini AI Studio

A responsive, dark-themed creative workspace for Hindi voice previews, AI image concepts and AI video workflows.

## Live features in this version

- Responsive landing page and studio navigation.
- Hindi/English speech preview using the browser's Web Speech API (voice availability depends on the device/browser).
- Separate AI Image and AI Video workspaces with prompt and format inputs.
- Backend health indicator for the existing Cloudflare Worker.

## Important service status

The current public frontend is a **studio preview**, not a claim that every generator is live:
- Text-to-Voice currently offers browser speech preview. Server-side MP3 generation is not connected in this frontend yet.
- AI Image and AI Video panels are prepared, but generation buttons remain disabled until their server endpoints and provider credentials are verified.
- Never put provider API keys in browser JavaScript or commit them to this repository. Store secrets only in the backend provider.

## Project files

- `index.html` — page structure and studio panels
- `style.css` — responsive visual design
- `app.js` — navigation, browser voice preview and backend health check
- `.github/workflows/deploy.yml` — GitHub Pages deployment

## Publish with GitHub Pages

A GitHub Actions workflow is included to publish the static site from the `main` branch. In the repository, open **Settings → Pages** and confirm that the publishing source is **GitHub Actions** if GitHub asks for a source selection. Then check the **Actions** tab for the deployment run.

After a successful deployment, the site is normally available at:

`https://ashvinirajak.github.io/ashvini-ai-studio/`

## Backend

The frontend currently checks the existing Cloudflare Worker health route:

`https://ashvini-ai-backend.ashvinirajak10.workers.dev/`

Only public health information is requested from the browser. Provider secrets must remain server-side.

## License

MIT — see [LICENSE](LICENSE).
