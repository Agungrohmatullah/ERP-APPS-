# KanvasBuku v2 — Offline-First PWA + Google Login + Drive Sync

KanvasBuku is a 100% free, offline-first bookkeeping & ERP web app for Indonesian UMKM (small businesses). All data lives locally in IndexedDB isolated per Google account and syncs directly to each user's hidden Google Drive `appDataFolder` with zero backend servers and zero paid APIs.

## Key Capabilities (v2)

- **Setup Draft Persistence**: The 5-step setup wizard saves step and filled inputs to `localStorage` (`kanvasbuku:setup_draft`) via `useFormDraft` and restores automatically across navigation or page reloads. Drafts are cleared only after persistence to IndexedDB succeeds.
- **Google OAuth 2.0 Login (GIS Token Model)**: Client-side sign-in using Google Identity Services with scope locked to `https://www.googleapis.com/auth/drive.appdata`. No client secret exists anywhere in the repository.
- **Per-User Storage Isolation**: IndexedDB (`kanvasbuku`, store `data`) via `idb` prefixes every record key with `${userId}:${key}`. User A never sees User B's data on the same browser.
- **Google Drive Sync (`drivestash`)**: Bidirectional sync to each user's hidden Google Drive `appDataFolder` with Last-Write-Wins (LWW) conflict resolution, debounced auto-sync (~1s after writes), startup sync, online-event sync, and a non-blocking `SyncBadge` in the header.
- **True Offline-First PWA**: Custom Workbox service worker (`public/service-worker.js`) built via `vite-plugin-pwa` in `injectManifest` mode, with precaching, `NetworkFirst` (3s timeout) navigation fallback to `index.html`, and strict `NetworkOnly` handling for Google auth/Drive origins (`accounts.google.com`, `www.googleapis.com`, `oauth2.googleapis.com`).
- **One-Time Migration**: On first login after upgrading to v2, un-prefixed records in `kanvasbuku/data` and any data from legacy v1 `kanvasbuku_erp_db` are moved under the signed-in user's prefix and old records are cleared (migration count logged to console).

## Google Cloud Console Setup

1. Go to Google Cloud Console → create or select a project.
2. APIs & Services → Library → enable Google Drive API.
3. APIs & Services → OAuth consent screen:
   - User type: External
   - App name: KanvasBuku
   - Scopes: add `https://www.googleapis.com/auth/drive.appdata`
   - Add the developer’s own Google account as a test user (until app is verified)
4. APIs & Services → Credentials → Create Credentials → OAuth client ID:
   - Application type: Web application
   - Authorized JavaScript origins: `http://localhost:5173` and the production domain
   - No client secret is needed (Token Model only)
5. Copy the Client ID into `.env` as `VITE_GOOGLE_CLIENT_ID`.
6. Note for users: because the app is unverified, Google shows a consent warning; users click “Advanced → Proceed” once. This is normal for apps under 100 users before verification.

> **Scope note (`drive.appdata` & user profile):** Because the OAuth scope is strictly locked to `https://www.googleapis.com/auth/drive.appdata`, `GoogleAuthProvider` calls `https://www.googleapis.com/oauth2/v3/userinfo` first and automatically falls back to `https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,permissionId,photoLink)` (which is authorized by `drive.appdata`) if `userinfo` returns `401`/`403`.

## Environment Variables

Create a `.env` file locally (see `.env.example`):

```env
VITE_GOOGLE_CLIENT_ID="YOUR_OAUTH_CLIENT_ID.apps.googleusercontent.com"
```

Never add a client secret to `.env` or anywhere in the frontend codebase.

## Important Security Limitation (By Design)

Access tokens are stored **in React state (memory) only** and are never written to `localStorage` or `sessionStorage`. As a result, **access tokens do not survive page reloads** — users re-authenticate with Google after refreshing the page. This is intentional to minimize token exposure on shared devices.

## Local Development & Build

```bash
npm install
npm run dev      # Dev server (port 3000)
npm run lint     # TypeScript check (tsc --noEmit)
npm run build    # Production build into dist/ (compiles custom Workbox SW)
npm run preview  # Serve dist/ locally to verify offline-first PWA behavior
```

## Deployment (GitHub Pages)

This repository includes `.github/workflows/deploy.yml` for zero-cost hosting on GitHub Pages (controlling the deployed `service-worker.js` directly instead of AI Studio Deploy):

1. Push to the `main` branch on GitHub.
2. In your GitHub repo settings: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. (Optional) Add repository secret `VITE_GOOGLE_CLIENT_ID` under **Settings → Secrets and variables → Actions** so the workflow injects your OAuth Client ID during `npm run build`.
4. Add your production GitHub Pages origin (e.g. `https://<username>.github.io`) to **Authorized JavaScript origins** in Google Cloud Console.

The workflow runs `npm ci && npm run build` with `VITE_BASE_PATH=/<repo-name>/` and publishes `dist/` via `actions/deploy-pages`.

## Testing Checklist

- [ ] Fill setup wizard partially → refresh → values restored at correct step
- [ ] Complete wizard → draft cleared → Setup reopens empty
- [ ] Sign in with Google → dashboard loads
- [ ] Create data as user A → visible
- [ ] Sign out → sign in as user B → user A’s data NOT visible
- [ ] Offline → app fully usable → badge offline
- [ ] Back online → sync auto-runs → badge synced
- [ ] Cold-start offline (fresh tab, network off) → app opens
- [ ] Built output contains custom `dist/service-worker.js` with Workbox precache manifest populated
- [ ] No paid service, no client secret, no server code in repo
