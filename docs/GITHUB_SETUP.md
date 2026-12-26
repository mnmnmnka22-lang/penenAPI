# Publishing on GitHub

**Repository name:** `penenAPI`
**Description (About):** Private AI client for Windows & Android — chat, images, video, files and instant apps via any OpenAI-compatible API. Secure key storage, EN/RU, theme catalog.
**Website:** (optional) your catalog or release page
**Topics:** `ai` `llm` `openai-compatible` `routerai` `deepseek` `electron` `android` `webview` `chat-client` `image-generation` `video-generation` `theme-catalog` `privacy` `i18n`

```bash
cd penenAPI
git init -b main
git add .
git status            # make sure no keys, .jks, .apk or .exe are listed
git commit -m "Initial commit"
git remote add origin https://github.com/<you>/penenAPI.git
git push -u origin main
```
Attach built `.apk`/`.exe` (zipped) to a GitHub **Release**, not to the repository.
After deploying the catalog server, add its URL to `web/config.js` and publish a new release.

If a key was ever pasted anywhere public, revoke it at the provider first — deleting a commit is not enough.
