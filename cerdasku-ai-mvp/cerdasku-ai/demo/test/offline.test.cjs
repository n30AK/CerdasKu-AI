const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const offlineSource = fs.readFileSync(path.join(__dirname, '../offline.js'), 'utf8');
const swSource = fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');

test('the page registers the worker and loads its helper without inline code', () => {
  assert.ok(html.includes('<script src="offline.js"></script>'), 'offline helper is a same-origin file');
  assert.ok(!/serviceWorker\.register/.test(html), 'registration does not live in the HTML');
  assert.match(swSource, /navigator\.serviceWorker|self\.addEventListener\('fetch'/);
});

test('the service worker never caches API, auth, Studio or cross-origin responses', () => {
  const scope = 'https://cerdasku.test/demo/';
  const never = [/\/api\//, /\/auth\/v1\//, /\/rest\/v1\//, /\/studio\//, /auth-callback/, /csp-eval-probe/];
  const sameOrigin = url => new URL(url).origin === new URL(scope).origin;
  const cacheable = (url, method = 'GET') => {
    const parsed = new URL(url);
    if (method !== 'GET' || !sameOrigin(url) || parsed.search || !parsed.pathname.startsWith('/demo/')) return false;
    return !never.some(pattern => pattern.test(parsed.pathname));
  };
  assert.equal(cacheable('https://cerdasku.test/demo/app.js'), true);
  assert.equal(cacheable('https://cerdasku.test/demo/assets/icons/icon-192.png'), true);
  for (const url of [
    'https://cerdasku.test/api/tutor',
    'https://cerdasku.test/demo/api/tutor',
    'https://fjofliedfngkipqotbhn.supabase.co/auth/v1/token',
    'https://fjofliedfngkipqotbhn.supabase.co/rest/v1/catalog_practice_events',
    'https://cerdasku.test/studio/api/state',
    'https://cerdasku.test/demo/auth-callback.html',
    'https://cerdasku.test/demo/app.js?v=2',
    'https://cerdasku.test/elsewhere/app.js',
  ]) {
    assert.equal(cacheable(url), false, url);
  }
  assert.equal(cacheable('https://cerdasku.test/demo/catalog-practice-events', 'POST'), false);
  // The actual worker source must carry the same deny-list, not only this copy.
  for (const pattern of ['\\/api\\/', '\\/auth\\/v1\\/', '\\/rest\\/v1\\/', '\\/studio\\/', 'auth-callback']) {
    assert.ok(swSource.includes(pattern), `${pattern} must be denied by sw.js`);
  }
  assert.ok(swSource.includes("request.method !== 'GET'"));
  assert.ok(swSource.includes('ignoreSearch'), 'cached shell lookup ignores query strings');
  // The page sets no-referrer; precaching must not leak a worker Referer either.
  assert.ok(swSource.includes("referrerPolicy: 'no-referrer'"), 'precache fetches must withhold the Referer');
});

test('the shell cache lists every runtime file the student page loads', () => {
  const listed = swSource.slice(swSource.indexOf('const SHELL_ASSETS'), swSource.indexOf('];', swSource.indexOf('const SHELL_ASSETS')));
  for (const name of ['index.html', 'base.css', 'design.css', 'comparison.css', 'app.js', 'offline.js', 'exam-bank.js',
    'account-sync.js', 'studio-feed.js', 'catalog-ui.js', 'manifest.webmanifest', 'assets/icons/icon-192.png']) {
    assert.ok(listed.includes(`'${name}'`), `${name} missing from SHELL_ASSETS`);
  }
  // Every script and stylesheet referenced by the page must be prefetched too.
  for (const match of html.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)) {
    const asset = match[1];
    if (asset.startsWith('http')) continue;
    assert.ok(listed.includes(`'${asset}'`), `${asset} is loaded by index.html but not prefetched`);
  }
});

function loadOffline(window = {}) {
  const sandbox = { navigator: {}, isSecureContext: true, URL, ...window };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(offlineSource, sandbox);
  return sandbox.CerdasKuOffline;
}

test('offline status is honest and never claims a sync happened', async () => {
  const online = loadOffline({ navigator: { onLine: true } });
  assert.equal(online.offlineNotice(true), '');
  assert.equal(online.offlineNotice(false), '');

  const offline = loadOffline({ navigator: { onLine: false } });
  const saved = offline.offlineNotice(true);
  const unsaved = offline.offlineNotice(false);
  assert.match(saved, /Mode offline/);
  assert.match(saved, /Sinkronisasi akun dan AI daring menunggu jaringan/);
  assert.match(unsaved, /belum tersimpan/);
  for (const text of [saved, unsaved]) {
    assert.doesNotMatch(text, /tersinkron|sudah tersimpan di server|berhasil dikirim/i);
  }
});

test('registration is skipped without a secure context or a worker API, and failure is silent', async () => {
  const insecure = loadOffline({ isSecureContext: false, navigator: { onLine: true, serviceWorker: { register: () => { throw new Error('must not run'); } } } });
  assert.equal(insecure.supported(), false);
  assert.deepEqual({ ...(await insecure.start()) }, { registered: false, saved: false });

  const failing = loadOffline({ navigator: { onLine: true, serviceWorker: { register: async () => { throw new Error('blocked'); } } } });
  assert.deepEqual({ ...(await failing.start()) }, { registered: false, saved: false });

  const scope = 'https://cerdasku.test/demo/';
  const registered = [];
  const cache = { match: async url => (url === new URL('index.html', scope).toString() ? { ok: true } : undefined) };
  const working = loadOffline({
    caches: { open: async name => { assert.equal(name, 'cerdasku-demo-v1-shell'); return cache; } },
    navigator: {
      onLine: true,
      serviceWorker: { register: async (url, options) => { registered.push({ url, options }); return { scope, active: {}, update: async () => {} }; } },
    },
  });
  assert.deepEqual({ ...(await working.start()) }, { registered: true, saved: true });
  assert.deepEqual({ ...registered[0], options: { ...registered[0].options } },
    { url: 'sw.js', options: { scope: './', updateViaCache: 'none' } });
});

// A tiny stand-in for the worker globals so the handlers can be exercised
// without a browser. It mirrors only what sw.js actually uses.
function fakeWorker({ online = true } = {}) {
  const stores = new Map();
  const listeners = {};
  const requests = { fetched: [], responded: [] };
  const cacheApi = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      const normalize = input => (typeof input === 'string' ? input : input.url);
      return {
        async put(request, response) { store.set(normalize(request), response); },
        async match(request) { return store.get(normalize(request)); },
      };
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
  };
  class FakeResponse {
    constructor(body, init = {}) { this.body = body; this.status = init.status || 200; this.ok = this.status < 400; this.type = 'basic'; }
    clone() { return new FakeResponse(this.body, { status: this.status }); }
  }
  class FakeRequest {
    constructor(input, init = {}) {
      const url = input instanceof FakeRequest ? input.url : String(input);
      this.url = url; this.method = init.method || 'GET'; this.mode = init.mode || 'cors';
    }
  }
  const sandbox = {
    URL, Request: FakeRequest, Response: FakeResponse, caches: cacheApi, Promise, setTimeout, console,
    registration: { scope: 'https://cerdasku.test/demo/' },
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener(type, handler) { listeners[type] = handler; },
    async fetch(request) {
      requests.fetched.push(request.url);
      if (!online) throw new Error('offline');
      return new FakeResponse(`network:${request.url}`);
    },
  };
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(swSource, sandbox);
  const run = async (type, event) => {
    let promise;
    const waitUntil = value => { promise = value; };
    listeners[type]({ ...event, waitUntil });
    if (promise) await promise;
  };
  return { sandbox, stores, requests, listeners, run, FakeRequest, FakeResponse };
}

test('the worker precaches the shell, deletes old caches and survives a missing asset', async () => {
  const worker = fakeWorker();
  worker.sandbox.fetch = async request => {
    worker.requests.fetched.push(request.url);
    if (request.url.endsWith('missing-asset.js')) throw new Error('404');
    return new worker.FakeResponse('ok');
  };
  await worker.run('install', {});
  const shell = worker.stores.get('cerdasku-demo-v1-shell');
  assert.ok(shell.has('https://cerdasku.test/demo/index.html'));
  assert.ok(shell.has('https://cerdasku.test/demo/base.css'));
  // A previous version is removed on activate, the current one is kept.
  worker.stores.set('cerdasku-demo-v0-shell', new Map());
  worker.stores.set('unrelated-cache', new Map());
  await worker.run('activate', {});
  assert.equal(worker.stores.has('cerdasku-demo-v0-shell'), false);
  assert.equal(worker.stores.has('cerdasku-demo-v1-shell'), true);
  assert.equal(worker.stores.has('unrelated-cache'), true);
});

test('navigation falls back to the cached shell offline and API calls are never intercepted', async () => {
  const worker = fakeWorker();
  await worker.run('install', {});
  const offline = fakeWorker({ online: false });
  // Share the cache produced by the online install.
  offline.stores.set('cerdasku-demo-v1-shell', worker.stores.get('cerdasku-demo-v1-shell'));

  const never = [
    'https://cerdasku.test/api/tutor',
    'https://fjofliedfngkipqotbhn.supabase.co/rest/v1/catalog_practice_events',
    'https://cerdasku.test/demo/auth-callback.html',
    'https://cerdasku.test/studio/index.html',
  ];
  for (const url of never) {
    for (const mode of ['cors', 'navigate']) {
      let intercepted = false;
      offline.listeners.fetch({ request: new offline.FakeRequest(url, { mode }), respondWith: () => { intercepted = true; } });
      assert.equal(intercepted, false, `${mode} ${url} must bypass the cache`);
    }
  }
  let posted = false;
  offline.listeners.fetch({ request: new offline.FakeRequest('https://cerdasku.test/demo/app.js', { method: 'POST' }), respondWith: () => { posted = true; } });
  assert.equal(posted, false, 'non-GET requests are untouched');

  let respondWith;
  const indexUrl = 'https://cerdasku.test/demo/index.html';
  offline.listeners.fetch({
    request: new offline.FakeRequest(indexUrl, { mode: 'navigate' }),
    respondWith: promise => { respondWith = promise; },
  });
  assert.ok(respondWith, 'offline navigation is handled by the worker');
  const response = await respondWith;
  assert.equal(response.status, 200);
  assert.ok(response.body.startsWith('network:') || response.body === 'ok', 'served from the cached shell');
  assert.equal(offline.requests.fetched.some(url => url.includes('/api/')), false);

  // Static assets also come from cache without touching the network.
  let assetPromise;
  offline.listeners.fetch({
    request: new offline.FakeRequest('https://cerdasku.test/demo/app.js'),
    respondWith: promise => { assetPromise = promise; },
  });
  const asset = await assetPromise;
  assert.equal(asset.status, 200);
});
