/* Relationships, spoken scripts and optional recording cues belong to the exact item. */
(function (root) {
  'use strict';

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
  const recordings = new Map();
  const timers = new Map();
  const limitBytes = 25 * 1024 * 1024;
  const audioPath = /^human-audio\/[a-z0-9][a-z0-9._-]{0,100}\.(?:mp3|wav|ogg|m4a|aac|flac)$/i;
  const recordingKey = (id, side) => JSON.stringify([id, side]);
  const reducedMotion = () => !!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let speechSession = null;

  // Do not silently substitute an English voice for an unavailable Indonesian one.
  function speechSupported() {
    return typeof root.SpeechSynthesisUtterance === 'function' && !!root.speechSynthesis &&
      ['getVoices', 'speak', 'pause', 'resume', 'cancel'].every(key => typeof root.speechSynthesis[key] === 'function');
  }
  function indonesianVoice() {
    if (!speechSupported()) return null;
    try {
      const voices = root.speechSynthesis.getVoices().filter(voice => /^(id|in)(-|$)/i.test(voice.lang || ''));
      return voices.find(voice => voice.localService) || voices[0] || null;
    } catch (_) { return null; }
  }
  function initialSpeechStatus(links) {
    if (!links.length) return 'Hubungan khusus belum tersedia, jadi belum ada narasi asal trik untuk dibacakan.';
    if (!speechSupported()) return 'Browser ini belum mendukung text-to-speech. Penjelasan teks tetap tersedia.';
    if (!indonesianVoice()) return 'Suara Bahasa Indonesia belum tersedia. Aktifkan atau pasang suara Indonesia di perangkat/browser, lalu coba lagi.';
    return 'Siap dibacakan dengan suara sintetis Bahasa Indonesia.';
  }
  const spokenLink = link => typeof link.speech === 'string' && link.speech.trim() && link.speech.length <= 2000
    ? link.speech.trim() : `${link.how} ${link.why}`;

  function validLinks(item, general, quick) {
    const validIndices = (list, steps) => Array.isArray(list) && list.length > 0
      && new Set(list).size === list.length && list.every(n => Number.isInteger(n) && n >= 0 && n < steps.length);
    return Array.isArray(item.comparison) ? item.comparison.filter(link => link &&
      validIndices(link.general, general) && validIndices(link.quick, quick) &&
      typeof link.how === 'string' && link.how.trim() && typeof link.why === 'string' && link.why.trim()) : [];
  }

  // Stage references, unlike display positions, remain meaningful if the methods have different lengths.
  function stageForCue(cue, generalCount, quickCount, linkCount) {
    if (!cue || typeof cue !== 'object') return null;
    if (cue.stage === 'intro' && cue.index === undefined) return 0;
    if (cue.stage === 'condition' && cue.index === undefined) return 1 + generalCount + quickCount + Math.max(1, linkCount);
    if (!Number.isInteger(cue.index) || cue.index < 0) return null;
    if (cue.stage === 'general' && cue.index < generalCount) return 1 + cue.index;
    if (cue.stage === 'quick' && cue.index < quickCount) return 1 + generalCount + cue.index;
    if (cue.stage === 'link' && cue.index < linkCount) return 1 + generalCount + quickCount + cue.index;
    return null;
  }

  function usableCues(cues, durationMs, item, general, quick, links) {
    if (!Array.isArray(cues) || !Number.isSafeInteger(durationMs) || durationMs <= 0 ||
        (Array.isArray(item.comparison) && item.comparison.length !== links.length)) return [];
    let previous = -1;
    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i];
      if (!cue || !Number.isSafeInteger(cue.atMs) || cue.atMs < 0 || cue.atMs <= previous ||
          cue.atMs >= durationMs || (i === 0 && cue.atMs !== 0) ||
          stageForCue(cue, general.length, quick.length, links.length) === null) return [];
      previous = cue.atMs;
    }
    return cues;
  }

  // The manifest is generated only after file, rights metadata, review and revision checks.
  // These defensive checks do not prove a voice is human or that a licence is valid.
  function bundledRecording(item, side, general, quick, links) {
    const rows = root.CerdasKuHumanAudio?.recordings;
    const recording = Array.isArray(rows) ? rows.find(row => row?.itemId === item.id && row.side === side) : null;
    if (!recording || recording.voiceOrigin !== 'human' || recording.review?.status !== 'verified' ||
        typeof recording.narrator !== 'string' || !recording.narrator.trim() ||
        typeof recording.transcript !== 'string' || !recording.transcript.trim() ||
        typeof recording.license !== 'string' || !recording.license.trim() ||
        typeof recording.rights !== 'string' || !recording.rights.trim() ||
        typeof recording.review.reviewer !== 'string' || !recording.review.reviewer.trim() ||
        typeof recording.file !== 'string' || !audioPath.test(recording.file) || recording.file.includes('..') ||
        !Number.isSafeInteger(recording.durationMs) || recording.durationMs <= 0 || recording.durationMs > 30 * 60 * 1000) return null;
    return { ...recording, cues: usableCues(recording.cues, recording.durationMs, item, general, quick, links) };
  }

  function stepsHtml(steps) {
    return `<ol class="compare-steps">${steps.map((step, index) => `<li class="compare-step"><span class="compare-number" aria-hidden="true">${index + 1}</span><span class="compare-step-text">${esc(step)}</span></li>`).join('')}</ol>`;
  }

  function audioHtml(item, side, general, quick, links) {
    const local = recordings.get(recordingKey(item.id, side));
    const bundle = bundledRecording(item, side, general, quick, links);
    const label = side === 'general' ? 'umum' : 'cepat';
    const bundleSrc = bundle ? `../content/${bundle.file}` : '';
    const src = local?.url || bundleSrc;
    const source = local ? 'local' : bundle ? 'bundled' : '';
    const status = local ? 'Berkas dipilih; tersedia selama halaman ini terbuka.'
      : bundle ? `Rekaman bawaan · ${bundle.narrator}.` : 'Belum tersedia.';
    const syncNote = local ? 'Rekaman pilihan tidak memiliki penanda waktu; ikuti langkah secara manual.'
      : bundle?.cues.length ? 'Penanda mengikuti rekaman saat diputar; jika gerak dikurangi, gunakan langkah manual.'
        : bundle ? 'Belum ada penanda waktu; ikuti langkah secara manual.' : '';
    return `<div class="compare-audio"><div class="compare-audio-top"><label class="compare-upload">Pilih rekaman ${label}<input type="file" accept="audio/*" data-human-audio="${side}" data-question-id="${esc(item.id)}" aria-label="Pilih rekaman manusia untuk cara ${label}"></label><button type="button" class="compare-remove" data-audio-remove="${side}" data-question-id="${esc(item.id)}" ${local ? '' : 'hidden'}>Hapus pilihan</button></div><small class="compare-audio-status" aria-live="polite">${esc(status)}</small><audio data-human-player="${side}" data-source="${source}" data-bundled-src="${esc(bundleSrc)}" data-cues="${esc(JSON.stringify(bundle?.cues || []))}" data-duration-ms="${bundle?.durationMs || ''}" aria-label="Rekaman cara ${label}" controls preload="none" ${src ? `src="${esc(src)}"` : 'hidden'}></audio><small class="compare-sync-note">${esc(syncNote)}</small>${bundle ? `<details class="compare-transcript" ${local ? 'hidden' : ''}><summary>Transkrip dan kredit</summary><p>${esc(bundle.transcript)}</p><small>Narator: ${esc(bundle.narrator)} · Lisensi: ${esc(bundle.license)}</small></details>` : ''}</div>`;
  }

  function explanationHtml(links, detailed) {
    if (!links.length) return `<section class="compare-derivation"><h4>Asal trik belum tersedia</h4><p>Belum ada hubungan khusus yang ditulis untuk soal atau materi ini. Bandingkan kedua cara dan tanyakan kepada guru.</p></section>`;
    return `<section class="compare-derivation"><h4>${detailed ? 'Asal trik, langkah demi langkah' : 'Ringkasan hubungan kedua cara'}</h4><p>${detailed ? 'Ikuti alasan dari langkah umum hingga cara cepat.' : 'Uraian mendalam untuk soal ini belum ditulis; berikut hubungan singkat yang tersedia.'}</p><ol>${links.map(link => `<li class="compare-derivation-step"><b>Bagaimana:</b> ${esc(link.how)} <b>Mengapa:</b> ${esc(link.why)}</li>`).join('')}</ol></section>`;
  }

  function speechHtml(links, condition, detailed, answer) {
    const disabled = !links.length || !speechSupported();
    return `<section class="compare-tts" aria-label="Penjelasan suara sintetis"><div class="compare-tts-heading"><span aria-hidden="true">🔊</span><div><h4>Dengarkan asal trik · TTS</h4><p>${!links.length ? 'Narasi belum tersedia karena hubungan khusus belum ditulis.' : detailed ? 'Narasi mengikuti penurunan yang ditulis untuk soal ini.' : 'Narasi membacakan ringkasan hubungan yang tersedia, bukan penurunan lengkap.'}</p></div></div><div class="compare-tts-controls"><button type="button" data-tts-action="play" ${disabled ? 'disabled' : ''}>▶ Dengarkan</button><button type="button" data-tts-action="pause" disabled>Ⅱ Jeda</button><button type="button" data-tts-action="stop" disabled>■ Hentikan</button></div><p class="compare-tts-status" role="status" aria-live="polite">${esc(initialSpeechStatus(links))}</p><small>Suara bergantung pada browser/perangkat; pembacaan simbol dapat berbeda. Teks tetap dapat dibaca tanpa suara.</small>${links.length ? `<details class="compare-tts-transcript"><summary>Teks narasi</summary><ol>${links.map(link => `<li>${esc(spokenLink(link))}</li>`).join('')}</ol><p>Batas berlaku: ${esc(condition)}${answer ? ` Kunci untuk diperiksa: ${esc(answer)}.` : ''}</p></details>` : ''}</section>`;
  }

  function render(item, { generalTitle = 'Penyelesaian teori umum', quickTitle = 'Trik penyelesaian cepat', scope = 'soal' } = {}) {
    const general = Array.isArray(item.general) ? item.general : [];
    const quick = Array.isArray(item.quick) ? item.quick : [];
    const links = validLinks(item, general, quick);
    const answer = item.answerText || '';
    const conditionSpeech = typeof item.conditionSpeech === 'string' && item.conditionSpeech.trim() && item.conditionSpeech.length <= 2000
      ? item.conditionSpeech.trim() : item.quickCondition;
    const stageCount = 1 + general.length + quick.length + Math.max(1, links.length) + 1;
    const motionOff = reducedMotion();
    const hasBundle = ['general', 'quick'].some(side => bundledRecording(item, side, general, quick, links));
    const detailed = item.comparisonDepth === 'detailed' && links.length >= 2 &&
      links.length === item.comparison?.length && links.every(link => typeof link.speech === 'string' && link.speech.trim() && link.speech.length <= 2000);
    return `<section class="comparison" data-compare-id="${esc(item.id)}" data-links="${esc(JSON.stringify(links))}" data-speech-condition="${esc(conditionSpeech)}" data-stage="0" data-scope="${scope === 'materi' ? 'materi' : 'soal'}" aria-label="Perbandingan dua cara">
      <div class="compare-heading"><div><span class="compare-kicker">PAHAMI DUA CARA</span><h3>Bandingkan langkahnya</h3><p>Langkah kiri dan kanan berasal dari ${scope === 'materi' ? 'materi' : 'soal'} yang sama.</p></div><span class="compare-count">1 / ${stageCount}</span></div>
      <div class="compare-grid"><section class="compare-panel compare-general"><div class="compare-panel-label">01 · CARA UMUM</div><h4>${esc(generalTitle)}</h4>${stepsHtml(general)}</section><section class="compare-panel compare-quick"><div class="compare-panel-label">02 · CARA CEPAT</div><h4>${esc(quickTitle)}</h4>${stepsHtml(quick)}<p class="compare-condition"><b>Batas berlaku:</b> <span class="compare-condition-text">${esc(item.quickCondition)}</span></p></section></div>
      <div class="compare-link"><svg viewBox="0 0 320 54" aria-hidden="true"><path class="compare-arrow" d="M12 27 H125 M195 27 H308 M116 19 L125 27 L116 35 M204 19 L195 27 L204 35"/><circle class="compare-ring" cx="160" cy="27" r="23"/><path class="compare-symbol" d="M150 27 H170 M150 27 L155 22 M150 27 L155 32 M170 27 L165 22 M170 27 L165 32"/></svg><span>${answer ? `Kunci untuk diperiksa: <b class="compare-answer">${esc(answer)}</b>` : 'Hubungkan konsep dan batas berlaku'}</span></div>
      ${speechHtml(links, conditionSpeech, detailed, answer)}${explanationHtml(links, detailed)}
      <div class="compare-caption" role="status" aria-live="polite"><strong class="compare-stage-title">Mulai dari ${scope === 'materi' ? 'materi' : 'soal'}</strong><span class="compare-stage-body">Ikuti kedua cara, lalu perhatikan hubungan dan batas berlakunya.</span></div>
      <div class="compare-controls"><button type="button" data-compare-action="previous" aria-label="Langkah sebelumnya" disabled>← Kembali</button><button type="button" class="compare-play" data-compare-action="play" ${motionOff ? 'disabled' : ''}>▶ Putar animasi</button><button type="button" data-compare-action="next" aria-label="Langkah berikutnya">Lanjut →</button></div><p class="compare-motion-note">${motionOff ? 'Gerak dikurangi aktif. Gunakan Kembali dan Lanjut untuk mengikuti langkah.' : 'Putar, jeda, atau pindah langkah secara manual.'}</p>
      <details class="compare-recordings"><summary>Rekaman tambahan (opsional)</summary><div class="compare-recordings-content"><div class="compare-recordings-heading"><span aria-hidden="true">🎧</span><div><h4>Rekaman yang disediakan sendiri</h4><p>${hasBundle ? 'Dengarkan rekaman bawaan atau pilih berkas sendiri untuk tiap cara.' : 'Belum ada rekaman bawaan. TTS di atas tidak memerlukan rekaman.'}</p></div></div>${audioHtml(item, 'general', general, quick, links)}${audioHtml(item, 'quick', general, quick, links)}<small>Berkas pilihan tetap di perangkat selama halaman terbuka dan tidak diunggah. Penanda waktu hanya tersedia untuk rekaman bawaan yang memilikinya.</small></div></details>
      <small class="compare-footnote">Hubungan langkah adalah draf pembelajaran dan tetap perlu ditinjau guru.</small></section>`;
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
      general: link.general, quick: link.quick, linked: true, linkIndex: index,
    }));
    else stages.push({ title: 'Hubungan langkah belum tersedia', body: 'Belum ada pemetaan khusus untuk soal atau materi ini. Bandingkan langkah dan tanyakan kepada guru.', general: [], quick: [] });
    const condition = el.querySelector('.compare-condition-text').textContent.trim();
    const answer = el.querySelector('.compare-answer')?.textContent.trim();
    stages.push({ title: 'Periksa batas berlaku', body: `${condition}${answer ? ` Kunci untuk diperiksa: ${answer}.` : ''}`, general: [], quick: [] });
    return { stages, general, quick, links };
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
    el.querySelectorAll('.compare-derivation-step').forEach((step, i) => step.classList.toggle('compare-derivation-active', stage.linkIndex === i));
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

  function setSpeechControls(el, status) {
    if (!el?.isConnected) return;
    const active = speechSession?.el === el;
    const play = el.querySelector('[data-tts-action="play"]');
    const pause = el.querySelector('[data-tts-action="pause"]');
    const stopButton = el.querySelector('[data-tts-action="stop"]');
    if (!play || !pause || !stopButton) return;
    const { links } = stageInfo(el);
    play.disabled = !links.length || !speechSupported() || (active && !speechSession.paused);
    play.textContent = active && speechSession.paused ? '▶ Lanjutkan' : '▶ Dengarkan';
    pause.disabled = !active || speechSession.paused;
    stopButton.disabled = !active;
    if (status !== undefined) el.querySelector('.compare-tts-status').textContent = status;
  }

  function stopSpeech(status = 'Narasi dihentikan.') {
    const previous = speechSession;
    if (!previous) return;
    // Clear the identity before cancel: engines may dispatch delayed end/error callbacks.
    speechSession = null;
    try { root.speechSynthesis.cancel(); } catch (_) { /* already stopped */ }
    setSpeechControls(previous.el, status);
  }

  function speakSegment(session) {
    if (speechSession !== session) return;
    if (!session.el.isConnected) { stopSpeech(); return; }
    if (session.index >= session.segments.length) {
      speechSession = null;
      setSpeechControls(session.el, 'Narasi selesai.');
      return;
    }
    const segment = session.segments[session.index];
    let utterance;
    try { utterance = new root.SpeechSynthesisUtterance(segment.text); }
    catch (_) { stopSpeech('Narasi gagal disiapkan. Periksa pengaturan suara perangkat.'); return; }
    session.utterance = utterance;
    session.started = false;
    utterance.lang = session.voice.lang;
    utterance.voice = session.voice;
    utterance.rate = 0.95;
    const isCurrent = () => speechSession === session && session.utterance === utterance;
    utterance.onstart = () => {
      if (!isCurrent()) return;
      session.started = true;
      if (!session.paused) {
        setSpeechControls(session.el, `Sedang dibacakan · bagian ${session.index + 1} dari ${session.segments.length}.`);
        if (!reducedMotion()) update(session.el, segment.stage);
      }
    };
    utterance.onend = () => {
      if (!isCurrent()) return;
      session.utterance = null;
      session.index += 1;
      speakSegment(session);
    };
    utterance.onerror = () => {
      if (!isCurrent()) return;
      stopSpeech('Narasi gagal diputar. Periksa suara Bahasa Indonesia dan pengaturan audio perangkat.');
    };
    try { root.speechSynthesis.speak(utterance); }
    catch (_) { stopSpeech('Narasi gagal diputar. Periksa suara Bahasa Indonesia dan pengaturan audio perangkat.'); }
  }

  function handleSpeechClick(button) {
    const el = button.closest('.comparison');
    if (!el || button.disabled) return;
    const action = button.dataset.ttsAction;
    if (action === 'stop') { if (speechSession?.el === el) stopSpeech(); return; }
    if (action === 'pause') {
      if (speechSession?.el !== el || speechSession.paused) return;
      const session = speechSession;
      try {
        root.speechSynthesis.pause();
        if (speechSession !== session) return;
        session.paused = true;
        setSpeechControls(el, 'Narasi dijeda. Tekan Lanjutkan untuk melanjutkan.');
      } catch (_) { if (speechSession === session) stopSpeech('Narasi tidak dapat dijeda pada browser ini.'); }
      return;
    }
    if (action !== 'play') return;
    if (speechSession?.el === el && speechSession.paused) {
      const session = speechSession;
      try {
        root.speechSynthesis.resume();
        if (speechSession !== session) return;
        session.paused = false;
        if (session.started && !reducedMotion()) update(el, session.segments[session.index].stage);
        setSpeechControls(el, `Sedang dibacakan · bagian ${session.index + 1} dari ${session.segments.length}.`);
      } catch (_) { if (speechSession === session) stopSpeech('Narasi tidak dapat dilanjutkan pada browser ini.'); }
      return;
    }
    stopAll();
    const { links, general, quick, stages } = stageInfo(el);
    const voice = indonesianVoice();
    if (!links.length || !voice) { setSpeechControls(el, initialSpeechStatus(links)); return; }
    const firstLinkStage = 1 + general.length + quick.length;
    const segments = links.map((link, index) => ({ text: spokenLink(link), stage: firstLinkStage + index }));
    const condition = el.dataset.speechCondition || el.querySelector('.compare-condition-text').textContent.trim();
    const answer = el.querySelector('.compare-answer')?.textContent.trim();
    segments.push({ text: `Batas berlaku: ${condition}${answer ? ` Kunci untuk diperiksa: ${answer}.` : ''}`, stage: stages.length - 1 });
    speechSession = { el, voice, segments, index: 0, paused: false, utterance: null };
    setSpeechControls(el, 'Menyiapkan narasi…');
    speakSegment(speechSession);
  }

  function pauseForManual(el) {
    if (speechSession?.el === el) stopSpeech('Narasi dihentikan saat berpindah langkah.');
    delete el.dataset.followSide;
    el.querySelectorAll('audio[data-human-player]').forEach(audio => { if (!audio.paused) audio.pause(); });
  }

  function syncNote(audio) {
    if (audio.dataset.source === 'local') return 'Rekaman pilihan tidak memiliki penanda waktu; ikuti langkah secara manual.';
    if (audio.dataset.source !== 'bundled') return '';
    if (audio.dataset.syncInvalid === 'true') return 'Durasi rekaman tidak cocok dengan penanda. Gunakan langkah manual.';
    let cues = [];
    try { cues = JSON.parse(audio.dataset.cues || '[]'); } catch (_) { /* no usable cues */ }
    return cues.length ? 'Penanda mengikuti rekaman saat diputar; jika gerak dikurangi, gunakan langkah manual.' : 'Belum ada penanda waktu; ikuti langkah secara manual.';
  }

  function clearRecording(button) {
    const side = button.dataset.audioRemove;
    const key = recordingKey(button.dataset.questionId, side);
    const entry = recordings.get(key);
    if (!entry) return;
    const box = button.closest('.compare-audio');
    const audio = box.querySelector('audio');
    pauseForManual(box.closest('.comparison'));
    root.URL.revokeObjectURL(entry.url);
    recordings.delete(key);
    const bundleSrc = audio.dataset.bundledSrc;
    audio.dataset.source = bundleSrc ? 'bundled' : '';
    delete audio.dataset.syncInvalid;
    if (bundleSrc) { audio.src = bundleSrc; audio.hidden = false; }
    else { audio.removeAttribute('src'); audio.hidden = true; }
    const transcript = box.querySelector('.compare-transcript');
    if (transcript) transcript.hidden = false;
    box.querySelector('.compare-audio-status').textContent = bundleSrc ? 'Rekaman bawaan tersedia.' : 'Belum tersedia.';
    box.querySelector('.compare-sync-note').textContent = syncNote(audio);
    button.hidden = true;
    box.querySelector('input').value = '';
    box.querySelector('input').focus();
  }

  function handleClick(event) {
    const speechButton = event.target.closest('button[data-tts-action]');
    if (speechButton) { handleSpeechClick(speechButton); return; }
    const remove = event.target.closest('button[data-audio-remove]');
    if (remove) { clearRecording(remove); return; }
    const button = event.target.closest('button[data-compare-action]');
    const el = button?.closest('.comparison');
    if (!el || button.disabled) return;
    pauseForManual(el);
    const index = Number(el.dataset.stage) || 0;
    const last = stageInfo(el).stages.length - 1;
    if (button.dataset.compareAction === 'previous') { stop(el); update(el, index - 1); }
    if (button.dataset.compareAction === 'next') { stop(el); update(el, index + 1); }
    if (button.dataset.compareAction === 'play') {
      if (timers.has(el)) { stop(el); return; }
      if (reducedMotion()) { update(el, index); return; }
      // Only one animation or narration plays at once, even across open question cards.
      for (const other of [...timers.keys()]) stop(other);
      root.document.querySelectorAll('.comparison').forEach(pauseForManual);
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
    pauseForManual(box.closest('.comparison'));
    if (previous) root.URL.revokeObjectURL(previous.url);
    recordings.set(key, { url });
    audio.dataset.source = 'local';
    delete audio.dataset.syncInvalid;
    audio.src = url;
    audio.hidden = false;
    const transcript = box.querySelector('.compare-transcript');
    if (transcript) transcript.hidden = true;
    box.querySelector('[data-audio-remove]').hidden = false;
    box.querySelector('.compare-sync-note').textContent = syncNote(audio);
    status.textContent = 'Berkas dipilih; tersedia selama halaman ini terbuka.';
  }

  function syncAudio(event) {
    const audio = event.target;
    if (!audio.matches?.('audio[data-human-player]') || audio.dataset.source !== 'bundled') return;
    const el = audio.closest('.comparison');
    if (!el || el.dataset.followSide !== audio.dataset.humanPlayer || reducedMotion()) return;
    let cues;
    try { cues = JSON.parse(audio.dataset.cues || '[]'); } catch (_) { return; }
    if (!cues.length) return;
    const actualMs = audio.duration * 1000;
    const expectedMs = Number(audio.dataset.durationMs);
    if (!Number.isFinite(actualMs) || actualMs <= 0 || !Number.isFinite(expectedMs) || expectedMs <= 0) return;
    const mismatch = Math.abs(actualMs - expectedMs) > Math.max(1000, expectedMs * 0.02);
    if (mismatch) {
      audio.dataset.syncInvalid = 'true';
      audio.closest('.compare-audio').querySelector('.compare-sync-note').textContent = syncNote(audio);
      return;
    }
    if (audio.dataset.syncInvalid === 'true') {
      delete audio.dataset.syncInvalid;
      audio.closest('.compare-audio').querySelector('.compare-sync-note').textContent = syncNote(audio);
    }
    const timeMs = audio.currentTime * 1000;
    if (!Number.isFinite(timeMs) || timeMs < 0) return;
    const cue = [...cues].reverse().find(item => item.atMs <= timeMs);
    if (!cue) return;
    const { general, quick, links } = stageInfo(el);
    const index = stageForCue(cue, general.length, quick.length, links.length);
    if (index !== null && index !== Number(el.dataset.stage)) update(el, index);
  }

  function pauseOtherAudio(event) {
    const audio = event.target;
    if (!audio.matches?.('audio[data-human-player]')) return;
    stopSpeech('Narasi dihentikan karena rekaman diputar.');
    root.document.querySelectorAll('audio[data-human-player]').forEach(other => {
      if (other === audio) return;
      const comparison = other.closest('.comparison');
      if (comparison?.dataset.followSide === other.dataset.humanPlayer) delete comparison.dataset.followSide;
      if (!other.paused) other.pause();
    });
    const el = audio.closest('.comparison');
    if (!el) return;
    for (const other of [...timers.keys()]) stop(other);
    if (audio.dataset.source === 'bundled') el.dataset.followSide = audio.dataset.humanPlayer;
    else delete el.dataset.followSide;
    syncAudio(event);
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
    details.querySelectorAll('.comparison').forEach(el => { stop(el); pauseForManual(el); });
    if (details.classList.contains('compare-recordings')) {
      details.querySelectorAll('audio[data-human-player]').forEach(audio => { if (!audio.paused) audio.pause(); });
    }
  }

  function stopAll() {
    stopSpeech();
    for (const el of [...timers.keys()]) stop(el);
    root.document.querySelectorAll('.comparison').forEach(pauseForManual);
  }

  function dispose() {
    stopAll();
    for (const entry of recordings.values()) root.URL.revokeObjectURL(entry.url);
    recordings.clear();
  }

  if (speechSupported() && typeof root.speechSynthesis.addEventListener === 'function') {
    root.speechSynthesis.addEventListener('voiceschanged', () => {
      root.document.querySelectorAll('.comparison').forEach(el => {
        if (speechSession?.el !== el) setSpeechControls(el, initialSpeechStatus(stageInfo(el).links));
      });
    });
  }
  root.document.addEventListener('visibilitychange', () => { if (root.document.hidden) stopAll(); });
  root.addEventListener('pagehide', event => { if (event.persisted) stopAll(); else dispose(); });
  root.CerdasKuComparison = { render, handleClick, handleChange, pauseOtherAudio, syncAudio, audioError, closeDetails, stopAll, dispose };
})(window);
