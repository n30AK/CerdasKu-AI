#!/usr/bin/env node
'use strict';

// Opt-in, read-only HTTP/JWT regression for a disposable staging project.
// It never creates users or writes rows. Do not run it with real learners.
// Credentials are read from the environment; responses/IDs/tokens are not logged.
const viewers = ['studentA', 'studentB', 'teacher', 'admin'];
const personalTables = [
  ['attempts', 'student_id'], ['topic_progress', 'student_id'],
  ['student_badges', 'student_id'], ['catalog_practice_events', 'user_id'],
];
const allTables = [
  ['profiles','id'], ['subjects','id'], ['topics','id'], ['materials','id'],
  ['tricks','id'], ['questions','id'], ['quizzes','id'], ['quiz_questions','quiz_id'],
  ['attempts','id'], ['topic_progress','id'], ['badges','id'], ['student_badges','id'],
  ['leaderboard_snapshots','id'], ['agent_logs','id'], ['catalog_practice_events','user_id'],
];
class CheckFailure extends Error {}
const fail = message => { throw new CheckFailure(message); };

function configuration(env) {
  if (env.CERDASKU_HTTP_TEST_CONFIRM !== 'ONLY_SYNTHETIC_STAGING') {
    fail('Konfirmasi staging dan akun sintetis diperlukan. Lihat supabase/README.md.');
  }
  let url;
  try { url = new URL(env.CERDASKU_HTTP_TEST_URL); }
  catch (_) { fail('URL staging Supabase tidak valid.'); }
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)
      || url.username || url.password || (url.port && url.port !== '443')
      || (url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) {
    fail('Gunakan origin HTTPS proyek Supabase tanpa path atau kredensial.');
  }
  const key = env.CERDASKU_HTTP_TEST_PUBLISHABLE_KEY || '';
  if (!/^sb_publishable_[A-Za-z0-9_-]{1,256}$/.test(key)) fail('Kunci publishable staging tidak valid.');
  const tokens = {
    studentA: env.CERDASKU_HTTP_TOKEN_STUDENT_A || '',
    studentB: env.CERDASKU_HTTP_TOKEN_STUDENT_B || '',
    teacher: env.CERDASKU_HTTP_TOKEN_TEACHER || '',
    admin: env.CERDASKU_HTTP_TOKEN_ADMIN || '',
  };
  const subjects = new Set();
  for (const viewer of viewers) {
    const token = tokens[viewer];
    if (token.length > 8192 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) {
      fail(`Token akun uji ${viewer} tidak valid.`);
    }
    let claims;
    try { claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); }
    catch (_) { fail(`Token akun uji ${viewer} tidak valid.`); }
    // This local parse is only a safety precheck to avoid sending a token to
    // the wrong project; it does NOT verify a signature or authenticate anyone.
    if (claims?.iss !== `${url.origin}/auth/v1` || claims?.role !== 'authenticated'
        || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(claims?.sub || '')
        || !Number.isFinite(claims?.exp) || claims.exp <= Date.now() / 1000 + 30) {
      fail(`Token akun uji ${viewer} salah proyek, kedaluwarsa, atau bukan akun authenticated.`);
    }
    subjects.add(claims.sub.toLowerCase());
  }
  if (subjects.size !== viewers.length) fail('Empat akun uji harus berbeda.');
  return { origin: url.origin, key, tokens };
}

async function readJson(response, label) {
  if (!response.body) fail(`${label}: respons kosong.`);
  const reader = response.body.getReader();
  const chunks = []; let bytes = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16384) { await reader.cancel(); fail(`${label}: respons terlalu besar.`); }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof CheckFailure) throw error;
    fail(`${label}: respons tidak dapat dibaca.`);
  } finally { reader.releaseLock(); }
  try { return JSON.parse(Buffer.concat(chunks.map(chunk => Buffer.from(chunk))).toString('utf8')); }
  catch (_) { fail(`${label}: respons bukan JSON yang diharapkan.`); }
}

async function runHttpChecks(config, fetchImpl = globalThis.fetch) {
  async function request(viewer, endpoint, params, label) {
    const url = new URL(endpoint, config.origin);
    if (params) for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    const headers = { apikey: config.key, accept: 'application/json' };
    if (viewer) headers.authorization = `Bearer ${config.tokens[viewer]}`;
    try {
      return await fetchImpl(url, {method:'GET', headers, redirect:'error', cache:'no-store', signal:AbortSignal.timeout(10000)});
    } catch (_) { fail(`${label}: koneksi gagal, timeout, atau redirect ditolak.`); }
  }
  async function getRows(viewer, table, params) {
    const label = `${viewer}: ${table}`;
    const response = await request(viewer, `/rest/v1/${table}`, params, label);
    if (response.status !== 200) { await response.body?.cancel(); fail(`${label}: HTTP tidak sesuai.`); }
    const data = await readJson(response, label);
    if (!Array.isArray(data)) fail(`${label}: format respons tidak sesuai.`);
    return data;
  }

  const ids = {};
  for (const viewer of viewers) {
    const label = `${viewer}: validasi Auth`;
    const response = await request(viewer, '/auth/v1/user', null, label);
    if (response.status !== 200) { await response.body?.cancel(); fail(`${label}: token ditolak.`); }
    const user = await readJson(response, label);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user?.id || '')) fail(`${label}: respons tidak sesuai.`);
    ids[viewer] = user.id.toLowerCase();
    // Only the remote Auth response is authoritative. The local JWT subject
    // check prevents accidentally testing with a mismatched token or project.
    const claims = JSON.parse(Buffer.from(config.tokens[viewer].split('.')[1], 'base64url').toString('utf8'));
    if (claims.sub.toLowerCase() !== ids[viewer]) fail(`${label}: identitas token tidak cocok.`);
  }
  if (new Set(Object.values(ids)).size !== viewers.length) fail('Empat akun uji harus berbeda.');

  const roles = {studentA:'siswa', studentB:'siswa', teacher:'guru', admin:'admin'};
  for (const viewer of viewers) {
    for (const target of viewers) {
      const rows = await getRows(viewer, 'profiles', {select:'id,role', id:`eq.${ids[target]}`, limit:'1'});
      if (viewer === target) {
        if (rows.length !== 1 || rows[0].id?.toLowerCase() !== ids[target] || rows[0].role !== roles[viewer]) {
          fail(`${viewer}: profil atau peran akun uji tidak sesuai.`);
        }
      } else if (rows.length !== 0) fail(`${viewer}: profil akun uji lain terlihat.`);
    }
  }
  for (const [table, column] of personalTables) {
    for (const target of ['studentA','studentB']) {
      for (const viewer of viewers) {
        const rows = await getRows(viewer, table, {select:column, [column]:`eq.${ids[target]}`, limit:'1'});
        if (viewer === target) {
          if (rows.length !== 1 || rows[0][column]?.toLowerCase() !== ids[target]) {
            fail(`${target}: fixture ${table} belum tersedia; hasil pengujian tidak konklusif.`);
          }
        } else if (rows.length !== 0) fail(`${viewer}: ${table} akun uji lain terlihat.`);
      }
    }
  }
  for (const viewer of viewers) {
    for (const table of ['agent_logs','leaderboard_snapshots']) {
      const response = await request(viewer, `/rest/v1/${table}`, {select:'id', limit:'0'}, `${viewer}: ${table}`);
      await response.body?.cancel();
      if (response.status !== 403) fail(`${viewer}: akses ${table} seharusnya ditolak.`);
    }
  }
  for (const [table, column] of allTables) {
    // LIMIT 0 tests table/column access without fetching any learner rows.
    const response = await request(null, `/rest/v1/${table}`, {select:column, limit:'0'}, `anon: ${table}`);
    await response.body?.cancel();
    if (response.status !== 401 && response.status !== 403) fail(`anon: akses ${table} seharusnya ditolak.`);
  }
  return { authenticated: viewers.length, personalTables: personalTables.length, anonymousTables: allTables.length };
}

if (require.main === module) {
  (async () => {
    try {
      const result = await runHttpChecks(configuration(process.env));
      console.log(`PASS: ${result.authenticated} akun uji; ${result.personalTables} tabel personal; ${result.anonymousTables} tabel anonim.`);
      console.log('Cakupan terbatas: hanya baca, staging, bukan audit atau uji penghapusan/penulisan/service role.');
    } catch (error) {
      console.error(`FAIL: ${error instanceof CheckFailure ? error.message : 'Kesalahan tak terduga; detail disembunyikan.'}`);
      process.exitCode = 1;
    }
  })();
}
module.exports = { configuration, runHttpChecks, CheckFailure };
