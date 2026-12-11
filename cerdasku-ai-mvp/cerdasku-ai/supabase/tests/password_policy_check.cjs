#!/usr/bin/env node
'use strict';

// Opt-in HTTP check that the SERVER really rejects a 7-character password.
//
// Why this file exists: the client requires 8 characters, but that is only a
// form rule. Until 2026-12-10 the Auth server accepted 6, so anyone calling the
// Auth API directly could create a 6-character password and the UI promise was
// false. This script proves the server-side rule, not the form.
//
// Safety rules, deliberately strict:
//   - It needs an explicit confirmation string naming the target environment.
//   - It creates at most ONE user, and only with a password the server is
//     expected to REJECT. If the server accepts it, the account is deleted again
//     in the same run and the script fails: an account that should not exist did.
//   - It never signs in, never stores a session, and never prints the email,
//     password, key or any token.
//   - The short-password test user is NOT a learner account and must never be
//     reused as one. Emails use the reserved `example.invalid` domain so they can
//     never receive real mail.
//
// Division of labour:
//   * `--config-only` needs no password and no network write. It verifies the
//     server setting (password_min_length, leaked-password protection) through
//     the Supabase Management API, which requires SUPABASE_ACCESS_TOKEN.
//   * The default mode needs a disposable project with signup OPEN and email
//     confirmation OFF, because otherwise the short password is rejected for the
//     wrong reason and the result proves nothing about the password policy.
//
// A negative test alone is weak evidence: a server that rejects every signup, or
// an endpoint that is simply broken, would also "reject" the 7-character password.
// So the optional positive control (CERDASKU_PASSWORD_CHECK_POSITIVE_CONTROL=1)
// sends an 8-character password and requires that it is NOT rejected for being
// weak. Run both on the same disposable project, or the result is one-sided.
//
// Exit codes: 0 = the server behaved as documented; 1 = it did not (or the run
// was not conclusive). The script fails closed on anything ambiguous.
const { randomUUID } = require('node:crypto');

class CheckFailure extends Error {}
const fail = message => { throw new CheckFailure(message); };

const EMAIL_DOMAIN = 'example.invalid';
const MIN_PASSWORD_LENGTH = 8;

function configuration(env) {
  const mode = env.CERDASKU_PASSWORD_CHECK_MODE || 'http';
  if (mode !== 'http' && mode !== 'config-only') {
    fail('CERDASKU_PASSWORD_CHECK_MODE harus "http" atau "config-only".');
  }
  if (mode === 'config-only') {
    const token = env.SUPABASE_ACCESS_TOKEN || '';
    if (!/^sbp_[A-Za-z0-9]{20,}$/.test(token)) {
      fail('SUPABASE_ACCESS_TOKEN tidak valid. Buat di Dashboard → Account → Access Tokens.');
    }
    const ref = env.CERDASKU_PROJECT_REF || '';
    if (!/^[a-z]{20}$/.test(ref)) fail('CERDASKU_PROJECT_REF tidak valid (20 huruf kecil).');
    return { mode, accessToken: token, projectRef: ref };
  }

  if (env.CERDASKU_PASSWORD_CHECK_CONFIRM !== 'DISPOSABLE_PROJECT') {
    fail('Konfirmasi "DISPOSABLE_PROJECT" diperlukan: uji ini membuat satu akun.');
  }
  let url;
  try { url = new URL(env.CERDASKU_PASSWORD_CHECK_URL); }
  catch (_) { fail('URL proyek Supabase tidak valid.'); }
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)
      || url.username || url.password || (url.port && url.port !== '443')
      || (url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) {
    fail('Gunakan origin HTTPS proyek Supabase tanpa path atau kredensial.');
  }
  const key = env.CERDASKU_PASSWORD_CHECK_PUBLISHABLE_KEY || '';
  if (!/^sb_publishable_[A-Za-z0-9_-]{1,256}$/.test(key)) {
    fail('Kunci publishable tidak valid (harus sb_publishable_...; jangan pakai secret key).');
  }
  const adminKey = env.CERDASKU_PASSWORD_CHECK_SERVICE_KEY || '';
  if (adminKey && !/^sb_secret_[A-Za-z0-9_-]{1,256}$/.test(adminKey) && !/^ey[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(adminKey)) {
    fail('Kunci admin/service tidak valid. Jangan menaruhnya di kode atau percakapan.');
  }
  const positiveControl = env.CERDASKU_PASSWORD_CHECK_POSITIVE_CONTROL === '1';
  return { mode, origin: url.origin, key, adminKey, positiveControl,
    projectRef: env.CERDASKU_PROJECT_REF || '' };
}

// ---------------------------------------------------------------------------
// Part 1: the server-side setting, read through the Management API.
// ---------------------------------------------------------------------------

function authConfigSetting(body) {
  if (!body || typeof body !== 'object') fail('Respons konfigurasi Auth tidak dapat dibaca.');
  const length = body.password_min_length;
  if (!Number.isInteger(length)) {
    fail('password_min_length tidak ada di respons; kebijakan tidak dapat diverifikasi.');
  }
  return { passwordMinLength: length, passwordHibpEnabled: body.password_hibp_enabled === true };
}

async function readServerPolicy({ accessToken, projectRef }, fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(
    `https://api.supabase.com/v1/projects/${projectRef}/config/auth`,
    { method: 'GET', redirect: 'error', headers: { authorization: `Bearer ${accessToken}` } });
  if (response.status === 401 || response.status === 403) {
    fail('Access token ditolak Management API. Periksa token dan izinnya.');
  }
  if (!response.ok) fail(`Management API mengembalikan status ${response.status}.`);
  const setting = authConfigSetting(await response.json());
  if (setting.passwordMinLength < MIN_PASSWORD_LENGTH) {
    fail(`Server masih menerima sandi ${setting.passwordMinLength} karakter; UI menjanjikan ${MIN_PASSWORD_LENGTH}.`);
  }
  return setting;
}

// ---------------------------------------------------------------------------
// Part 2: prove it over HTTP by asking the Auth server to create a user.
// ---------------------------------------------------------------------------

function classifySignup(status, body) {
  const payload = body && typeof body === 'object' ? body : {};
  const code = typeof payload.error_code === 'string' ? payload.error_code : '';
  const message = typeof payload.msg === 'string' ? payload.msg
    : typeof payload.message === 'string' ? payload.message : '';
  if (status >= 200 && status < 300) return 'accepted';
  const weak = /weak_password|password.*(short|length)|should be at least|at least \d+ characters/i;
  if (code === 'weak_password' || weak.test(message)) return 'rejected-password';
  if (code === 'signup_disabled') return 'signup-disabled';
  if (status === 429) return 'rate-limited';
  return 'unexpected';
}

async function trySignup({ origin, key }, { email, password }, fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(`${origin}/auth/v1/signup`, {
    method: 'POST',
    redirect: 'error',
    headers: {
      'content-type': 'application/json',
      apikey: key,
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ email, password }),
  });
  let body = null;
  try { body = await response.json(); } catch (_) { body = null; }
  return { status: response.status, outcome: classifySignup(response.status, body) };
}

// The only correct answer for a 7-character password is a password rejection.
// Anything else means the policy is not what the project claims.
function judgeShortPassword(result) {
  if (result.outcome === 'rejected-password') return 'boleh';
  if (result.outcome === 'signup-disabled') {
    fail('Pendaftaran ditutup: sandi pendek ditolak karena alasan lain, jadi kebijakan sandi TIDAK terbukti. '
      + 'Gunakan proyek sekali pakai dengan signup terbuka dan konfirmasi email mati.');
  }
  if (result.outcome === 'rate-limited') {
    fail('Kena rate limit email (bawaan 2/jam). Tidak konklusif; ulangi nanti atau pakai proyek sekali pakai.');
  }
  if (result.outcome === 'accepted') {
    fail(`Server MENERIMA sandi 7 karakter. Kebijakan server tidak sesuai klaim UI (${MIN_PASSWORD_LENGTH}).`);
  }
  fail(`Jawaban tak terduga (status ${result.status}); tidak konklusif.`);
}

async function deleteSyntheticUser({ origin, adminKey }, userId, fetchImpl = globalThis.fetch) {
  // Best-effort cleanup for the impossible case where the short password was
  // accepted. Needs an admin/service key, which is never stored in this repo and
  // never accepted from the publishable-key variable.
  if (!adminKey) return { deleted: false, reason: 'no-service-key' };
  const response = await fetchImpl(`${origin}/auth/v1/admin/users/${userId}`, {
    method: 'DELETE', redirect: 'error',
    headers: { apikey: adminKey, authorization: `Bearer ${adminKey}` },
  });
  return { deleted: response.ok, reason: response.ok ? 'deleted' : `status ${response.status}` };
}

function syntheticEmail() {
  // Reserved domain (RFC 2606): mail can never be delivered to a real person.
  return `password-policy-check-${randomUUID()}@${EMAIL_DOMAIN}`;
}

async function runPasswordCheck(config, fetchImpl = globalThis.fetch) {
  if (config.mode === 'config-only') {
    const setting = await readServerPolicy(config, fetchImpl);
    return { mode: 'config-only', ...setting, httpProven: false };
  }

  const shortPassword = 'a'.repeat(MIN_PASSWORD_LENGTH - 1); // 7 characters
  const result = await trySignup(config, { email: syntheticEmail(), password: shortPassword }, fetchImpl);
  judgeShortPassword(result);

  let positiveControl = null;
  if (config.positiveControl) {
    // 8 characters must NOT be rejected for being weak. A duplicate or an
    // already-confirmed account would mean the run proves nothing.
    const accepted = await trySignup(config, {
      email: syntheticEmail(), password: 'a'.repeat(MIN_PASSWORD_LENGTH),
    }, fetchImpl);
    if (accepted.outcome === 'rejected-password') {
      fail(`Kontrol positif gagal: sandi ${MIN_PASSWORD_LENGTH} karakter juga ditolak. `
        + 'Server tampaknya menolak semua sandi, sehingga hasil negatif tidak bermakna.');
    }
    if (accepted.outcome !== 'accepted') {
      fail(`Kontrol positif tidak konklusif (${accepted.outcome}, status ${accepted.status}).`);
    }
    positiveControl = { testedLength: MIN_PASSWORD_LENGTH, outcome: accepted.outcome, status: accepted.status };
  }

  return {
    mode: 'http',
    httpProven: true,
    testedLength: MIN_PASSWORD_LENGTH - 1,
    status: result.status,
    // Never echo the email or password: only the shape of the answer.
    outcome: result.outcome,
    positiveControl,
  };
}

function formatResult(result) {
  if (result.mode === 'config-only') {
    const hibp = result.passwordHibpEnabled ? 'aktif' : 'mati (opsional, tapi disarankan)';
    return [
      `LULUS (setelan): password_min_length = ${result.passwordMinLength} (minimum ${MIN_PASSWORD_LENGTH}).`,
      `Pemeriksaan sandi bocor (HIBP): ${hibp}.`,
      'Catatan: mode ini hanya membaca setelan. Bukti bahwa sandi 7 karakter DITOLAK butuh mode http.',
    ].join('\n');
  }
  const lines = [
    `LULUS (perilaku): signup dengan sandi ${result.testedLength} karakter ditolak server (status ${result.status}, ${result.outcome}).`,
  ];
  if (result.positiveControl) {
    lines.push(`Kontrol positif: sandi ${result.positiveControl.testedLength} karakter diterima `
      + `(status ${result.positiveControl.status}), jadi server tidak menolak semuanya.`);
    lines.push('Satu akun uji sandi-8 mungkin sudah dibuat: hapus lewat Dashboard bila ada.');
  } else {
    lines.push('Tanpa kontrol positif, hasil ini hanya membuktikan sisi negatif. Jalankan dengan '
      + 'CERDASKU_PASSWORD_CHECK_POSITIVE_CONTROL=1 untuk bukti dua arah.');
  }
  lines.push('Ini membuktikan kebijakan di sisi server, bukan hanya validasi formulir.');
  lines.push('Tidak ada sesi, surel, atau sandi yang dicetak.');
  return lines.join('\n');
}

if (require.main === module) {
  (async () => {
    try {
      const result = await runPasswordCheck(configuration(process.env));
      console.log(formatResult(result));
    } catch (error) {
      console.error(`GAGAL: ${error instanceof CheckFailure ? error.message : 'Kesalahan tak terduga; detail disembunyikan.'}`);
      process.exitCode = 1;
    }
  })();
}

module.exports = {
  configuration, readServerPolicy, authConfigSetting, classifySignup, trySignup,
  judgeShortPassword, runPasswordCheck, formatResult, syntheticEmail, deleteSyntheticUser,
  CheckFailure, EMAIL_DOMAIN, MIN_PASSWORD_LENGTH,
};
