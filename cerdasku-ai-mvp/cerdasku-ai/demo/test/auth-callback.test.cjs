'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, ResourceLoader, VirtualConsole} = require('jsdom');
const root = path.join(__dirname,'..');
const html = fs.readFileSync(path.join(root,'auth-callback.html'),'utf8');
const files = Object.fromEntries(['supabase-config.js','auth-callback.js','auth-callback.css'].map(name=>[name,fs.readFileSync(path.join(root,name))]));
const reply = (status, data = {}) => ({ok:status>=200 && status<300,status,json:async()=>data});
const jwt = 'header.payload.signature';

async function waitFor(predicate) {
  for (let i=0;i<100;i++) { if (predicate()) return; await new Promise(r=>setTimeout(r,5)); }
  assert.fail('timed out waiting for callback state');
}
async function open(t, fragment, fetcher, configSource = null) {
  const errors = [], console = new VirtualConsole();
  console.on('jsdomError', error => errors.push(error.message));
  const resources = new class extends ResourceLoader {
    fetch(url) {
      const name = new URL(url).pathname.split('/').pop();
      if (name === 'supabase-config.js' && configSource) return Promise.resolve(Buffer.from(configSource));
      if (files[name]) return Promise.resolve(files[name]);
      throw new Error(`unexpected request: ${url}`);
    }
  }();
  const dom = new JSDOM(html,{
    url:`https://cerdasku.test/demo/auth-callback.html?unused=1#${fragment}`,
    resources, runScripts:'dangerously',virtualConsole:console,
    beforeParse(window) { window.fetch = fetcher; },
  });
  t.after(()=>{ dom.window.close(); assert.deepEqual(errors,[]); });
  await new Promise(resolve=>dom.window.addEventListener('load',resolve,{once:true}));
  return dom;
}

test('recovery clears the URL, validates the token, checks passwords, and revokes the temporary session', async t => {
  const calls=[];
  const fetcher=async(url,opts)=>{
    calls.push({url,opts});
    if (opts.method==='GET') return reply(200,{id:'user-id'});
    if (opts.method==='PUT') return reply(200,{id:'user-id'});
    return reply(204);
  };
  const dom=await open(t,`access_token=${jwt}&refresh_token=refresh-secret&type=recovery`,fetcher), {document:doc,location}=dom.window;
  await waitFor(()=>!doc.querySelector('#recoveryForm').hidden);
  assert.equal(location.hash,''); assert.equal(location.search,'');
  assert.equal(calls[0].opts.headers.Authorization,`Bearer ${jwt}`);
  assert.ok(calls[0].url.endsWith('/auth/v1/user'));
  const form=doc.querySelector('#recoveryForm'), password=doc.querySelector('#newPassword'), confirmation=doc.querySelector('#confirmPassword');
  const toggle=doc.querySelector('.visibility'); toggle.click();
  assert.equal(password.type,'text'); assert.equal(toggle.getAttribute('aria-pressed'),'true');
  password.value='new-password'; confirmation.value='different-password';
  form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
  assert.match(doc.querySelector('#status').textContent,/belum sama/); assert.equal(calls.length,1);
  confirmation.value='new-password';
  form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
  await waitFor(()=>doc.querySelector('#title').textContent.includes('berhasil diperbarui'));
  assert.deepEqual(JSON.parse(calls[1].opts.body),{password:'new-password'});
  assert.ok(calls[2].url.endsWith('/auth/v1/logout?scope=local'));
  assert.equal(form.hidden,true); assert.equal(password.value,''); assert.equal(confirmation.value,'');
  assert.equal(dom.window.localStorage.length,0); assert.equal(dom.window.sessionStorage.length,0);
  for (const {url,opts} of calls) {
    assert.ok(url.startsWith('https://fjofliedfngkipqotbhn.supabase.co/'));
    assert.equal(opts.redirect,'error'); assert.equal(opts.credentials,'omit'); assert.equal(opts.cache,'no-store');
    assert.doesNotMatch(url,/refresh-secret|new-password|header\.payload/);
  }
});

test('signup confirms only after user validation and reports a failed logout honestly', async t => {
  const calls=[];
  const dom=await open(t,`access_token=${jwt}&type=signup`,async (url,options)=>{
    calls.push({url,options});
    return options.method==='GET' ? reply(200,{id:'user-id',email_confirmed_at:'2026-12-05T00:00:00Z'}) : reply(500);
  });
  await waitFor(()=>dom.window.document.querySelector('#title').textContent.includes('berhasil diverifikasi'));
  assert.match(dom.window.document.querySelector('#status').textContent,/belum tercabut/);
  assert.equal(dom.window.document.querySelector('#recoveryForm').hidden,true);
  assert.equal(calls.length,2);
});

test('expired, malformed, duplicate or unsupported fragments never send tokens', async t => {
  for (const fragment of [
    'error=access_denied&error_description=private-info',
    `access_token=${jwt}&access_token=evil.token.value&type=recovery`,
    `access_token=${jwt}&type=magiclink`,
    'access_token=not-a-jwt&type=recovery',
  ]) {
    let count=0;
    const dom=await open(t,fragment,async()=>{count++;return reply(200);});
    assert.equal(dom.window.location.hash,'');
    assert.equal(dom.window.location.search,'');
    assert.equal(count,0);
    assert.match(dom.window.document.querySelector('#title').textContent,/tidak berlaku/);
    assert.doesNotMatch(dom.window.document.body.textContent,/private-info/);
  }
});

test('callback fails closed for an unsafe project origin or an expired access token', async t => {
  const bad = `window.CerdasKuSupabaseConfig={url:'https://evil.test',publishableKey:'sb_publishable_test'};`;
  let count=0;
  const one=await open(t,`access_token=${jwt}&type=recovery`,async()=>{count++;return reply(200);},bad);
  assert.equal(count,0); assert.match(one.window.document.querySelector('#title').textContent,/belum dikonfigurasi/);
  const two=await open(t,`access_token=${jwt}&type=recovery`,async()=>reply(401));
  await waitFor(()=>two.window.document.querySelector('#title').textContent.includes('tidak berlaku'));
  assert.equal(two.window.document.querySelector('#recoveryForm').hidden,true);
});

test('temporary verification failures can be retried without retaining a fragment', async t => {
  let count=0;
  const dom=await open(t,`access_token=${jwt}&type=recovery`,async()=>++count===1 ? reply(503) : reply(200,{id:'user-id'}));
  await waitFor(()=>!dom.window.document.querySelector('#retry').hidden);
  assert.equal(dom.window.location.hash,'');
  dom.window.document.querySelector('#retry').click();
  await waitFor(()=>!dom.window.document.querySelector('#recoveryForm').hidden);
  assert.equal(count,2);
});
