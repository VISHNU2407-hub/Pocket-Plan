# PocketPlan

An AI-powered personal task manager and offline saved-links organizer.

## Repository Structure

- **[`app/`](./app)** — **Flutter / Android App** (primary mobile app with interactive `4×4` home screen widgets, circular progress rings, Share Sheet integration, AI image-to-task scanner, collapsible Lists, and offline My Collection). See [`app/README.md`](./app/README.md).
- **[`pocketplan/`](./pocketplan)** — **Play Store–Style Showcase Website** (`index.html`, `styles.css`, `script.js`) featuring app previews, install instructions, and a direct APK download button.
- **[`web/`](./web)** — **React + Vite Web App** (desktop/browser version using IndexedDB via Dexie.js and a local Vite proxy for Groq Vision).

## Quick Start

### Android App
```bash
cd app
flutter pub get
flutter run
```

### Showcase Website
Open `pocketplan/index.html` in any browser (or deploy the `pocketplan/` folder to Vercel, Netlify, or GitHub Pages).

### Web App
```bash
cd web
npm install
npm run dev
```
Add your `GROQ_API_KEY` to `web/.env.local` (see `web/.env.example`).

## Hosting Releases on GitHub

Use **GitHub Releases** to host `PocketPlan.apk` (recommended over GitHub Packages because Releases provide direct public download links with no authentication required):

1. Push your repo to GitHub.
2. Go to **Releases → Draft a new release**.
3. Tag it `v1.0.0` and upload `PocketPlan.apk`.
4. Copy the APK's direct download URL into `pocketplan/index.html`.
