import { ExpirationPlugin } from 'workbox-expiration';
import {
  cleanupOutdatedCaches,
  matchPrecache,
  precacheAndRoute,
} from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import {
  NetworkFirst,
  NetworkOnly,
  StaleWhileRevalidate,
} from 'workbox-strategies';

const AUTH_ORIGINS = new Set([
  'https://accounts.google.com',
  'https://www.googleapis.com',
  'https://oauth2.googleapis.com',
]);

// Activate updated service workers promptly and clean old precache versions.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// Never cache Google OAuth, userinfo, or Drive API traffic — strictly network-only.
registerRoute(
  ({ url }) => AUTH_ORIGINS.has(url.origin),
  new NetworkOnly()
);

// Navigation requests: NetworkFirst with 3s timeout, falling back to precached index.html.
const pageStrategy = new NetworkFirst({
  cacheName: 'kanvasbuku-pages-v1',
  networkTimeoutSeconds: 3,
  plugins: [
    new ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 7 * 24 * 60 * 60,
    }),
  ],
});

registerRoute(
  ({ request, url }) =>
    request.mode === 'navigate' && !AUTH_ORIGINS.has(url.origin),
  async (params) => {
    try {
      const response = await pageStrategy.handle(params);
      if (response) return response;
    } catch {
      // Fall through to precached app shell below.
    }
    const indexUrl = new URL('index.html', self.registration.scope).href;
    return (
      (await matchPrecache(indexUrl)) ||
      (await matchPrecache('/index.html')) ||
      (await matchPrecache('index.html')) ||
      Response.error()
    );
  }
);

// Cache non-auth static assets (fonts/images) with StaleWhileRevalidate.
registerRoute(
  ({ request, url }) =>
    !AUTH_ORIGINS.has(url.origin) &&
    ['image', 'font', 'style', 'script'].includes(request.destination) &&
    url.origin === self.location.origin,
  new StaleWhileRevalidate({
    cacheName: 'kanvasbuku-assets-v1',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 80,
        maxAgeSeconds: 30 * 24 * 60 * 60,
      }),
    ],
  })
);
