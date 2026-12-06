/* Opt-in device/browser speech for Nara; no recording or voice upload. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.CerdasKuTutorSpeech = factory(root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  let active = null;
  const supported = () => !!root.speechSynthesis && typeof root.SpeechSynthesisUtterance === 'function' &&
    ['getVoices', 'speak', 'cancel'].every(k => typeof root.speechSynthesis[k] === 'function');
  function voices() {
    if (!supported()) return [];
    try {
      return root.speechSynthesis.getVoices().filter(v => /^(id|in)(-|$)/i.test(v.lang || ''))
        .map(v => ({ id: String(v.voiceURI || v.name), name: String(v.name), lang: String(v.lang), local: !!v.localService }));
    } catch (_) { return []; }
  }
  function status(text) {
    const element = root.document?.getElementById('tutorVoiceStatus');
    if (element) element.textContent = text;
  }
  function stop(message = 'Suara Nara dihentikan.') {
    if (!active) return;
    active = null;
    try { root.speechSynthesis.cancel(); } catch (_) { /* already stopped */ }
    status(message);
  }
  function speak(text, requestedId = '') {
    if (!supported()) { status('Browser ini belum mendukung suara. Teks tetap tersedia.'); return false; }
    const list = voices();
    if (!list.length) { status('Suara Bahasa Indonesia belum tersedia. Pasang atau aktifkan suara Indonesia di perangkat.'); return false; }
    const choice = requestedId ? list.find(v => v.id === requestedId) : (list.find(v => v.local) || list[0]);
    if (!choice) { status('Suara yang dipilih tidak lagi tersedia. Pilih suara lain atau otomatis.'); return false; }
    let native;
    try { native = root.speechSynthesis.getVoices().find(v => String(v.voiceURI || v.name) === choice.id); }
    catch (_) { native = null; }
    if (!native) { status('Suara yang dipilih belum tersedia. Coba pilih lagi.'); return false; }
    stop();
    let utterance;
    try { utterance = new root.SpeechSynthesisUtterance(String(text).slice(0, 2000)); }
    catch (_) { status('Suara tidak dapat disiapkan.'); return false; }
    active = utterance;
    utterance.lang = native.lang; utterance.voice = native; utterance.rate = 0.95;
    utterance.onstart = () => { if (active === utterance) status(`Nara sedang berbicara · ${choice.name}.`); };
    utterance.onend = () => { if (active === utterance) { active = null; status('Nara selesai berbicara.'); } };
    utterance.onerror = () => { if (active === utterance) { active = null; status('Suara gagal diputar. Periksa pengaturan suara perangkat.'); } };
    try { root.speechSynthesis.speak(utterance); return true; }
    catch (_) { active = null; status('Suara gagal diputar. Periksa pengaturan perangkat.'); return false; }
  }
  root.document?.addEventListener('visibilitychange', () => { if (root.document.hidden) stop(); });
  root.addEventListener?.('pagehide', () => stop());
  return { supported, voices, speak, stop, status };
});
