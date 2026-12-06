/* Optional same-origin editorial pilot feed; render server content as text, never HTML. */
(function (root) {
  'use strict';
  function httpsUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
    } catch (_) { return null; }
  }
  function text(tag, value, className) {
    const node = document.createElement(tag);
    node.textContent = String(value ?? '');
    if (className) node.className = className;
    return node;
  }
  async function load(container) {
    if (!container) return;
    const status = container.querySelector('[data-studio-status]');
    if (!status) return;
    if (!['http:', 'https:'].includes(root.location.protocol) || typeof root.fetch !== 'function') {
      status.textContent = 'Feed Studio pilot tidak tersedia saat halaman dibuka langsung. Katalog contoh tetap dapat dibaca.';
      return;
    }
    try {
      const response = await root.fetch('../published/materials', {method:'GET', cache:'no-store', credentials:'omit', redirect:'error'});
      if (!response.ok) throw new Error('unavailable');
      const data = await response.json();
      if (!container.isConnected) return;
      if (!data.enabled) {
        status.textContent = 'Feed Studio pilot belum diaktifkan. Permintaan ini tidak menyertakan akun atau progres.';
        return;
      }
      if (!Array.isArray(data.materials)) throw new Error('invalid response');
      const materials = data.materials.slice(0,100).filter(item => item && typeof item.title === 'string' && typeof item.body === 'string');
      if (!materials.length) {
        status.textContent = 'Belum ada materi yang diterbitkan di server pilot ini.';
        return;
      }
      status.textContent = `${materials.length} materi dari server pilot ini. Diterbitkan melalui keputusan manusia; isi tetap perlu ditelaah secara berkala.`;
      const list = container.querySelector('[data-studio-list]');
      for (const item of materials) {
        const card = document.createElement('details'); card.className = 'soft-card studio-material';
        const summary = document.createElement('summary');
        summary.append(text('strong', item.title.slice(0,180)), text('span', `${String(item.subject || '').slice(0,80)} · ${String(item.level || '').slice(0,80)} · Versi ${Number.isInteger(item.revision) ? item.revision : '—'}`));
        card.append(summary, text('p', item.body.slice(0,8000), 'studio-material-body'));
        card.append(text('p', `Sumber: ${String(item.source_name || 'Tidak dicantumkan').slice(0,200)}. Hak pakai: ${String(item.rights || 'Perlu diperiksa').slice(0,500)}`, 'studio-material-source'));
        const url = httpsUrl(item.source_url);
        if (url) {
          const link = text('a', 'Lihat sumber ↗'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; card.append(link);
        }
        list.append(card);
      }
    } catch (_) {
      if (container.isConnected) status.textContent = 'Feed Studio belum dapat dimuat. Katalog contoh tetap tersedia.';
    }
  }
  root.CerdasKuStudioFeed = Object.freeze({load});
})(window);
