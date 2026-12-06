/* Email-link landing page. No session is installed in the learning app: the
   temporary access token stays in this page's memory and is revoked locally. */
(() => {
  'use strict';
  const title = document.getElementById('title');
  const status = document.getElementById('status');
  const form = document.getElementById('recoveryForm');
  const retry = document.getElementById('retry');
  const save = document.getElementById('savePassword');
  let token = null, kind = '', busy = false;

  // Erase the fragment before making any requests, and never persist tokens or
  // passwords. Query parameters are not used by this implicit-flow callback.
  let fragment = new URLSearchParams(location.hash.slice(1));
  const accessValues = fragment.getAll('access_token');
  const types = fragment.getAll('type');
  const receivedError = fragment.has('error') || fragment.has('error_code');
  // The refresh token is never used; release the parsed fragment immediately.
  fragment = null;
  try { history.replaceState(null, '', location.pathname); }
  catch (_) {
    title.textContent = 'Tautan tidak dapat dibuka dengan aman';
    status.textContent = 'Buka tautan dari email di browser biasa, bukan pratinjau atau aplikasi lain.';
    return;
  }
  // Static hosts may not offer a frame-ancestors header. Refuse to process a
  // token inside a frame as an additional, best-effort clickjacking safeguard.
  if (window.top !== window.self) {
    title.textContent = 'Buka tautan di browser';
    status.textContent = 'Halaman akun tidak dapat digunakan di dalam bingkai aplikasi lain.';
    return;
  }

  function config() {
    try {
      const input = window.CerdasKuSupabaseConfig || {}, url = new URL(input.url);
      if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) ||
          url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash ||
          !/^sb_publishable_[A-Za-z0-9_-]{1,256}$/.test(input.publishableKey || '')) return null;
      return { url: url.origin, key: input.publishableKey };
    } catch (_) { return null; }
  }
  const project = config();
  if (!project) {
    title.textContent = 'Layanan akun belum dikonfigurasi';
    status.textContent = 'Hubungi pengelola untuk menyiapkan halaman pemulihan dan proyek Auth yang sama.';
    return;
  }
  if (receivedError || accessValues.length !== 1 || types.length !== 1 ||
      !['signup', 'recovery'].includes(types[0]) || accessValues[0].length > 8192 ||
      !/^(?:[A-Za-z0-9_-]+\.){2}[A-Za-z0-9_-]+$/.test(accessValues[0])) {
    title.textContent = 'Tautan tidak berlaku';
    status.textContent = 'Tautan mungkin kedaluwarsa atau sudah digunakan. Minta tautan baru dari menu Akun.';
    return;
  }
  kind = types[0]; token = accessValues[0];

  async function request(path, method, currentToken, body) {
    return fetch(`${project.url}${path}`, {
      method, redirect: 'error', credentials: 'omit', cache: 'no-store',
      headers: { apikey: project.key, Authorization: `Bearer ${currentToken}`, Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
  async function revoke(currentToken) {
    try { return (await request('/auth/v1/logout?scope=local', 'POST', currentToken)).ok; }
    catch (_) { return false; }
  }
  async function verify() {
    if (!token || busy) return;
    busy = true; retry.hidden = true;
    title.textContent = 'Memeriksa tautan…'; status.textContent = 'Mohon tunggu sebentar.';
    try {
      const result = await request('/auth/v1/user', 'GET', token);
      if (result.status === 401 || result.status === 403) {
        token = null; title.textContent = 'Tautan tidak berlaku';
        status.textContent = 'Tautan mungkin kedaluwarsa atau sudah digunakan. Minta tautan baru dari menu Akun.';
      } else if (!result.ok) {
        title.textContent = 'Belum dapat memeriksa tautan';
        status.textContent = 'Periksa koneksi dan coba lagi. Jangan bagikan tautan ini.';
        retry.hidden = false;
      } else {
        const user = await result.json();
        if (!user || typeof user.id !== 'string') throw new Error('Invalid response');
        if (kind === 'recovery') {
          title.textContent = 'Buat kata sandi baru';
          status.textContent = 'Tautan diterima. Buat kata sandi baru untuk akun ini.';
          form.hidden = false; document.getElementById('newPassword').focus();
        } else {
          const confirmed = !!user.email_confirmed_at;
          const previous = token; token = null;
          const revoked = await revoke(previous);
          title.textContent = confirmed ? 'Email berhasil diverifikasi' : 'Verifikasi belum dapat dipastikan';
          status.textContent = confirmed
            ? 'Kembali ke aplikasi atau ruang belajar dan masuk dengan email serta kata sandi.'
            : 'Minta tautan verifikasi baru dari menu Akun atau hubungi pengelola.';
          if (!revoked) status.textContent += ' Sesi sementara mungkin belum tercabut; tutup browser pada perangkat bersama.';
        }
      }
    } catch (_) {
      title.textContent = 'Belum dapat memeriksa tautan';
      status.textContent = 'Periksa koneksi dan coba lagi. Jangan bagikan tautan ini.';
      retry.hidden = false;
    } finally { busy = false; }
  }

  document.querySelectorAll('.visibility').forEach(button => {
    button.addEventListener('click', () => {
      const input = button.parentElement.querySelector('input');
      const show = input.type === 'password'; input.type = show ? 'text' : 'password';
      button.textContent = show ? 'Sembunyikan' : 'Tampilkan';
      const name = input.id === 'newPassword' ? 'kata sandi baru' : 'ulangi kata sandi';
      button.setAttribute('aria-label', `${show ? 'Sembunyikan' : 'Tampilkan'} ${name}`);
      button.setAttribute('aria-pressed', String(show));
    });
  });
  retry.addEventListener('click', verify);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!token || busy) return;
    const password = form.elements.password.value, confirmation = form.elements.confirmation.value;
    if (password.length < 8 || password.length > 128) { status.textContent = 'Kata sandi baru harus 8–128 karakter.'; return; }
    if (password !== confirmation) { status.textContent = 'Kedua kata sandi belum sama. Periksa kembali.'; return; }
    busy = true; save.disabled = true; status.textContent = 'Menyimpan kata sandi…';
    try {
      const result = await request('/auth/v1/user', 'PUT', token, { password });
      if (result.status === 401 || result.status === 403) {
        token = null; form.reset(); form.hidden = true; title.textContent = 'Tautan tidak berlaku';
        status.textContent = 'Tautan mungkin kedaluwarsa. Minta tautan baru dari menu Akun.';
      } else if (!result.ok) {
        let code = '';
        try {
          const data = await result.json();
          code = typeof data.error_code === 'string' ? data.error_code : typeof data.code === 'string' ? data.code : '';
        } catch (_) { /* generic failure */ }
        status.textContent = code === 'weak_password' || code === 'same_password'
          ? 'Kata sandi tidak diterima. Pilih kata sandi baru yang berbeda dan lebih kuat.'
          : result.status === 429 ? 'Terlalu banyak permintaan. Tunggu beberapa saat dan coba lagi.'
            : 'Kata sandi belum dapat disimpan. Periksa koneksi atau hubungi pengelola.';
      } else {
        const previous = token; token = null; form.reset(); form.hidden = true;
        const revoked = await revoke(previous);
        title.textContent = 'Kata sandi berhasil diperbarui';
        status.textContent = 'Kembali ke aplikasi atau ruang belajar, lalu masuk dengan kata sandi baru.';
        if (!revoked) status.textContent += ' Sesi sementara mungkin belum tercabut; tutup browser pada perangkat bersama.';
      }
    } catch (_) {
      status.textContent = 'Tidak dapat memastikan perubahan. Periksa koneksi dan coba masuk sebelum meminta tautan baru.';
    } finally { busy = false; save.disabled = false; }
  });
  verify();
})();
