/* Optional Supabase account for the offline example catalogue. The server stores
   immutable, idempotent practice events, not official grades or answer choices. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CerdasKuAccount = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SESSION_KEY = 'cerdasku-account-session-v1';
  const PREFIX = 'cerdasku-account-event-v1:';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
  const PAGE_SIZE = 250;
  const BATCH_SIZE = 100;

  // PostgreSQL jsonb::text inserts a space after structural commas and colons.
  // Normalized snapshots contain only ASCII IDs/dates, safe integers and flags;
  // count UTF-8 bytes as well so an unusually large import is rejected before
  // it can be silently dropped locally or refused by the server constraint.
  function importSnapshotFits(snapshot) {
    const json = JSON.stringify(snapshot);
    if (json.length > 130000) return false;
    let quoted = false, escaped = false, spaces = 0, bytes = 0;
    for (const char of json) {
      const code = char.codePointAt(0);
      bytes += code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
      if (quoted) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') quoted = false;
      } else if (char === '"') quoted = true;
      else if (char === ',' || char === ':') spaces++;
    }
    return bytes + spaces <= 131072;
  }

  function createClient(options) {
    const { progress: P, questionIds, storage, sessionStorage, config, fetch: fetcher,
      crypto: random, onChange = () => {}, now = () => Date.now() } = options;
    const knownIds = new Set(questionIds);
    const memory = new Map();
    // Credentials must only go to a hosted Supabase project, never an arbitrary
    // URL, embedded userinfo, redirect target, or a service-role/secret key.
    let projectUrl = null;
    try {
      const url = new URL(config?.url || '');
      if (url.protocol === 'https:' && /^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) &&
          !url.username && !url.password && !url.port && url.pathname === '/' && !url.search && !url.hash &&
          /^sb_publishable_[A-Za-z0-9_-]{1,256}$/.test(config?.publishableKey || '')) projectUrl = url.origin;
    } catch (_) { /* A malformed configuration must fail closed. */ }
    const validConfig = !!projectUrl;
    let session = null, inFlight = null, refreshing = null, pulled = false, resyncRequested = false, authenticating = false, status = 'Mode tamu di perangkat ini.';
    let durable = !!storage;

    function key(userId, id) { return `${PREFIX}${userId.toLowerCase()}:${id.toLowerCase()}`; }
    function validRow(row, userId) {
      if (!row || typeof row !== 'object' || typeof row.user_id !== 'string' || row.user_id.toLowerCase() !== userId.toLowerCase() ||
          !UUID.test(row.event_id || '') || !Number.isFinite(Date.parse(row.occurred_at))) return false;
      if (row.kind === 'attempt') {
        return row.event_id.toLowerCase() !== userId.toLowerCase() && SLUG.test(row.question_id || '') &&
          typeof row.correct === 'boolean' && !!P.parseDate(row.day) && row.payload == null;
      }
      if (row.kind === 'import') {
        return row.event_id.toLowerCase() === userId.toLowerCase() && row.question_id == null &&
          row.correct == null && row.day == null && row.payload && row.payload.version === 2 &&
          JSON.stringify(row.payload).length <= 130000;
      }
      return false;
    }

    function remember(userId, row, synced) {
      if (!validRow(row, userId)) return false;
      const k = key(userId, row.event_id), value = JSON.stringify({ row, synced: !!synced });
      try {
        if (!storage) throw new Error('storage unavailable');
        storage.setItem(k, value);
        memory.delete(k);
        return true;
      } catch (_) { memory.set(k, value); durable = false; return false; }
    }

    function entries(userId) {
      const prefix = `${PREFIX}${userId.toLowerCase()}:`, values = new Map();
      try {
        if (storage) for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          if (k?.startsWith(prefix)) values.set(k, storage.getItem(k));
        }
      } catch (_) { durable = false; }
      // The in-memory copy is needed if storage was blocked or quota was exceeded.
      for (const [k, v] of memory) if (k.startsWith(prefix)) values.set(k, v);
      const result = [];
      for (const value of values.values()) {
        try {
          const item = JSON.parse(value);
          if (validRow(item.row, userId)) result.push({ row: item.row, synced: item.synced === true });
        } catch (_) { /* Ignore damaged local entries, not the rest of the account. */ }
      }
      return result;
    }

    function derive(rows) {
      let result = P.empty();
      const importedDays = new Set();
      // An import represents a previously aggregated guest snapshot. It never invents
      // individual attempts or their timestamps.
      for (const row of rows.filter(r => r.kind === 'import')) {
        const snapshot = P.normalize(row.payload, questionIds);
        result.importedLegacy ||= snapshot.importedLegacy;
        for (const [id, item] of Object.entries(snapshot.questions)) {
          const old = result.questions[id] || { attempts: 0, correct: 0, firstCorrect: false, lastAttempt: null, nextReview: null };
          old.attempts += item.attempts;
          old.correct += item.correct;
          old.firstCorrect ||= item.firstCorrect;
          if (item.lastAttempt && (!old.lastAttempt || item.lastAttempt > old.lastAttempt)) {
            old.lastAttempt = item.lastAttempt; old.nextReview = item.nextReview;
          }
          result.questions[id] = old;
          if (item.lastAttempt) importedDays.add(`${id}|${item.lastAttempt}`);
        }
        for (const [day, count] of Object.entries(snapshot.activity)) result.activity[day] = (result.activity[day] || 0) + count;
      }
      const attempts = rows.filter(r => r.kind === 'attempt' && knownIds.has(r.question_id))
        .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at) || a.event_id.localeCompare(b.event_id));
      for (const row of attempts) {
        const old = result.questions[row.question_id] || { attempts: 0, correct: 0, firstCorrect: false, lastAttempt: null, nextReview: null };
        old.attempts++; if (row.correct) old.correct++;
        old.firstCorrect ||= row.correct;
        const next = P.addDays(row.day, row.correct ? 3 : 1);
        if (!old.lastAttempt || row.day > old.lastAttempt) {
          old.lastAttempt = row.day; old.nextReview = next;
        } else if (row.day === old.lastAttempt) {
          // The imported snapshot has no time of day. Prefer the earlier review on
          // that ambiguous day rather than pretend to know which attempt was last.
          old.nextReview = importedDays.has(`${row.question_id}|${row.day}`) && old.nextReview
            ? [old.nextReview, next].sort()[0] : next;
        }
        result.questions[row.question_id] = old;
        result.activity[row.day] = (result.activity[row.day] || 0) + 1;
      }
      return result;
    }

    function view() {
      const items = session ? entries(session.user.id) : [];
      return {
        configured: validConfig,
        signedIn: !!session,
        userId: session?.user.id || null,
        email: session?.user.email || '',
        progress: session ? derive(items.map(item => item.row)) : null,
        pending: items.filter(item => !item.synced).length,
        imported: items.some(item => item.row.kind === 'import'),
        canImport: !!session && pulled && !items.some(item => item.row.kind === 'import'),
        durable, syncing: !!inFlight, status,
      };
    }
    function notify() { onChange(view()); }
    function setStatus(message) { status = message; notify(); }

    function parseSession(data) {
      const id = data?.user?.id;
      if (!UUID.test(id || '') || typeof data.access_token !== 'string' || !data.access_token ||
          typeof data.refresh_token !== 'string' || !data.refresh_token) throw new Error('Sesi akun tidak lengkap.');
      const expiry = Number(data.expires_at) || Math.floor(now() / 1000) + Number(data.expires_in || 3600);
      return { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: expiry,
        project_url: projectUrl, user: { id: id.toLowerCase(), email: String(data.user.email || '') } };
    }
    function saveSession() {
      try {
        if (!sessionStorage) return false;
        if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        else {
          sessionStorage.removeItem(SESSION_KEY);
          return sessionStorage.getItem(SESSION_KEY) === null;
        }
        return true;
      } catch (_) { return false; } // The session may exist only in memory or removal may have failed.
    }
    try {
      const saved = sessionStorage?.getItem(SESSION_KEY);
      if (saved) {
        const data = JSON.parse(saved);
        // Old sessions without a project binding are discarded once. Never send
        // a previously stored token to a different configured project.
        if (!validConfig || data.project_url !== projectUrl) throw new Error('Different project');
        session = parseSession(data); status = 'Memuat progres akun…';
      }
    } catch (_) {
      session = null;
      if (!saveSession()) status = 'Sesi lama tidak dapat dihapus dari penyimpanan tab; hapus data situs di browser.';
    }

    async function request(path, { method = 'GET', token, body, prefer } = {}) {
      if (!validConfig) throw new Error('Konfigurasi akun belum tersedia.');
      let response;
      try {
        response = await fetcher(`${projectUrl}${path}`, {
          method, redirect: 'error', credentials: 'omit', cache: 'no-store',
          headers: { apikey: config.publishableKey, Authorization: `Bearer ${token || config.publishableKey}`,
            Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
            ...(prefer ? { Prefer: prefer } : {}) },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
      } catch (_) { throw new Error('Koneksi tidak tersedia. Progres yang tersimpan di perangkat tetap aman.'); }
      const text = await response.text();
      if (!response.ok) {
        // Never display arbitrary server messages, which may contain sensitive
        // diagnostics. Translate only documented Auth codes and HTTP status.
        let code = '';
        try {
          const data = JSON.parse(text);
          code = typeof data.error_code === 'string' ? data.error_code : typeof data.code === 'string' ? data.code : '';
        } catch (_) { /* generic failure */ }
        const messages = {
          email_not_confirmed: 'Email belum diverifikasi. Buka tautan verifikasi atau minta kirim ulang.',
          invalid_credentials: 'Email atau kata sandi tidak cocok. Periksa kembali atau gunakan lupa kata sandi.',
          email_address_invalid: 'Alamat email tidak diterima. Periksa kembali penulisannya.',
          email_address_not_authorized: 'Email belum dapat dikirim ke alamat ini. Pengelola perlu mengatur layanan email aplikasi.',
          weak_password: 'Kata sandi belum memenuhi persyaratan server. Coba kata sandi yang lebih kuat.',
          over_email_send_rate_limit: 'Batas pengiriman email tercapai. Tunggu beberapa saat sebelum mencoba lagi.',
          over_request_rate_limit: 'Terlalu banyak permintaan. Tunggu beberapa saat sebelum mencoba lagi.',
        };
        const message = path.startsWith('/auth/v1/') && messages[code] ? messages[code]
          : response.status === 429 ? 'Terlalu banyak permintaan. Tunggu beberapa saat sebelum mencoba lagi.'
          : response.status === 401 || response.status === 403 ? 'Sesi atau kredensial ditolak. Periksa akun atau masuk kembali.'
          : 'Permintaan akun gagal. Periksa koneksi atau konfigurasi layanan email.';
        const error = new Error(message);
        error.status = response.status;
        throw error;
      }
      if (!text) return null;
      try { return JSON.parse(text); } catch (_) { throw new Error('Respons server tidak dapat dibaca.'); }
    }

    async function tokenFor(current) {
      if (!current || session !== current) throw new Error('Masuk terlebih dahulu atau akun telah berubah.');
      if (current.expires_at > Math.floor(now() / 1000) + 60) return current.access_token;
      // Sync and tutor may request a token together. Refresh tokens can rotate, so
      // share the same in-flight refresh for this session rather than racing it.
      if (refreshing?.current === current) return refreshing.promise;
      const promise = (async () => {
        const data = await request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: current.refresh_token } });
        if (session !== current) throw new Error('Akun telah berubah.');
        const replacement = parseSession(data);
        if (replacement.user.id !== current.user.id) throw new Error('Sesi akun berubah. Masuk kembali.');
        Object.assign(current, replacement);
        saveSession();
        return current.access_token;
      })();
      refreshing = { current, promise };
      try { return await promise; }
      finally { if (refreshing?.promise === promise) refreshing = null; }
    }
    // The caller must send this only to the same-origin tutor endpoint. Never
    // put the token in a URL, prompt, localStorage, logs or a third-party call.
    function tutorToken() { return tokenFor(session); }

    async function signIn(email, password) {
      if (session) throw new Error('Keluar dari akun saat ini sebelum masuk akun lain.');
      if (authenticating) throw new Error('Permintaan akun sebelumnya masih berlangsung.');
      authenticating = true;
      try {
        const data = await request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: email.trim(), password } });
        session = parseSession(data); pulled = false; saveSession();
      } finally { authenticating = false; }
      setStatus('Berhasil masuk. Menyelaraskan progres…');
      await sync();
      return view();
    }
    async function signUp(email, password) {
      if (session) throw new Error('Keluar dari akun saat ini sebelum mendaftar akun lain.');
      if (authenticating) throw new Error('Permintaan akun sebelumnya masih berlangsung.');
      let signedIn = false;
      authenticating = true;
      try {
        const data = await request('/auth/v1/signup', { method: 'POST', body: { email: email.trim(), password } });
        if (data?.access_token && data?.refresh_token) {
          session = parseSession(data); pulled = false; saveSession(); signedIn = true;
        }
      } finally { authenticating = false; }
      if (signedIn) {
        setStatus('Akun dibuat. Menyelaraskan progres…');
        await sync();
      }
      return { signedIn };
    }
    // Both email requests intentionally use the Auth project's configured Site
    // URL. The email link opens the dedicated HTTPS callback; passwords and
    // tokens are never put in our redirect URL or local storage.
    async function sendAccountEmail(email, action) {
      if (session) throw new Error('Keluar dari akun saat ini terlebih dahulu.');
      if (authenticating) throw new Error('Permintaan akun sebelumnya masih berlangsung.');
      authenticating = true;
      try {
        const path = action === 'recover' ? '/auth/v1/recover' : '/auth/v1/resend';
        const body = action === 'recover' ? { email: email.trim() } : { type: 'signup', email: email.trim() };
        await request(path, { method: 'POST', body });
      } finally { authenticating = false; }
    }
    function recoverPassword(email) { return sendAccountEmail(email, 'recover'); }
    function resendConfirmation(email) { return sendAccountEmail(email, 'resend'); }

    function clearAccountCache(userId) {
      const prefix = `${PREFIX}${userId.toLowerCase()}:`;
      for (const k of [...memory.keys()]) if (k.startsWith(prefix)) memory.delete(k);
      try {
        if (!storage) return false;
        // Collect keys before deleting; removing during indexed iteration would
        // skip entries. Do not touch guest or any other account's data.
        const keys = [];
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          if (k?.startsWith(prefix)) keys.push(k);
        }
        for (const k of keys) storage.removeItem(k);
        for (let i = 0; i < storage.length; i++) if (storage.key(i)?.startsWith(prefix)) return false;
        return true;
      } catch (_) { return false; }
    }

    async function signOut({ clearCache = false } = {}) {
      const previous = session;
      // Invalidate in-flight sync/refresh before deleting cached events. Their
      // completions check identity and cannot write the old account back here.
      session = null; pulled = false; inFlight = null; resyncRequested = false;
      const sessionRemoved = saveSession();
      const cacheRemoved = !clearCache || !previous || clearAccountCache(previous.user.id);
      status = !sessionRemoved ? 'Sesi lokal tidak dapat dihapus sepenuhnya. Hapus data situs di browser.'
        : !cacheRemoved ? 'Cache akun tidak dapat dihapus sepenuhnya. Hapus data situs di browser.'
          : clearCache ? 'Keluar lokal; cache progres akun di tab/browser ini dihapus. Data cloud tetap ada.'
            : 'Mode tamu di perangkat ini. Cache akun tersimpan terpisah.';
      notify();
      let serverRevoked = true;
      if (previous) {
        try { await request('/auth/v1/logout?scope=local', { method: 'POST', token: previous.access_token }); }
        catch (_) { serverRevoked = false; }
      }
      if (!serverRevoked && !session) {
        status += ' Sesi server belum berhasil dicabut.'; notify();
      }
      return { serverRevoked, sessionRemoved, cacheRemoved };
    }

    async function pull(current, token) {
      let last = null;
      for (let page = 0; page < 1000; page++) {
        if (session !== current) return;
        const after = last ? `&event_id=gt.${encodeURIComponent(last)}` : '';
        const path = `/rest/v1/catalog_practice_events?select=user_id,event_id,kind,question_id,correct,day,occurred_at,payload&user_id=eq.${encodeURIComponent(current.user.id)}&order=event_id.asc&limit=${PAGE_SIZE}${after}`;
        const rows = await request(path, { token });
        if (session !== current) return;
        if (!Array.isArray(rows) || rows.some(row => !validRow(row, current.user.id))) throw new Error('Data progres server tidak valid.');
        for (const row of rows) remember(current.user.id, row, true); // server wins an ID collision
        if (rows.length < PAGE_SIZE) return;
        const next = rows[rows.length - 1].event_id;
        if (next === last) throw new Error('Halaman progres server tidak valid.');
        last = next;
      }
      throw new Error('Progres terlalu besar untuk diselaraskan dalam satu sesi.');
    }

    async function sync() {
      if (!session) return;
      if (inFlight) { resyncRequested = true; return inFlight; }
      const current = session;
      inFlight = (async () => {
        let succeeded = false;
        try {
          setStatus('Menyelaraskan progres akun…');
          const token = await tokenFor(current);
          await pull(current, token);
          if (session !== current) return;
          const pending = entries(current.user.id).filter(item => !item.synced).map(item => item.row);
          for (let i = 0; i < pending.length; i += BATCH_SIZE) {
            if (session !== current) return;
            const batch = pending.slice(i, i + BATCH_SIZE);
            await request('/rest/v1/catalog_practice_events?on_conflict=user_id,event_id', {
              method: 'POST', token, body: batch, prefer: 'resolution=ignore-duplicates,return=minimal',
            });
            if (session !== current) return;
            for (const row of batch) remember(current.user.id, row, true);
          }
          await pull(current, token);
          if (session !== current) return;
          pulled = true;
          succeeded = true;
          status = 'Progres akun tersinkron. Latihan contoh bukan nilai resmi.';
        } catch (error) {
          if (session === current) status = error.message || 'Sinkronisasi belum berhasil; coba lagi.';
        } finally {
          if (session === current) {
            inFlight = null; notify();
            const again = succeeded && resyncRequested;
            resyncRequested = false;
            if (again) Promise.resolve().then(() => { if (session === current) sync(); });
          }
        }
      })();
      notify();
      return inFlight;
    }

    function newId() {
      if (typeof random?.randomUUID === 'function') return random.randomUUID();
      if (!random?.getRandomValues) throw new Error('Perangkat tidak dapat membuat ID progres yang aman.');
      const bytes = new Uint8Array(16); random.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
      const s = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
      return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
    }
    function record(questionId, correct, date) {
      if (!session || !knownIds.has(questionId) || typeof correct !== 'boolean' || !P.parseDate(date)) throw new Error('Data latihan tidak valid.');
      const before = view().progress;
      const result = P.recordAttempt(before, questionId, correct, date);
      const row = { user_id: session.user.id, event_id: newId().toLowerCase(), kind: 'attempt', question_id: questionId,
        correct, day: date, occurred_at: new Date(now()).toISOString(), payload: null };
      const saved = remember(session.user.id, row, false);
      status = saved ? 'Ada latihan yang menunggu sinkronisasi.' : 'Progres hanya di memori; jangan tutup halaman sebelum tersinkron.';
      notify();
      return { ...result, progress: view().progress, saved };
    }
    function importGuest(snapshot) {
      if (!session || !pulled || view().imported) throw new Error('Sinkronkan akun terlebih dahulu; impor tamu hanya sekali per akun.');
      const cleaned = P.normalize(snapshot, questionIds);
      if (!Object.keys(cleaned.questions).length && !Object.keys(cleaned.activity).length) throw new Error('Belum ada progres tamu untuk diimpor.');
      if (!importSnapshotFits(cleaned)) throw new Error('Ringkasan progres tamu terlalu besar untuk diimpor. Tidak ada data yang diimpor; progres tamu tetap tersimpan.');
      const row = { user_id: session.user.id, event_id: session.user.id, kind: 'import', question_id: null, correct: null,
        day: null, occurred_at: new Date(now()).toISOString(), payload: cleaned };
      const saved = remember(session.user.id, row, false);
      status = saved ? 'Impor disiapkan; progres tamu asli tetap tersimpan.' : 'Impor hanya di memori sampai tersinkron.';
      notify();
      return saved;
    }
    return { view, signIn, signUp, recoverPassword, resendConfirmation, signOut, sync, record, importGuest, derive, tutorToken };
  }
  return { createClient, SESSION_KEY, PREFIX };
});
