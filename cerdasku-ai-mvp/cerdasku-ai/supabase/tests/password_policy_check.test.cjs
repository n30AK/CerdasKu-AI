'use strict';

// Guards password_policy_check.cjs with mocked HTTP. The point is that the check
// must FAIL when the server is lenient or when the answer is ambiguous, and pass
// only on a genuine password rejection.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  configuration, readServerPolicy, authConfigSetting, classifySignup, trySignup,
  judgeShortPassword, runPasswordCheck, formatResult, syntheticEmail, CheckFailure,
} = require('./password_policy_check.cjs');

const projectRef = 'abcdefghijklmnopqrst';
const baseEnv = {
  CERDASKU_PASSWORD_CHECK_MODE: 'http',
  CERDASKU_PASSWORD_CHECK_CONFIRM: 'DISPOSABLE_PROJECT',
  CERDASKU_PASSWORD_CHECK_URL: 'https://staging-example.supabase.co',
  CERDASKU_PASSWORD_CHECK_PUBLISHABLE_KEY: 'sb_publishable_synthetic123',
};

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json' },
});

// Records every request so the tests can prove no secret leaks into a URL.
function mockSignup({ status, body, seen = [] }) {
  return async (url, options) => {
    seen.push({ url: String(url), options });
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.equal(new URL(String(url)).pathname, '/auth/v1/signup');
    assert.equal(options.headers.apikey, baseEnv.CERDASKU_PASSWORD_CHECK_PUBLISHABLE_KEY);
    // The password must travel in the body only, never in the URL.
    assert.ok(!String(url).includes('aaaaaaa'));
    return json(body, status);
  };
}

test('rejects unsafe or incomplete configuration', () => {
  assert.throws(() => configuration({}), CheckFailure);
  assert.throws(() => configuration({ ...baseEnv, CERDASKU_PASSWORD_CHECK_CONFIRM: '' }),
    /DISPOSABLE_PROJECT/);
  assert.throws(() => configuration({ ...baseEnv, CERDASKU_PASSWORD_CHECK_URL: 'http://staging-example.supabase.co' }),
    /HTTPS/);
  assert.throws(() => configuration({ ...baseEnv, CERDASKU_PASSWORD_CHECK_URL: 'https://staging-example.supabase.co/rest/v1' }),
    /HTTPS/);
  // A secret key must never be accepted where the publishable key belongs.
  assert.throws(() => configuration({ ...baseEnv, CERDASKU_PASSWORD_CHECK_PUBLISHABLE_KEY: 'sb_secret_abc' }),
    /publishable/);
  assert.throws(() => configuration({ CERDASKU_PASSWORD_CHECK_MODE: 'config-only', SUPABASE_ACCESS_TOKEN: 'nope' }),
    /SUPABASE_ACCESS_TOKEN/);
  assert.ok(configuration(baseEnv).origin, 'a valid config passes');
});

test('a 7-character password accepted by the server fails the check', async () => {
  const config = configuration(baseEnv);
  const fetch = mockSignup({ status: 200, body: { id: 'synthetic-user-id' } });
  await assert.rejects(runPasswordCheck(config, fetch), /MENERIMA sandi 7 karakter/);
});

test('signup disabled is reported as not proven, never as a pass', async () => {
  const config = configuration(baseEnv);
  const fetch = mockSignup({ status: 422, body: { error_code: 'signup_disabled', msg: 'Signups not allowed' } });
  await assert.rejects(runPasswordCheck(config, fetch), /TIDAK terbukti/);
});

test('rate limiting is not conclusive either', async () => {
  const fetch = mockSignup({ status: 429, body: { error_code: 'over_email_send_rate_limit', msg: 'too many' } });
  await assert.rejects(runPasswordCheck(configuration(baseEnv), fetch), /rate limit/i);
});

test('an unexpected error is not treated as a rejection', async () => {
  const fetch = mockSignup({ status: 500, body: { msg: 'boom' } });
  await assert.rejects(runPasswordCheck(configuration(baseEnv), fetch), /tak terduga|tidak konklusif/i);
});

test('a genuine weak-password rejection passes and prints no secrets', async () => {
  const seen = [];
  const body = {
    code: 422, error_code: 'weak_password',
    msg: 'Password should be at least 8 characters.',
    weak_password: { reasons: ['length'] },
  };
  const result = await runPasswordCheck(configuration(baseEnv), mockSignup({ status: 422, body, seen }));
  assert.equal(result.httpProven, true);
  assert.equal(result.outcome, 'rejected-password');
  assert.equal(result.testedLength, 7);
  const printed = formatResult(result);
  assert.match(printed, /sandi 7 karakter ditolak server/);
  assert.ok(!printed.includes('aaaaaaa'), 'the password must never be printed');
  assert.ok(!printed.includes('example.invalid'), 'the test email must never be printed');
  assert.equal(seen.length, 1);
});

test('classification covers the shapes the Auth server actually returns', () => {
  assert.equal(classifySignup(422, { error_code: 'weak_password' }), 'rejected-password');
  assert.equal(classifySignup(400, { msg: 'Password should be at least 8 characters.' }), 'rejected-password');
  assert.equal(classifySignup(422, { error_code: 'signup_disabled' }), 'signup-disabled');
  assert.equal(classifySignup(429, {}), 'rate-limited');
  assert.equal(classifySignup(200, { id: 'x' }), 'accepted');
  assert.equal(classifySignup(422, { error_code: 'email_exists' }), 'unexpected');
});

test('judgeShortPassword fails closed on every non-rejection', () => {
  assert.equal(judgeShortPassword({ outcome: 'rejected-password' }), 'boleh');
  for (const outcome of ['accepted', 'signup-disabled', 'rate-limited', 'unexpected']) {
    assert.throws(() => judgeShortPassword({ outcome, status: 400 }), CheckFailure, outcome);
  }
});

test('a short password_min_length fails the config-only check', async () => {
  const fetch = async () => json({ password_min_length: 6, password_hibp_enabled: false });
  await assert.rejects(readServerPolicy({ accessToken: 'sbp_' + 'a'.repeat(30), projectRef }, fetch),
    /masih menerima sandi 6 karakter/);
});

test('a missing password_min_length is not assumed to be fine', async () => {
  const fetch = async () => json({ password_hibp_enabled: true });
  await assert.rejects(readServerPolicy({ accessToken: 'sbp_' + 'a'.repeat(30), projectRef }, fetch),
    /tidak dapat diverifikasi/);
});

test('config-only passes at 8 and says it is not HTTP proof', async () => {
  const body = { password_min_length: 8, password_hibp_enabled: false };
  assert.deepEqual(authConfigSetting(body), { passwordMinLength: 8, passwordHibpEnabled: false });
  let requestedUrl;
  const fetch = async (url, options) => {
    requestedUrl = String(url);
    assert.equal(options.headers.authorization, `Bearer sbp_${'a'.repeat(30)}`);
    return json(body);
  };
  const result = await readServerPolicy({ accessToken: 'sbp_' + 'a'.repeat(30), projectRef }, fetch);
  assert.equal(result.passwordMinLength, 8);
  assert.match(requestedUrl, new RegExp(`/v1/projects/${projectRef}/config/auth$`));
  const printed = formatResult({ mode: 'config-only', ...result, httpProven: false });
  assert.match(printed, /LULUS \(setelan\)/);
  assert.match(printed, /butuh mode http/);
});

test('management API auth errors are reported, not swallowed', async () => {
  const fetch = async () => json({ message: 'Unauthorized' }, 401);
  await assert.rejects(readServerPolicy({ accessToken: 'sbp_' + 'a'.repeat(30), projectRef }, fetch),
    /Access token ditolak/);
});

test('the synthetic email domain can never receive real mail', () => {
  const email = syntheticEmail();
  assert.match(email, /^password-policy-check-[0-9a-f-]{36}@example\.invalid$/);
});

test('trySignup keeps the password out of the request URL', async () => {
  const seen = [];
  const fetch = async (url, options) => {
    seen.push(String(url));
    assert.equal(JSON.parse(options.body).password, 'aaaaaaa');
    return json({ error_code: 'weak_password' }, 422);
  };
  const result = await trySignup(
    { origin: 'https://staging-example.supabase.co', key: baseEnv.CERDASKU_PASSWORD_CHECK_PUBLISHABLE_KEY },
    { email: 'x@example.invalid', password: 'aaaaaaa' }, fetch);
  assert.equal(result.outcome, 'rejected-password');
  assert.deepEqual(seen, ['https://staging-example.supabase.co/auth/v1/signup']);
});

// The positive control is what separates "the server enforces 8" from "the server
// rejects everything". Both must be exercised.
function mockTwoStep({ shortStatus, shortBody, longStatus, longBody, seen = [] }) {
  let call = 0;
  return async (url, options) => {
    seen.push(JSON.parse(options.body).password.length);
    call += 1;
    return call === 1 ? json(shortBody, shortStatus) : json(longBody, longStatus);
  };
}

test('positive control: an 8-character password is not rejected as weak', async () => {
  const env = { ...baseEnv, CERDASKU_PASSWORD_CHECK_POSITIVE_CONTROL: '1' };
  const seen = [];
  const fetch = mockTwoStep({
    shortStatus: 422, shortBody: { error_code: 'weak_password' },
    longStatus: 200, longBody: { id: 'synthetic' }, seen,
  });
  const result = await runPasswordCheck(configuration(env), fetch);
  assert.deepEqual(seen, [7, 8], 'the short password is tested first, then the control');
  assert.equal(result.positiveControl.testedLength, 8);
  assert.match(formatResult(result), /server tidak menolak semuanya/);
});

test('positive control: 8 also rejected means the negative result is meaningless', async () => {
  const env = { ...baseEnv, CERDASKU_PASSWORD_CHECK_POSITIVE_CONTROL: '1' };
  const fetch = mockTwoStep({
    shortStatus: 422, shortBody: { error_code: 'weak_password' },
    longStatus: 422, longBody: { error_code: 'weak_password' },
  });
  await assert.rejects(runPasswordCheck(configuration(env), fetch),
    /Kontrol positif gagal: sandi 8 karakter juga ditolak/);
});

test('positive control: a duplicate or unconfirmed answer is not conclusive', async () => {
  const env = { ...baseEnv, CERDASKU_PASSWORD_CHECK_POSITIVE_CONTROL: '1' };
  const fetch = mockTwoStep({
    shortStatus: 422, shortBody: { error_code: 'weak_password' },
    longStatus: 422, longBody: { error_code: 'email_exists' },
  });
  await assert.rejects(runPasswordCheck(configuration(env), fetch), /tidak konklusif/);
});

test('without the control the output says the proof is one-sided', async () => {
  const fetch = mockSignup({ status: 422, body: { error_code: 'weak_password' } });
  const result = await runPasswordCheck(configuration(baseEnv), fetch);
  assert.equal(result.positiveControl, null);
  assert.match(formatResult(result), /hanya membuktikan sisi negatif/);
});

// The Windows wrapper is easy to break silently: a wrong relative path there
// reproduces the exact "Cannot find module" error it exists to prevent, and an
// unguarded download would fetch the wrong thing.
test('the PowerShell wrapper resolves this script from its own location', () => {
  const ps1 = path.join(__dirname, '..', 'scripts', 'check-password-policy.ps1');
  const text = fs.readFileSync(ps1, 'utf8');
  // supabase/scripts -> project root is two levels up; the test lives under supabase/tests.
  assert.match(text, /Join-Path \$PSScriptRoot '\.\.\\\.\.'/,
    'wrapper must resolve two levels up from supabase/scripts');
  assert.match(text, /'supabase\\tests\\password_policy_check\.cjs'/,
    'wrapper must point at supabase/tests/password_policy_check.cjs');
  const projectRoot = path.resolve(__dirname, '..', '..');
  assert.ok(fs.existsSync(path.join(projectRoot, 'supabase', 'tests', 'password_policy_check.cjs')),
    'the file the wrapper points at must exist');
  for (const name of ['SUPABASE_ACCESS_TOKEN', 'CERDASKU_PASSWORD_CHECK_PUBLISHABLE_KEY',
    'CERDASKU_PASSWORD_CHECK_CONFIRM', 'CERDASKU_PASSWORD_CHECK_URL',
    'CERDASKU_PASSWORD_CHECK_MODE', 'CERDASKU_PASSWORD_CHECK_POSITIVE_CONTROL']) {
    assert.ok(text.includes(`Remove-Item Env:\\${name}`), `wrapper must clear ${name}`);
  }
  // The broken advice used `export`, which PowerShell does not have.
  assert.ok(!/^\s*export /m.test(text), 'wrapper must not use POSIX export syntax');
});

test('the no-clone download path is guarded', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'check-password-policy.ps1'), 'utf8');
  // Downloading is only offered when the repo is absent, and needs an explicit switch.
  assert.match(text, /\[switch\]\$DownloadOnly/);
  assert.match(text, /raw\.githubusercontent\.com\/n30AK\/CerdasKu-AI\/main\//,
    'download URL must be the public raw script');
  // A downloaded file is only trusted if it looks like this script.
  assert.match(text, /tidak terlihat seperti skrip uji/);
  assert.match(text, /Remove-Item -LiteralPath \$scriptPath -Force/);
  // TLS 1.2 must be requested: Windows PowerShell 5.1 defaults to TLS 1.0 and GitHub rejects it.
  assert.match(text, /SecurityProtocol.*Tls12/);
  // It must never print or persist a token.
  assert.ok(!/Write-Host.*SUPABASE_ACCESS_TOKEN/.test(text), 'the token must never be printed');
  // The downloaded folder is ignored by git.
  // Walk up until the repository root (the directory holding .gitignore).
  let gitRoot = __dirname;
  while (!fs.existsSync(path.join(gitRoot, '.gitignore')) && path.dirname(gitRoot) !== gitRoot) {
    gitRoot = path.dirname(gitRoot);
  }
  const gitignore = fs.readFileSync(path.join(gitRoot, '.gitignore'), 'utf8');
  assert.ok(gitignore.includes('.cerdasku-password-check/'), 'download folder must be git-ignored');
});
