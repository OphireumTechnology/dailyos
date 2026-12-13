# DailyOS 2.0 Deployment Guide (GitHub Pages)

## Target Configuration

- **GitHub Repository**: `OphireumTechnology/dailyos`
- **Public URL**: `https://ophireumtechnology.github.io/dailyos/`
- **Production Base Path**: `/dailyos/` (controlled via `VITE_BASE_PATH=/dailyos/`)
- **Local Development Base Path**: `/` (default when `VITE_BASE_PATH` is unset)

## Automated Deployment via GitHub Actions

Two workflows are pre-configured:

1. `.github/workflows/ci.yml`: Runs on pushes and pull requests to `main` (`npm ci`, `typecheck`, `lint`, `test`, `VITE_BASE_PATH=/dailyos/ npm run build`, uploads `dist` artifact).
2. `.github/workflows/deploy.yml`: Runs on pushes to `main` or manual `workflow_dispatch`, validates the build, and publishes `./dist` via official `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3`, and `actions/deploy-pages@v4`.

## Repository Settings Required

In `OphireumTechnology/dailyos` -> **Settings** -> **Pages**:
- Set **Source** to **GitHub Actions**.
- Ensure **Enforce HTTPS** is enabled so the PWA Service Worker and Web App Manifest install cleanly.

## Manual Production Verification

```bash
npm ci
npm run verify
VITE_BASE_PATH=/dailyos/ npm run build
```

Verify that `dist/manifest.webmanifest`, `dist/sw.js`, `dist/pwa-192x192.png`, `dist/pwa-512x512.png`, `dist/pwa-maskable-512x512.png`, and `dist/apple-touch-icon.png` are present and that asset paths resolve under `/dailyos/`.
