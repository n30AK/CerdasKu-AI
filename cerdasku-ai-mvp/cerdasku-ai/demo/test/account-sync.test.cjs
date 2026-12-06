'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const P = require('../progress.js');
const { createClient, SESSION_KEY, PREFIX } = require('../account-sync.js');

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const config = { url:'https://example.supabase.co', publishableKey:'sb_publishable_test' };
class Storage {
  constructor() { this.map = new Map(); }
  get length() { return this.map.size; }
  key(index) { return [...this.map.keys()][index] ?? null; }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
}
const response = (status, data) => ({ ok:status >= 200 && status < 300, status, text:async () => data == null ? '' : JSON.stringify(data) });
function server() {
  const db = new Map(), requests = [];
  let online = true, beforePost = null;
  const session = id => ({ access_token:`access-${id}`, refresh_token:`refresh-${id}`, expires_in:3600, user:{id,email:id === A ? 'a@example.test' : 'b@example.test'} });
  async function fetch(url, options = {}) {
    if (!online) throw new Error('network offline');
    const u = new URL(url); const body = options.body ? JSON.parse(options.body) : null;
    requests.push({ path:u.pathname, search:u.search, method:options.method, body, headers:options.headers });
    if (u.pathname.endsWith('/signup')) return response(200, { user:{ id:A } }); // email confirmation
    if (u.pathname.endsWith('/recover') || u.pathname.endsWith('/resend')) return response(200, {});
    if (u.pathname.endsWith('/token')) {
      const id = u.searchParams.get('grant_type') === 'refresh_token' ? body.refresh_token.replace('refresh-','') : body.email.startsWith('a@') ? A : B;
      return response(200, session(id));
    }
    if (u.pathname.endsWith('/logout')) return response(204, null);
    const id = options.headers.Authorization.replace('Bearer access-','');
    if (![A,B].includes(id)) return response(401, { msg:'secret server details' });
    if (options.method === 'POST') {
      if (beforePost) await beforePost();
      for (const row of body) {
        if (row.user_id !== id) return response(403, {});
        const k = `${id}:${row.event_id}`;
        if (!db.has(k)) db.set(k, structuredClone(row));
      }
      return response(201, null);
    }
    const requested = (u.searchParams.get('user_id') || '').replace('eq.','');
    const after = (u.searchParams.get('event_id') || '').replace('gt.','');
    const rows = [...db.values()].filter(row => row.user_id === id && row.user_id === requested && row.event_id > after)
      .sort((a,b) => a.event_id.localeCompare(b.event_id)).slice(0, Number(u.searchParams.get('limit')));
    return response(200, rows);
  }
  return { db, requests, fetch, offline() { online=false; }, online() { online=true; }, gatePost(fn) { beforePost=fn; } };
}
function client(s, storage = new Storage(), sessionStorage = new Storage(), changes = []) {
  const c = createClient({ progress:P, questionIds:['q-one','q-two'], storage, sessionStorage, config, fetch:s.fetch, crypto,
    now:() => Date.parse('2026-12-05T10:00:00Z'), onChange:view => changes.push(view) });
  return { c, storage, sessionStorage, changes };
}
const stat = c => P.summary(c.view().progress, '2026-12-05');

test('guest is never silently imported, explicit one-time import is idempotent and keeps legacy uncertainty', async () => {
  const s = server(), { c, storage } = client(s);
  const guest = P.recordAttempt(P.empty(), 'q-one', true, '2026-12-05').progress;
  guest.questions['q-two'] = { attempts:0, correct:0, firstCorrect:true, lastAttempt:null, nextReview:null };
  guest.importedLegacy = true;
  P.save(storage, guest);
  await c.signIn('a@example.test','pass');
  assert.equal(stat(c).attempts, 0); assert.equal(s.db.size, 0); assert.equal(c.view().canImport, true);
  assert.equal(c.importGuest(guest), true);
  await c.sync(); await c.sync();
  assert.equal(s.db.size, 1); assert.equal(stat(c).attempts, 1); assert.equal(stat(c).xp, 20);
  assert.equal(c.view().progress.questions['q-two'].lastAttempt, null);
  assert.throws(() => c.importGuest(guest), /sekali/);
  assert.deepEqual(P.load(storage,['q-one','q-two']), guest, 'guest snapshot is never deleted');
  const row = [...s.db.values()][0];
  assert.equal(row.event_id, A); assert.equal(row.kind, 'import'); assert.equal(row.payload.version, 2);
});

test('offline queue survives logout and relogin, remains account-scoped, and retries do not duplicate events', async () => {
  const s = server(), { c, storage, sessionStorage } = client(s);
  await c.signIn('a@example.test','pass');
  s.offline(); c.record('q-one', false, '2026-12-05'); c.record('q-one', true, '2026-12-05');
  await c.sync(); assert.equal(c.view().pending, 2); assert.match(c.view().status, /Koneksi/);
  assert.deepEqual(await c.signOut(), {serverRevoked:false, sessionRemoved:true, cacheRemoved:true});
  assert.equal(c.view().signedIn, false); assert.equal(sessionStorage.getItem(SESSION_KEY), null);
  s.online(); await c.signIn('b@example.test','pass');
  assert.equal(stat(c).attempts, 0, 'another account must never see A cache');
  c.record('q-two', true, '2026-12-05'); await c.sync(); await c.signOut();
  await c.signIn('a@example.test','pass'); await c.sync(); await c.sync();
  assert.deepEqual({attempts:stat(c).attempts, correct:stat(c).correct, xp:stat(c).xp}, {attempts:2,correct:1,xp:10});
  assert.equal(c.view().pending, 0); assert.equal(s.db.size, 3);
  assert.ok([...storage.map.keys()].filter(k => k.startsWith(PREFIX)).every(k => !k.includes('pass')));
  const logout = s.requests.find(r => r.path.endsWith('/logout'));
  assert.equal(logout.search, '?scope=local', 'logout must not revoke other devices');
  for (const row of s.db.values()) assert.deepEqual(Object.keys(row).sort(), ['correct','day','event_id','kind','occurred_at','payload','question_id','user_id'].sort());
});

test('two offline devices merge by immutable event ID, not by overwriting totals', async () => {
  const s=server(), one=client(s).c, two=client(s).c;
  await one.signIn('a@example.test','pass'); await two.signIn('a@example.test','pass');
  s.offline(); one.record('q-one', true, '2026-12-05'); two.record('q-one', false, '2026-12-05');
  s.online(); await Promise.all([one.sync(),two.sync()]); await one.sync(); await two.sync();
  for (const c of [one,two]) assert.deepEqual({attempts:stat(c).attempts, correct:stat(c).correct, xp:stat(c).xp}, {attempts:2,correct:1,xp:10});
  assert.equal(s.db.size,2);
});

test('an answer recorded while upload is in flight triggers another sync, rather than getting lost', async () => {
  const s=server(), {c}=client(s); await c.signIn('a@example.test','pass');
  let release, entered;
  const blocked = new Promise(resolve => { release=resolve; });
  const reached = new Promise(resolve => { entered=resolve; });
  s.gatePost(async () => { s.gatePost(null); entered(); await blocked; });
  c.record('q-one',true,'2026-12-05'); const first = c.sync(); await reached;
  c.record('q-two',false,'2026-12-05'); c.sync(); release(); await first;
  await new Promise(resolve => setTimeout(resolve, 10));
  if (c.view().syncing) await c.sync();
  assert.equal(s.db.size,2); assert.equal(c.view().pending,0);
});

test('refreshes session without retaining password; pagination and server errors are handled', async () => {
  const s=server(), store=new Storage(), ss=new Storage(), {c}=client(s,store,ss);
  const old={access_token:'old',refresh_token:`refresh-${A}`,expires_at:1,project_url:config.url,user:{id:A,email:'a@example.test'}};
  ss.setItem(SESSION_KEY, JSON.stringify(old));
  const restored=client(s,store,ss).c;
  for (let i=0;i<510;i++) {
    const id = `00000000-0000-4000-8000-${String(i).padStart(12,'0')}`;
    s.db.set(`${A}:${id}`, {user_id:A,event_id:id,kind:'attempt',question_id:'q-one',correct:i%2===0,day:'2026-12-05',occurred_at:'2026-12-05T10:00:00.000Z',payload:null});
  }
  await restored.sync();
  assert.equal(stat(restored).attempts,510); assert.equal(s.requests.filter(r => r.path.endsWith('catalog_practice_events') && r.method==='GET').length,6);
  assert.ok(s.requests.some(r => r.path.endsWith('/token') && r.body.refresh_token));
  assert.doesNotMatch([...store.map.values()].join(' '), /refresh-|access-|password/);
  const signUp = await c.signUp('a@example.test','strong-password');
  assert.equal(signUp.signedIn,false); assert.equal(c.view().signedIn,false);
});

test('parallel login or signup requests cannot silently switch accounts', async () => {
  const s = server();
  const originalFetch = s.fetch;
  let release, entered;
  const blocked = new Promise(resolve => { release = resolve; });
  const reached = new Promise(resolve => { entered = resolve; });
  s.fetch = async (url, options) => {
    if (new URL(url).pathname.endsWith('/token')) { entered(); await blocked; }
    return originalFetch(url, options);
  };
  const { c } = client(s);
  const first = c.signIn('a@example.test', 'pass');
  await reached;
  await assert.rejects(c.signIn('b@example.test', 'pass'), /sebelumnya masih berlangsung/);
  await assert.rejects(c.signUp('b@example.test', 'pass'), /sebelumnya masih berlangsung/);
  release();
  await first;
  assert.equal(c.view().userId, A);
  assert.equal(s.requests.filter(request => request.path.endsWith('/token')).length, 1);
});

test('a failed local write stays in memory, warns, and can still be uploaded', async () => {
  const s=server(), storage=new Storage(), {c}=client(s,storage);
  await c.signIn('a@example.test','pass');
  storage.setItem=() => { throw new Error('quota'); };
  const result=c.record('q-one',true,'2026-12-05');
  assert.equal(result.saved,false); assert.equal(c.view().durable,false); assert.equal(stat(c).attempts,1);
  await c.sync(); assert.equal(s.db.size,1); assert.equal(c.view().pending,0);
});

test('tutor and progress share a single refresh and never return an old account token after logout', async () => {
  const s = server(), ss = new Storage();
  ss.setItem(SESSION_KEY, JSON.stringify({ access_token:'old', refresh_token:`refresh-${A}`, expires_at:1, project_url:config.url, user:{id:A,email:'a@example.test'} }));
  const original = s.fetch;
  let release, entered;
  const blocked = new Promise(resolve => { release = resolve; });
  const reached = new Promise(resolve => { entered = resolve; });
  s.fetch = async (url, options) => {
    if (url.includes('grant_type=refresh_token')) { entered(); await blocked; }
    return original(url, options);
  };
  const {c} = client(s, new Storage(), ss);
  const first = c.tutorToken(), second = c.tutorToken();
  await reached; release();
  assert.deepEqual(await Promise.all([first, second]), [`access-${A}`, `access-${A}`]);
  assert.equal(s.requests.filter(r => r.search === '?grant_type=refresh_token').length, 1);
  await c.signOut();
  await assert.rejects(c.tutorToken(), /Masuk/);

  // A refresh that completes after sign-out must not hand the old token to tutor.
  ss.setItem(SESSION_KEY, JSON.stringify({ access_token:'old', refresh_token:`refresh-${A}`, expires_at:1, project_url:config.url, user:{id:A,email:'a@example.test'} }));
  let finish, started;
  const paused = new Promise(resolve => { finish = resolve; });
  const begun = new Promise(resolve => { started = resolve; });
  s.fetch = async (url, options) => { if (url.includes('grant_type=refresh_token')) { started(); await paused; } return original(url, options); };
  const restored = client(s, new Storage(), ss).c;
  const stale = restored.tutorToken();
  await begun; await restored.signOut(); finish();
  await assert.rejects(stale, /berubah/);
});

test('credentials use only the configured hosted Supabase origin and refuse redirects', async () => {
  const s = server(), calls = [];
  const fetcher = async (url, options) => { calls.push({url, options}); return s.fetch(url, options); };
  const make = cfg => createClient({ progress:P, questionIds:['q-one'], storage:new Storage(), sessionStorage:new Storage(),
    config:cfg, fetch:fetcher, crypto });
  for (const url of ['http://example.supabase.co', 'https://other.example', 'https://example.supabase.co.evil.test',
    'https://user@example.supabase.co', 'https://example.supabase.co:444', 'https://example.supabase.co/path',
    'https://example.supabase.co?redirect=https://evil.test', 'not a URL']) {
    const c = make({...config, url});
    assert.equal(c.view().configured, false, url);
    await assert.rejects(c.signIn('a@example.test', 'password'), /Konfigurasi/);
  }
  const secret = make({...config, publishableKey:'sb_secret_not_public'});
  assert.equal(secret.view().configured, false);
  await assert.rejects(secret.signUp('a@example.test','password'), /Konfigurasi/);
  assert.equal(calls.length, 0, 'invalid configuration never transmits a password');
  const good = make({...config, url:config.url + '/'});
  await good.signIn('a@example.test','password');
  assert.ok(calls.length >= 2);
  for (const call of calls) {
    assert.ok(call.url.startsWith(config.url + '/'));
    assert.equal(call.options.redirect, 'error');
    assert.equal(call.options.credentials, 'omit');
    assert.equal(call.options.cache, 'no-store');
  }
});

test('a saved session is bound to its project and old or cross-project sessions are discarded', async () => {
  const s = server(), shared = new Storage(), tab = new Storage();
  const first = client(s, shared, tab).c;
  await first.signIn('a@example.test', 'password');
  assert.equal(JSON.parse(tab.getItem(SESSION_KEY)).project_url, config.url);
  assert.equal(client(s, shared, tab).c.view().userId, A, 'same project can restore');
  const before = s.requests.length;
  const other = createClient({ progress:P, questionIds:['q-one'], storage:shared, sessionStorage:tab,
    config:{...config, url:'https://other.supabase.co'}, fetch:s.fetch, crypto });
  assert.equal(other.view().signedIn, false);
  assert.equal(tab.getItem(SESSION_KEY), null);
  await assert.rejects(other.tutorToken(), /Masuk/);
  assert.equal(s.requests.length, before, 'no old token is sent to the new project');
  tab.setItem(SESSION_KEY, JSON.stringify({access_token:'old', refresh_token:'old', expires_at:9999999999, user:{id:A}}));
  assert.equal(client(s, shared, tab).c.view().signedIn, false, 'unbound legacy session requires a new login');
  assert.equal(tab.getItem(SESSION_KEY), null);
});

test('logout and local deletion leave guest and other accounts alone, even when upload finishes later', async () => {
  const s = server(), storage = new Storage(), tab = new Storage();
  const {c} = client(s, storage, tab);
  await c.signIn('b@example.test', 'password');
  c.record('q-two',true,'2026-12-05'); await c.sync(); await c.signOut();
  const otherKeys = [...storage.map.keys()].filter(k => k.startsWith(`${PREFIX}${B}:`));
  storage.setItem('guest-data','keep');
  await c.signIn('a@example.test', 'password');
  let release, entered;
  const blocked = new Promise(resolve => { release=resolve; });
  const reached = new Promise(resolve => { entered=resolve; });
  s.gatePost(async () => { s.gatePost(null); entered(); await blocked; });
  c.record('q-one',true,'2026-12-05');
  const pending = c.sync(); await reached;
  const result = await c.signOut({clearCache:true});
  assert.deepEqual(result, {serverRevoked:true, sessionRemoved:true, cacheRemoved:true});
  release(); await pending;
  assert.equal([...storage.map.keys()].filter(k => k.startsWith(`${PREFIX}${A}:`)).length, 0, 'old sync cannot recreate cleared cache');
  assert.deepEqual([...storage.map.keys()].filter(k => k.startsWith(`${PREFIX}${B}:`)), otherKeys);
  assert.equal(storage.getItem('guest-data'), 'keep');
  assert.equal(tab.getItem(SESSION_KEY), null);
  assert.equal(c.view().signedIn,false);
});

test('logout reports failed session or event removal rather than claiming privacy was completed', async () => {
  const s = server(), storage = new Storage(), tab = new Storage(), {c} = client(s, storage, tab);
  await c.signIn('a@example.test','password');
  c.record('q-one',false,'2026-12-05');
  storage.removeItem = () => { throw new Error('blocked'); };
  tab.removeItem = () => { throw new Error('blocked'); };
  const result = await c.signOut({clearCache:true});
  assert.deepEqual(result, {serverRevoked:true, sessionRemoved:false, cacheRemoved:false});
  assert.ok(tab.getItem(SESSION_KEY), 'old stored session remains if removal fails');
  assert.match(c.view().status, /tidak dapat dihapus/);
  assert.equal(c.view().signedIn,false, 'current in-memory identity was cleared');
});

// Independent jsonb text representation for sanitized snapshots: PG adds a
// space after every structural comma/colon; ordering has no effect on length.
function postgresJsonText(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(postgresJsonText).join(', ')}]`;
  return `{${Object.entries(value).map(([key,item]) => `${JSON.stringify(key)}: ${postgresJsonText(item)}`).join(', ')}}`;
}
function fullCatalogueGuest() {
  const ids = require('../../content/exam-bank.json').questions.map(q => q.id);
  let snapshot = P.empty();
  for (const id of ids) snapshot = P.recordAttempt(snapshot,id,true,'2026-12-05').progress;
  return {ids, snapshot};
}
function fullCatalogueClient(s, ids) {
  return createClient({progress:P,questionIds:ids,storage:new Storage(),sessionStorage:new Storage(),config,fetch:s.fetch,crypto,
    now:() => Date.parse('2026-12-05T10:00:00Z')});
}

test('one guest attempt for every expanded catalogue question fits and imports intact', async () => {
  const s = server(), {ids,snapshot} = fullCatalogueGuest(), c = fullCatalogueClient(s,ids);
  assert.equal(ids.length, 627);
  assert.ok(Buffer.byteLength(postgresJsonText(snapshot)) <= 131072);
  await c.signIn('a@example.test','pass');
  assert.equal(c.importGuest(snapshot), true);
  await c.sync();
  const rows = [...s.db.values()];
  assert.equal(rows.length, 1);
  assert.equal(Object.keys(rows[0].payload.questions).length, ids.length);
  assert.equal(stat(c).attempts, ids.length);
  assert.equal(c.view().pending, 0);
});

test('oversized guest snapshot is rejected before any partial or misleading import', async () => {
  const s = server(), {ids,snapshot} = fullCatalogueGuest(), c = fullCatalogueClient(s,ids);
  // This remains under the client character limit, but exceeds the server's
  // jsonb byte limit after PostgreSQL adds its structural whitespace.
  for (let i=0; i<2600; i++) snapshot.activity[new Date(Date.UTC(2010,0,i+1)).toISOString().slice(0,10)] = 1;
  assert.ok(JSON.stringify(snapshot).length < 130000);
  assert.ok(Buffer.byteLength(postgresJsonText(snapshot)) > 131072);
  await c.signIn('a@example.test','pass');
  assert.throws(() => c.importGuest(snapshot), /terlalu besar.*tidak ada data yang diimpor/i);
  assert.equal(c.view().pending, 0);
  assert.equal(c.view().canImport, true);
  assert.equal(s.db.size, 0);
  assert.equal(Object.keys(snapshot.questions).length, ids.length);
  assert.equal(Object.keys(snapshot.activity).length, 2601); // includes the original attempt day
});

test('synthetic PostgreSQL byte boundary imports exactly 131072 bytes, not one byte more', async () => {
  // Golden sizes are cross-checked by supabase/tests/catalog_import_jsonb_size_checks.sql.
  const snapshot = P.empty(), ids = [];
  for (let i=1; i<=627; i++) {
    const id = `question-example-${String(i).padStart(8,'0')}`; ids.push(id);
    snapshot.questions[id] = {attempts:1, correct:1, firstCorrect:true, lastAttempt:'2026-12-05', nextReview:'2026-12-06'};
  }
  for (let i=0; i<2579; i++) snapshot.activity[new Date(Date.UTC(2010,0,1+i)).toISOString().slice(0,10)] = 1;
  snapshot.activity['2010-01-01'] = 100000000; // Artificial count for an exact byte boundary.
  assert.equal(Buffer.byteLength(JSON.stringify(snapshot)), 119012);
  assert.equal(Buffer.byteLength(postgresJsonText(snapshot)), 131072);
  const s = server(), accepted = fullCatalogueClient(s,ids);
  await accepted.signIn('a@example.test','pass');
  assert.equal(accepted.importGuest(snapshot), true);
  assert.equal(accepted.view().pending, 1);
  await accepted.sync();
  assert.equal(s.db.size, 1);
  assert.equal(accepted.view().progress.activity['2010-01-01'], 100000000);

  const t = server(), rejected = fullCatalogueClient(t,ids);
  await rejected.signIn('a@example.test','pass');
  snapshot.activity['2010-01-01'] = 1000000000;
  assert.equal(Buffer.byteLength(JSON.stringify(snapshot)), 119013);
  assert.equal(Buffer.byteLength(postgresJsonText(snapshot)), 131073);
  assert.throws(() => rejected.importGuest(snapshot), /terlalu besar/i);
  assert.equal(rejected.view().pending, 0);
  assert.equal(rejected.view().canImport, true);
  assert.equal(t.db.size, 0);
});

test('recovery and resend send only email to the project and do not create a session', async () => {
  const s = server(), { c, storage, sessionStorage } = client(s);
  await c.recoverPassword('  learner@example.test  ');
  await c.resendConfirmation('  learner@example.test  ');
  const calls = s.requests.filter(r => /\/(recover|resend)$/.test(r.path));
  assert.deepEqual(calls.map(r => [r.path, r.method, r.body]), [
    ['/auth/v1/recover', 'POST', {email:'learner@example.test'}],
    ['/auth/v1/resend', 'POST', {type:'signup',email:'learner@example.test'}],
  ]);
  assert.equal(c.view().signedIn, false);
  assert.equal(storage.length, 0); assert.equal(sessionStorage.length, 0);
  await c.signIn('a@example.test','password');
  await assert.rejects(c.recoverPassword('learner@example.test'), /Keluar/);
  await assert.rejects(c.resendConfirmation('learner@example.test'), /Keluar/);
});

test('Auth errors are translated by safe codes, never by reflecting server diagnostics', async () => {
  for (const [status, code, pattern] of [
    [400, 'email_not_confirmed', /belum diverifikasi/],
    [400, 'invalid_credentials', /tidak cocok/],
    [403, 'email_address_not_authorized', /pengelola/i],
    [429, 'over_email_send_rate_limit', /Batas pengiriman/],
    [500, 'unexpected_failure', /Permintaan akun gagal/],
  ]) {
    const fetch = async () => response(status, { code, message:'PRIVATE SERVER DETAIL' });
    const c = createClient({progress:P,questionIds:[],storage:new Storage(),sessionStorage:new Storage(),config,fetch,crypto});
    await assert.rejects(c.signIn('person@example.test','pw'), error => {
      assert.match(error.message, pattern); assert.doesNotMatch(error.message,/PRIVATE/); return true;
    });
  }
  const c = createClient({progress:P,questionIds:[],storage:new Storage(),sessionStorage:new Storage(),config,
    fetch:async()=>response(400,{code:400,error_code:'email_not_confirmed',msg:'PRIVATE'}),crypto});
  await assert.rejects(c.signIn('person@example.test','pw'),/belum diverifikasi/);
});

test('a pending recovery blocks concurrent account operations', async () => {
  const s = server(), originalFetch = s.fetch;
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  s.fetch = async (url, options) => {
    if (url.endsWith('/recover')) { entered(); await gate; }
    return originalFetch(url,options);
  };
  const { c } = client(s);
  const first = c.recoverPassword('a@example.test');
  await started;
  await assert.rejects(c.signIn('b@example.test','password'), /sebelumnya masih berlangsung/);
  await assert.rejects(c.resendConfirmation('a@example.test'), /sebelumnya masih berlangsung/);
  release(); await first;
  assert.equal(c.view().signedIn, false);
});
