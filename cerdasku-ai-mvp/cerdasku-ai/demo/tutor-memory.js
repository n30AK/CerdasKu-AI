/* Nara's device-local conversation memory. It is not a student diagnosis or an LLM. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CerdasKuTutorMemory = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PREFIX = 'cerdasku-nara-v1:';
  const MAX_MESSAGES = 80;
  const MAX_TEXT = 2000;
  const FORMATS = ['campuran', 'bertahap', 'analogi', 'latihan'];
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const GREETING = 'Hai! Aku Nara. Apa yang sedang ingin kamu pahami? Kita bisa mulai dari contoh, langkah kecil, atau pertanyaan untuk mengingat kembali.';

  function blank() {
    return { version: 1, messages: [{ role: 'ai', text: GREETING, source: 'lokal' }],
      preference: 'campuran', preferenceOrigin: 'awal', personalization: true, voiceEnabled: false, voiceId: '' };
  }
  function normalize(raw) {
    const result = blank();
    if (!raw || raw.version !== 1) return result;
    const items = Array.isArray(raw.messages) ? raw.messages : [];
    result.messages = items.filter(m => m && ['ai', 'user'].includes(m.role) && typeof m.text === 'string' && m.text.trim())
      .slice(-MAX_MESSAGES).map(m => ({ role: m.role, text: m.text.slice(0, MAX_TEXT),
        source: m.source === 'ai' ? 'ai' : 'lokal',
        agents: Array.isArray(m.agents) ? m.agents.filter(s => ['tutor','research','literacy','progress','trick','motivation'].includes(s)).slice(0,3) : [],
        sources: Array.isArray(m.sources) ? m.sources.filter(s => typeof s === 'string').slice(0,3).map(s => s.slice(0,120)) : [] }));
    if (!result.messages.length) result.messages = blank().messages;
    result.preference = FORMATS.includes(raw.preference) ? raw.preference : 'campuran';
    result.preferenceOrigin = ['awal', 'pilihan', 'percakapan'].includes(raw.preferenceOrigin) ? raw.preferenceOrigin : 'awal';
    result.personalization = raw.personalization !== false;
    result.voiceEnabled = raw.voiceEnabled === true;
    result.voiceId = typeof raw.voiceId === 'string' ? raw.voiceId.slice(0, 200) : '';
    return result;
  }
  function detectPreference(text) {
    const value = String(text).toLocaleLowerCase('id-ID').replace(/\s+/g, ' ').trim();
    // Only explicit positive requests count. Never infer ability, health or a fixed learning style.
    if (/\b(?:tidak|bukan|jangan|kurang|enggak|nggak)\b/.test(value)) return null;
    if (!/\b(?:suka|butuh|mau|ingin|lebih paham|lebih mengerti|lebih mudah|tolong)\b/.test(value)) return null;
    if (/\b(?:analogi|perumpamaan|ibarat|contoh nyata|visual|gambar|diagram|sketsa)\b/.test(value)) return 'analogi';
    if (/\b(?:langkah|bertahap|runtut|pelan-pelan)\b/.test(value)) return 'bertahap';
    if (/\b(?:latihan|kuis|pertanyaan|uji|coba soal)\b/.test(value)) return 'latihan';
    return null;
  }
  function scopeFor(userId) { return typeof userId === 'string' && UUID.test(userId) ? `account:${userId.toLowerCase()}` : 'guest'; }

  function create(storage) {
    const cache = new Map(), durability = new Map();
    let scope = 'guest';
    function read(key) {
      if (cache.has(key)) return cache.get(key);
      let data = blank(), durable = !!storage;
      try { if (storage) data = normalize(JSON.parse(storage.getItem(PREFIX + key) || 'null')); }
      catch (_) { durable = false; }
      cache.set(key, data);
      durability.set(key, durable);
      return data;
    }
    function save() {
      const data = read(scope);
      let durable = false;
      try {
        if (!storage) throw new Error('storage unavailable');
        storage.setItem(PREFIX + scope, JSON.stringify(data));
        durable = true;
      } catch (_) { /* Keep this profile in memory and report the failed write. */ }
      durability.set(scope, durable);
      return durable;
    }
    function view() { return { ...JSON.parse(JSON.stringify(read(scope))), scope, durable:durability.get(scope) === true }; }
    function setScope(userId) { scope = scopeFor(userId); read(scope); return view(); }
    function append(role, text, source = 'lokal', metadata = {}) {
      if (!['user', 'ai'].includes(role) || typeof text !== 'string' || !text.trim()) throw new Error('Pesan tidak valid.');
      const data = read(scope), value = text.trim().slice(0, MAX_TEXT);
      if (role === 'user' && data.personalization) {
        const suggestion = detectPreference(value);
        if (suggestion) { data.preference = suggestion; data.preferenceOrigin = 'percakapan'; }
      }
      const agents = Array.isArray(metadata?.agents) ? metadata.agents.filter(s => ['tutor','research','literacy','progress','trick','motivation'].includes(s)).slice(0,3) : [];
      const sources = Array.isArray(metadata?.sources) ? metadata.sources.filter(s => typeof s === 'string').slice(0,3).map(s => s.slice(0,120)) : [];
      data.messages.push({ role, text: value, source: source === 'ai' ? 'ai' : 'lokal', agents, sources });
      data.messages = data.messages.slice(-MAX_MESSAGES);
      save(); return view();
    }
    function preference(value) {
      if (!FORMATS.includes(value)) throw new Error('Pilihan format tidak valid.');
      const data = read(scope); data.preference = value; data.preferenceOrigin = 'pilihan'; save(); return view();
    }
    function personalization(enabled) { read(scope).personalization = !!enabled; save(); return view(); }
    function voice(enabled, id) {
      const data = read(scope);
      if (enabled !== undefined) data.voiceEnabled = !!enabled;
      if (id !== undefined) data.voiceId = typeof id === 'string' ? id.slice(0, 200) : '';
      save(); return view();
    }
    function newChat() { read(scope).messages = blank().messages; save(); return view(); }
    function forget() {
      // Remove the existing record rather than merely writing an empty one. If
      // storage is blocked, report failure: an older record could still exist.
      cache.set(scope, blank());
      let removed = false;
      try {
        if (!storage) throw new Error('storage unavailable');
        storage.removeItem(PREFIX + scope);
        removed = storage.getItem(PREFIX + scope) === null;
        if (!removed) throw new Error('could not remove data');
      } catch (_) { removed = false; }
      durability.set(scope, removed);
      return { ...view(), removed };
    }
    read(scope);
    return { view, setScope, append, preference, personalization, voice, newChat, forget };
  }
  return { create, detectPreference, scopeFor, PREFIX, GREETING, MAX_MESSAGES };
});
