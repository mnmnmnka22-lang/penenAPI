# penenAPI

**A private, fast AI client for Windows and Android.** Chat, create images, videos, documents and ready-to-run apps through any OpenAI-compatible API (RouterAI, DeepSeek, or your own endpoint). One shared UI, your API key never leaves secure storage.

🇷🇺 [Читать на русском](README.ru.md)

## Features
- **Chat** with history, search, rename, export; streaming answers, stop, retry, edit messages; Markdown, code blocks with copy.
- **“＋” menu (ChatGPT-style):** add photos & files, create **images**, **videos**, **files** (Word, Excel with formulas, PowerPoint, PDF, Markdown, CSV, JSON, code), **apps**; thinking, web search, deep research, study mode, “improve my prompt”.
- **Instant apps:** when the model returns a full HTML page it opens immediately in a sandbox (side panel on PC, separate window on Android).
- **Model abilities:** every model shows badges — 👁 sees images, 📎 reads files, 🧠 reasons, 🖼 creates images, 🎬 creates video — with a searchable picker.
- **Android:** camera & video (frames are sent to the model), floating screenshot button over other apps, battery-friendly.
- **Windows:** global hotkey `-` + `=` for a screenshot, window opacity, mini always-on-top mode, low-end PC mode.
- **Modes:** Eco / Balanced / Quality. 36 built-in themes + a **community theme catalog** (share a theme with up to 3 photos).
- **English / Русский** interface switch.
- **Built-in assistant** that edits the app’s look from a description (sandboxed, reviewed before applying).

## Security (short)
The API key is stored with OS encryption (Windows DPAPI via Electron `safeStorage`, Android Keystore AES-256-GCM). The page never sees it: native code injects it into requests, only to approved hosts. Details and limits: [SECURITY.md](SECURITY.md). **Never commit keys** — `.gitignore` already blocks common secret files.

## Download
Prebuilt files are attached to [Releases](../../releases) (if you published any). Otherwise build them yourself:

### Windows
```bash
cd desktop
npm install
npm start          # run in dev mode
npm run pack       # out/penenAPI-win32-x64/penenAPI.exe
makensis installer/setup.nsi   # optional installer (needs NSIS)
```
### Android (APK, no Gradle)
```bash
sudo apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
cd android && KEYSTORE_PASS='choose-a-password' ./build_apk.sh
```
The signing key is created in `~/.penenapi/` and is never committed. Keep it: updates must be signed with the same key.

## Theme catalog server (optional)
`server/` is a dependency-free Node server where people publish themes (3 colors + up to 3 photos) and everyone can browse and download them. New themes are moderated. See [server/README.md](server/README.md). Put your server address in `web/config.js` (`catalogServers`) and every build will connect to it automatically. A read-only catalog on GitHub also works (`catalog/`).

## Project layout
```
web/      shared UI (HTML/CSS/JS), i18n, libs/ (third-party, see web/libs/README.md)
desktop/  Electron main/preload, packaging scripts, NSIS installer
android/  Java sources, manifest, APK build script
server/   theme catalog server + Dockerfile + render.yaml
catalog/  sample static catalog
docs/     publishing notes
```

## Limitations
Web search and “thinking” are sent in OpenRouter format and work only if your provider/model supports them. Image/video generation depends on your provider plan. On Android PDF export uses the system print dialog.

## License
MIT — see [LICENSE](LICENSE).
