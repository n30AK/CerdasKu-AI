/* Step links are authored with the question; no automatic pedagogical pairings or synthetic speech. */
(function (root) {
  'use strict';

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
  const recordings = new Map();
  const timers = new Map();
  const limitBytes = 25 * 1024 * 1024;
  const recordingKey = (id, side) => JSON.stringify([id, side]);
  const reducedMotion = () => !!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function validLinks(item, general, quick) {
    const validIndices = (list, steps) => Array.isArray(list) && list.length > 0
      && new Set(list).size === list.length && list.every(n => Number.isInteger(n) && n >= 0 && n < steps.length);
    return Array.isArray(item.comparison) ? item.comparison.filter(link => link &&
      validIndices(link.general, general) && validIndices(link.quick, quick) &&
      typeof link.how === 'string' && link.how.trim() && typeof link.why === 'string' && link.why.trim()) : [];
  }

  function stepsHtml(steps) {
    return `<ol class="compare-steps">${steps.map((step, index) => `<li class="compare-step"><span class="compare-number" aria-hidden="true">${index + 1}</span><span class="compare-step-text">${esc(step)}</span></li>`).join('')}</ol>`;
  }

  function audioHtml(id, side) {
    const entry = recordings.get(recordingKey(id, side));
    const label = side === 'general' ? 'umum' : 'cepat';
    return `<div class="compare-audio"><div class="compare-audio-top"><label class="compare-upload">Pilih rekaman ${label}<input type="file" accept="audio/*" data-human-audio="${side}" data-question-id="${esc(id)}" aria-label="Pilih rekaman manusia untuk cara ${label}"></label><button type="button" class="compare-remove" data-audio-remove="${side}" data-question-id="${esc(id)}" ${entry ? '' : 'hidden'}>Hapus</button></div><small class="compare-audio-status" aria-live="polite">${entry ? 'Berkas dipilih; tersedia selama halaman ini terbuka.' : 'Belum tersedia.'}</small><audio data-human-player="${side}" aria-label="Rekaman cara ${label}" controls preload="metadata" ${entry ? `src="${esc(entry.url)}"` : 'hidden'}></audio></div>`;
  }

  function render(item, { generalTitle = 'Penyelesaian teori umum', quickTitle = 'Trik penyelesaian cepat', scope = 'soal' } = {}) {
    const general = Array.isArray(item.general) ? item.general : [];
    const quick = Array.isArray(item.quick) ? item.quick : [];
    const links = validLinks(item, general, quick);
    const answer = item.answerText || '';
    const stageCount = 1 + general.length + quick.length + Math.max(1, links.length) + 1;
    const motionOff = reducedMotion();
    return `<section class="comparison" data-compare-id="${esc(item.id)}" data-links="${esc(JSON.stringify(links))}" data-stage="0" data-scope="${scope === 'materi' ? 'materi' : 'soal'}" aria-label="Perbandingan dua cara"><div class="compare-heading"><div><span class="compare-kicker">PAHAMI DUA CARA</span><h3>Bandingkan langkahnya</h3><p>Langkah kiri dan kanan berasal dari ${scope === 'materi' ? 'materi' : 'soal'} yang sama.</p></div><span class="compare-count">1 / ${stageCount}</span></div><div class="compare-grid"><section class="compare-panel compare-general"><div class="compare-panel-label">01 · CARA UMUM</div><h4>${esc(generalTitle)}</h4>${stepsHtml(general)}</section><section class="compare-panel compare-quick"><div class="compare-panel-label">02 · CARA CEPAT</div><h4>${esc(quickTitle)}</h4>${stepsHtml(quick)}<p class="compare-condition"><b>Batas berlaku:</b> <span class="compare-condition-text">${esc(item.quickCondition)}</span></p></section></div><div class="compare-link"><svg viewBox="0 0 320 54" aria-hidden="true"><path class="compare-arrow" d="M12 27 H125 M195 27 H308 M116 19 L125 27 L116 35 M204 19 L195 27 L204 35"/><circle class="compare-ring" cx="160" cy="27" r="23"/><path class="compare-symbol" d="M150 27 H170 M150 27 L155 22 M150 27 L155 32 M170 27 L165 22 M170 27 L165 32"/></svg><span>${answer ? `Kunci untuk diperiksa: <b class="compare-answer">${esc(answer)}</b>` : 'Hubungkan konsep dan batas berlaku'}</span></div><div class="compare-caption" role="status" aria-live="polite"><strong class="compare-stage-title">Mulai dari ${scope === 'materi' ? 'materi' : 'soal'}</strong><span class="compare-stage-body">Ikuti kedua cara, lalu perhatikan hubungan dan batas berlakunya.</span></div><div class="compare-controls"><button type="button" data-compare-action="previous" aria-label="Langkah sebelumnya" disabled>← Kembali</button><button type="button" class="compare-play" data-compare-action="play" ${motionOff ? 'disabled' : ''}>▶ Putar animasi</button><button type="button" data-compare-action="next" aria-label="Langkah berikutnya">Lanjut →</button></div><p class="compare-motion-note">${motionOff ? 'Gerak dikurangi aktif. Gunakan Kembali dan Lanjut untuk mengikuti langkah.' : 'Putar, jeda, atau pindah langkah secara manual.'}</p><div class="compare-recordings"><div class="compare-recordings-heading"><span aria-hidden="true">🎧</span><div><h4>Rekaman suara manusia</h4><p>Belum ada rekaman bawaan. Pilih rekaman manusia untuk setiap cara; tidak ada suara sintetis pengganti.</p></div></div>${audioHtml(item.id, 'general')}${audioHtml(item.id, 'quick')}<small>Berkas tetap di perangkat selama halaman terbuka, tidak diunggah atau disinkronkan dengan animasi.</small></div><small class="compare-footnote">Hubungan langkah adalah draf pembelajaran dan tetap perlu ditinjau guru.</small></section>`;
  }

  function stageInfo(el) {
    const general = [...el.querySelectorAll('.compare-general .compare-step')];
    const quick = [...el.querySelectorAll('.compare-quick .compare-step')];
    const links = JSON.parse(el.dataset.links || '[]');
    const stages = [{ title: `Mulai dari ${el.dataset.scope === 'materi' ? 'materi' : 'soal'}`, body: 'Ikuti kedua cara, lalu perhatikan hubungan dan batas berlakunya.', general: [], quick: [] }];
    general.forEach((step, index) => stages.push({ title: `Cara umum · langkah ${index + 1}`, body: step.querySelector('.compare-step-text').textContent, general: [index], quick: [] }));
    quick.forEach((step, index) => stages.push({ title: `Cara cepat · langkah ${index + 1}`, body: step.querySelector('.compare-step-text').textContent, general: [], quick: [index] }));
    if (links.length) links.forEach((link, index) => stages.push({
      title: `Hubungan kedua cara · ${index + 1}/${links.length}`,
      body: `Bagaimana: ${link.how} Mengapa: ${link.why}`,
      general: link.general, quick: link.quick, linked: true,
    }));
    else stages.push({ title: 'Hubungan langkah belum tersedia', body: 'Belum ada pemetaan khusus untuk soal atau materi ini. Bandingkan langkah dan tanyakan kepada guru.', general: [], quick: [] });
    const condition = el.querySelector('.compare-condition-text').textContent.trim();
    const answer = el.querySelector('.compare-answer')?.textContent.trim();
    stages.push({ title: 'Periksa batas berlaku', body: `${condition}${answer ? ` Kunci untuk diperiksa: ${answer}.` : ''}`, general: [], quick: [] });
    return { stages, general, quick };
  }

  function update(el, index) {
    const { stages, general, quick } = stageInfo(el);
    const selected = Math.max(0, Math.min(stages.length - 1, index));
    const stage = stages[selected];
    el.dataset.stage = String(selected);
    general.forEach((step, i) => step.classList.toggle('compare-step-active', stage.general.includes(i)));
    quick.forEach((step, i) => step.classList.toggle('compare-step-active', stage.quick.includes(i)));
    el.querySelector('.compare-general').classList.toggle('compare-panel-active', stage.general.length > 0);
    el.querySelector('.compare-quick').classList.toggle('compare-panel-active', stage.quick.length > 0);
    el.querySelector('.compare-link').classList.toggle('compare-link-active', !!stage.linked);
    el.querySelector('.compare-stage-title').textContent = stage.title;
    el.querySelector('.compare-stage-body').textContent = stage.body;
    el.querySelector('.compare-count').textContent = `${selected + 1} / ${stages.length}`;
    el.querySelector('[data-compare-action="previous"]').disabled = selected === 0;
    el.querySelector('[data-compare-action="next"]').disabled = selected === stages.length - 1;
    const play = el.querySelector('[data-compare-action="play"]');
    play.disabled = reducedMotion();
    play.textContent = timers.has(el) ? 'Ⅱ Jeda animasi' : (selected === stages.length - 1 ? '↻ Putar ulang' : '▶ Putar animasi');
  }

  function stop(el) {
    const timer = timers.get(el);
    if (timer !== undefined) root.clearInterval(timer);
    timers.delete(el);
    if (el.isConnected) update(el, Number(el.dataset.stage) || 0);
  }

  function clearRecording(button) {
    const side = button.dataset.audioRemove;
    const key = recordingKey(button.dataset.questionId, side);
    const entry = recordings.get(key);
    if (!entry) return;
    const box = button.closest('.compare-audio');
    const audio = box.querySelector('audio');
    if (!audio.paused) audio.pause();
    audio.removeAttribute('src');
    audio.hidden = true;
    root.URL.revokeObjectURL(entry.url);
    recordings.delete(key);
    box.querySelector('.compare-audio-status').textContent = 'Belum tersedia.';
    button.hidden = true;
    box.querySelector('input').value = '';
    box.querySelector('input').focus();
  }

  function handleClick(event) {
    const remove = event.target.closest('button[data-audio-remove]');
    if (remove) { clearRecording(remove); return; }
    const button = event.target.closest('button[data-compare-action]');
    const el = button?.closest('.comparison');
    if (!el || button.disabled) return;
    const index = Number(el.dataset.stage) || 0;
    const last = stageInfo(el).stages.length - 1;
    if (button.dataset.compareAction === 'previous') { stop(el); update(el, index - 1); }
    if (button.dataset.compareAction === 'next') { stop(el); update(el, index + 1); }
    if (button.dataset.compareAction === 'play') {
      if (timers.has(el)) { stop(el); return; }
      if (reducedMotion()) { update(el, index); return; }
      // Only one comparison plays at once, even when several question cards are open.
      for (const other of [...timers.keys()]) stop(other);
      if (index >= last) update(el, 0);
      const timer = root.setInterval(() => {
        if (!el.isConnected || reducedMotion()) { stop(el); return; }
        const next = (Number(el.dataset.stage) || 0) + 1;
        update(el, next);
        if (next >= stageInfo(el).stages.length - 1) stop(el);
      }, 6000);
      timers.set(el, timer);
      update(el, Number(el.dataset.stage) || 0);
    }
  }

  function handleChange(event) {
    const input = event.target.closest('input[data-human-audio]');
    if (!input) return;
    const side = input.dataset.humanAudio;
    if (!['general', 'quick'].includes(side)) return;
    const file = input.files?.[0];
    if (!file) return;
    const box = input.closest('.compare-audio');
    const status = box.querySelector('.compare-audio-status');
    const allowed = file.type.startsWith('audio/') || (!file.type && /\.(mp3|wav|ogg|opus|m4a|aac|flac)$/i.test(file.name));
    if (!allowed || !file.size || file.size > limitBytes || typeof root.URL.createObjectURL !== 'function') {
      status.textContent = 'Pilih berkas audio yang valid (maksimum 25 MB).';
      input.value = '';
      return;
    }
    let url;
    try { url = root.URL.createObjectURL(file); } catch (_) {
      status.textContent = 'Berkas tidak dapat dibuka di browser ini.';
      input.value = '';
      return;
    }
    const key = recordingKey(input.dataset.questionId, side);
    const previous = recordings.get(key);
    const audio = box.querySelector('audio');
    if (!audio.paused) audio.pause();
    if (previous) root.URL.revokeObjectURL(previous.url);
    recordings.set(key, { url });
    audio.src = url;
    audio.hidden = false;
    box.querySelector('[data-audio-remove]').hidden = false;
    status.textContent = 'Berkas dipilih; tersedia selama halaman ini terbuka.';
  }

  function pauseOtherAudio(event) {
    const audio = event.target;
    if (!audio.matches?.('audio[data-human-player]')) return;
    root.document.querySelectorAll('audio[data-human-player]').forEach(other => {
      if (other !== audio && !other.paused) other.pause();
    });
  }

  function audioError(event) {
    const audio = event.target;
    if (audio.matches?.('audio[data-human-player]') && audio.getAttribute('src')) {
      audio.closest('.compare-audio').querySelector('.compare-audio-status').textContent = 'Berkas tidak dapat diputar. Coba format audio lain.';
    }
  }

  function closeDetails(event) {
    const details = event.target;
    if (details.tagName !== 'DETAILS' || details.open) return;
    details.querySelectorAll('.comparison').forEach(el => stop(el));
    details.querySelectorAll('audio[data-human-player]').forEach(audio => { if (!audio.paused) audio.pause(); });
  }

  function stopAll() {
    for (const el of [...timers.keys()]) stop(el);
    root.document.querySelectorAll('audio[data-human-player]').forEach(audio => { if (!audio.paused) audio.pause(); });
  }

  function dispose() {
    stopAll();
    for (const entry of recordings.values()) root.URL.revokeObjectURL(entry.url);
    recordings.clear();
  }

  root.addEventListener('pagehide', event => { if (event.persisted) stopAll(); else dispose(); });
  root.CerdasKuComparison = { render, handleClick, handleChange, pauseOtherAudio, audioError, closeDetails, stopAll, dispose };
})(window);
