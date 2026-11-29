# Social Dojo

Social Dojo is a self-hosted social-content workspace. This repository starts
empty: it deliberately contains no accounts, posts, media, database, provider
keys, credentials, remote links, or personal settings.

## Run locally (Windows, macOS, or Linux)

Install Node.js 22 or newer, then from the repository root run:

```bash
cd app
npm ci
npm run build
SOCIAL_DOJO_DATA_DIR="../data" node local/server.mjs
```

Open `http://127.0.0.1:5190` in your browser. The first launch automatically
creates an empty `data/social-dojo.sqlite` database and a `data/media` folder.
Those files are intentionally ignored by Git.

On Windows PowerShell, use:

```powershell
cd app
npm ci
npm run build
$env:SOCIAL_DOJO_DATA_DIR = "..\data"
node local/server.mjs
```

Keep that terminal open while using the app. Stop the server with `Ctrl+C`.

## AI and social providers

After it starts, configure AI providers and social integrations inside the
app. Use your own API keys. For local Ollama, start Ollama on the same computer
and use `http://127.0.0.1:11434/v1`.

## iPhone and Android

Mobile apps need a hosted HTTPS Social Dojo server, because phones cannot run
this local Node server in the background. A Capacitor iOS/Android shell can
then open that public server. Do not point a public mobile app at a private
Tailscale address or commit a data folder to this repository.

## Windows executable release

The Windows `.exe` is not stored in the source tree. When it is ready, attach
it to a GitHub **Release** for this repository, along with a version number and
Windows installation notes. GitHub Releases are the right place for compiled
downloads; the source repository remains small and auditable.

## Privacy checklist before publishing

- Do not add `data/`, `credential-key/`, `remote.json`, or SQLite files.
- Do not add `.env` files, API keys, browser exports, or personal media.
- Verify `git status` before every push.
