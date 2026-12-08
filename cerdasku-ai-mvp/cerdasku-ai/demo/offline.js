/* Offline reader registration and an honest status line.
 *
 * The service worker only caches the static shell (see sw.js). Registration is
 * best-effort and silent on failure: file:// previews, private modes and older
 * browsers simply keep working online. Nothing here may claim that account
 * data was synced, and nothing here stores tokens.
 */
(function (root) {
  'use strict';

  const STATUS_OFFLINE = 'Mode offline: halaman tersimpan di perangkat ini. Sinkronisasi akun dan AI daring menunggu jaringan.';
  const STATUS_UNSAVED = 'Mode offline: halaman ini belum tersimpan untuk offline.';

  function supported() {
    try {
      return Boolean(root.navigator && 'serviceWorker' in root.navigator && root.isSecureContext);
    } catch (_) {
      return false;
    }
  }

  function isOnline() {
    try { return root.navigator.onLine !== false; } catch (_) { return true; }
  }

  function offlineNotice(cached) {
    if (isOnline()) return '';
    return cached ? STATUS_OFFLINE : STATUS_UNSAVED;
  }

  // Ask the worker whether the shell is usable offline. A worker that is still
  // installing, or no worker at all, counts as "not saved yet".
  async function shellSaved(reg) {
    if (!reg || !reg.active) return false;
    try {
      const cache = await root.caches.open('cerdasku-demo-v1-shell');
      return Boolean(await cache.match(new URL('index.html', reg.scope).toString()) ||
        await cache.match(new URL('./', reg.scope).toString()));
    } catch (_) {
      return false;
    }
  }

  async function register() {
    if (!supported()) return null;
    try {
      const reg = await root.navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' });
      // A new worker should not take over a tab with unsent account events; it
      // only activates on the next navigation via skipWaiting in sw.js.
      return reg;
    } catch (_) {
      return null;
    }
  }

  root.CerdasKuOffline = Object.freeze({
    supported, isOnline, offlineNotice, shellSaved,
    start: async function start() {
      const reg = await register();
      if (reg) {
        try { await reg.update(); } catch (_) { /* offline: keep the cached copy */ }
      }
      return { registered: Boolean(reg), saved: await shellSaved(reg) };
    },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
