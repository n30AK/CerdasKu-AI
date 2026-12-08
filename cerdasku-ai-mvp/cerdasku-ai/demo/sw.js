/* CerdasKu offline reader — a deliberately small, deny-by-default service worker.
 *
 * Scope of this cache:
 *  - only the static student shell (HTML/CSS/JS/brand icons) is cached;
 *  - API, Auth, Studio and every cross-origin request is never cached, so
 *    tokens and account data cannot be replayed from the cache;
 *  - account sync already keeps an explicit local queue, so the page can start
 *    offline but must not pretend it has synced.
 *
 * This is a prototype offline reader, not an offline-first product: the
 * catalogue lives in one large script, progress is stored by the page itself,
 * and nothing here guarantees data durability.
 */
'use strict';

const VERSION = 'cerdasku-demo-v1';
const SHELL_CACHE = `${VERSION}-shell`;
const NAVIGATION_TIMEOUT_MS = 4000;

// Every runtime file the student page loads. base.css holds the layout that
// used to be inline; pathname checks below use these same paths.
const SHELL_ASSETS = [
  './',
  'index.html',
  'base.css',
  'design.css',
  'comparison.css',
  'offline.js',
  'progress.js',
  'supabase-config.js',
  'account-sync.js',
  'tutor-memory.js',
  'tutor-speech.js',
  'tutor-ui.js',
  'exam-bank.js',
  'human-audio.js',
  'comparison-ui.js',
  'catalog-ui.js',
  'studio-feed.js',
  'app.js',
  'manifest.webmanifest',
  'assets/icons/favicon.ico',
  'assets/icons/icon-32.png',
  'assets/icons/icon-180.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png',
  'assets/cerdasku-logo.png',
  'assets/nara-tutor.jpg',
  'assets/jelajah-belajar.jpg',
];

// Paths that must never enter the cache, in addition to anything with a query.
const NEVER_CACHE = [/\/api\//, /\/auth\/v1\//, /\/rest\/v1\//, /\/studio\//, /auth-callback/, /csp-eval-probe/];

function scopeUrl() {
  return new URL(self.registration.scope);
}

function isSameOrigin(url) {
  return url.origin === scopeUrl().origin;
}

function isCacheable(request, url) {
  if (request.method !== 'GET') return false;
  if (!isSameOrigin(url)) return false;
  if (url.search) return false;
  if (NEVER_CACHE.some(pattern => pattern.test(url.pathname))) return false;
  return url.pathname.startsWith(scopeUrl().pathname);
}

// file:// previews and browsers without a Cache API must keep working untouched.
const CACHEABLE_ORIGIN = (() => {
  try {
    const scope = scopeUrl();
    return (scope.protocol === 'https:' || scope.hostname === 'localhost' || scope.hostname === '127.0.0.1') &&
      typeof caches !== 'undefined';
  } catch (_) {
    return false;
  }
})();

self.addEventListener('install', event => {
  if (!CACHEABLE_ORIGIN) { return; }
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // addAll fails the whole install if one file is missing; add individually so
    // a single renamed asset does not silently disable offline mode.
    await Promise.all(SHELL_ASSETS.map(async assetName => {
      try {
        // A worker fetch carries the worker script as Referer unless it is set
        // explicitly; the page asks for no-referrer, so precaching must too.
        const request = new Request(new URL(assetName, self.registration.scope), {
          cache: 'reload',
          referrerPolicy: 'no-referrer',
          // Same-origin shell files only; never send credentials with the cache fill.
          credentials: 'same-origin',
        });
        const response = await fetch(request);
        // Never store an auth/error page as the offline shell.
        if (response.ok && response.type === 'basic') await cache.put(request, response);
      } catch (_) { /* the next update retries; the page still works online */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  if (!CACHEABLE_ORIGIN) { return; }
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('cerdasku-demo-') && key !== SHELL_CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function fromCache(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  // Directory-style navigation such as ./ may be stored under index.html.
  const url = new URL(request.url);
  if (url.pathname.endsWith('/')) return cache.match(new URL('index.html', url).toString());
  return undefined;
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await fromCache(request);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', event => {
  if (!CACHEABLE_ORIGIN) return;
  const { request } = event;
  const url = new URL(request.url);
  if (!isCacheable(request, url)) return; // let the browser do normal, uncached networking

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      // A slow network must not block an already-cached shell for ever.
      const timeout = new Promise(resolve => setTimeout(() => resolve(null), NAVIGATION_TIMEOUT_MS));
      const network = fetch(request).then(async response => {
        if (response.ok) {
          const cache = await caches.open(SHELL_CACHE);
          await cache.put(new URL('index.html', url).toString(), response.clone());
        }
        return response;
      }).catch(() => null);
      const winner = await Promise.race([network, timeout]);
      return winner || (await fromCache(request)) || (await fromCache(new Request(new URL('index.html', url)))) ||
        new Response('Halaman ini belum tersimpan untuk mode offline.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    })());
    return;
  }

  event.respondWith(fromCache(request).then(cached => cached || networkFirst(request)));
});
