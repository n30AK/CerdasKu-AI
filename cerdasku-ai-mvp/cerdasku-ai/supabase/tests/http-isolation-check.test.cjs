'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {configuration, runHttpChecks, CheckFailure} = require('./http-isolation-check.cjs');
const origin = 'https://staging-example.supabase.co';
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');

function fixture() {
  const ids = {studentA:randomUUID(), studentB:randomUUID(), teacher:randomUUID(), admin:randomUUID()};
  const roles = {studentA:'siswa', studentB:'siswa', teacher:'guru', admin:'admin'};
  const token = id => `${encode({alg:'HS256',typ:'JWT'})}.${encode({iss:`${origin}/auth/v1`,sub:id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})}.synthetic`;
  const env = {
    CERDASKU_HTTP_TEST_CONFIRM:'ONLY_SYNTHETIC_STAGING',
    CERDASKU_HTTP_TEST_URL:origin,
    CERDASKU_HTTP_TEST_PUBLISHABLE_KEY:'sb_publishable_synthetic',
    CERDASKU_HTTP_TOKEN_STUDENT_A:token(ids.studentA),
    CERDASKU_HTTP_TOKEN_STUDENT_B:token(ids.studentB),
    CERDASKU_HTTP_TOKEN_TEACHER:token(ids.teacher),
    CERDASKU_HTTP_TOKEN_ADMIN:token(ids.admin),
  };
  return {ids, roles, env};
}

function mockFetch(config, ids, roles, {leakProfile=false, leakEvents=false, missingFixture=false, deniedStatus=403, throwSecret=false, oversized=false}={}) {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({url:String(url), method:options.method});
    assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'error');
    assert.equal(url.origin, config.origin);
    assert.equal(options.headers.apikey, config.key);
    assert.ok(!String(url).includes(config.tokens.studentA));
    if (throwSecret) throw new Error(`untrusted upstream error ${config.tokens.studentA}`);
    const viewer = Object.keys(config.tokens).find(name => options.headers.authorization === `Bearer ${config.tokens[name]}`);
    const json = (body, status=200) => new Response(JSON.stringify(body), {status,headers:{'content-type':'application/json'}});
    if (url.pathname === '/auth/v1/user') {
      assert.ok(viewer);
      return json(oversized ? {id:ids[viewer],junk:'x'.repeat(17000)} : {id:ids[viewer]});
    }
    if (!viewer) return new Response(null,{status:401});
    const table = url.pathname.split('/').at(-1);
    if (['agent_logs','leaderboard_snapshots'].includes(table)) return new Response(null,{status:deniedStatus});
    if (table === 'profiles') {
      const targetId = url.searchParams.get('id').slice(3);
      const target = Object.keys(ids).find(name => ids[name] === targetId);
      return json(viewer === target || (leakProfile && viewer === 'teacher' && target === 'studentA')
        ? [{id:targetId,role:roles[target]}] : []);
    }
    const column = table === 'catalog_practice_events' ? 'user_id' : 'student_id';
    const targetId = url.searchParams.get(column).slice(3);
    const target = Object.keys(ids).find(name => ids[name] === targetId);
    const visible = viewer === target || (leakEvents && table === 'catalog_practice_events' && viewer === 'admin');
    return json(visible && !(missingFixture && table === 'student_badges' && target === 'studentB') ? [{[column]:targetId}] : []);
  };
  return {fetch,calls};
}

test('HTTP checker only reads synthetic test IDs with four distinct roles', async () => {
  const {env,ids,roles}=fixture(), config=configuration(env);
  const mock=mockFetch(config,ids,roles);
  const result=await runHttpChecks(config,mock.fetch);
  assert.deepEqual(result,{authenticated:4,personalTables:4,anonymousTables:15});
  assert.ok(mock.calls.length > 50);
  assert.ok(mock.calls.every(call=>call.method==='GET'));
});

test('HTTP checker fails if staff can read another test profile or event', async () => {
  const {env,ids,roles}=fixture(), config=configuration(env);
  for (const options of [{leakProfile:true},{leakEvents:true}]) {
    const mock=mockFetch(config,ids,roles,options);
    await assert.rejects(runHttpChecks(config,mock.fetch),error=> {
      assert.ok(error instanceof CheckFailure);
      assert.match(error.message,/akun uji lain terlihat/);
      assert.ok(!error.message.includes(ids.studentA));
      assert.ok(!error.message.includes(config.tokens.studentA));
      return true;
    });
  }
});

test('missing owner fixtures or expired HTTP auth do not count as isolation passes', async () => {
  const {env,ids,roles}=fixture(), config=configuration(env);
  await assert.rejects(runHttpChecks(config,mockFetch(config,ids,roles,{missingFixture:true}).fetch),/tidak konklusif/);
  await assert.rejects(runHttpChecks(config,mockFetch(config,ids,roles,{deniedStatus:401}).fetch),/seharusnya ditolak/);
});

test('requires explicit synthetic staging confirmation and refuses unsafe origins or tokens', () => {
  const {env}=fixture();
  assert.throws(()=>configuration({...env,CERDASKU_HTTP_TEST_CONFIRM:''}),/konfirmasi/i);
  for (const invalid of ['http://staging-example.supabase.co','https://staging-example.supabase.co.evil.invalid',
    'https://name:pass@staging-example.supabase.co','https://staging-example.supabase.co/path',
    'https://staging-example.supabase.co?token=secret']) {
    assert.throws(()=>configuration({...env,CERDASKU_HTTP_TEST_URL:invalid}),CheckFailure);
  }
  assert.throws(()=>configuration({...env,CERDASKU_HTTP_TEST_PUBLISHABLE_KEY:'sb_secret_do-not-use'}),/publishable/i);
  assert.throws(()=>configuration({...env,CERDASKU_HTTP_TEST_URL:'https://different.supabase.co'}),/salah proyek/);
  assert.throws(()=>configuration({...env,CERDASKU_HTTP_TOKEN_ADMIN:env.CERDASKU_HTTP_TOKEN_TEACHER}),/harus berbeda/);
});

test('network and oversized responses fail without echoing tokens or upstream bodies', async () => {
  const {env,ids,roles}=fixture(), config=configuration(env);
  await assert.rejects(runHttpChecks(config,mockFetch(config,ids,roles,{throwSecret:true}).fetch),error=> {
    assert.ok(error instanceof CheckFailure); assert.match(error.message,/koneksi gagal/);
    assert.ok(!error.message.includes(config.tokens.studentA)); return true;
  });
  await assert.rejects(runHttpChecks(config,mockFetch(config,ids,roles,{oversized:true}).fetch),/respons terlalu besar/);
});
