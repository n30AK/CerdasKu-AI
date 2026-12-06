'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../tutor-memory.js');

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
class Storage {
  constructor() { this.map = new Map(); }
  getItem(key) { return this.map.get(key) ?? null; }
  setItem(key, value) { this.map.set(key, value); }
  removeItem(key) { this.map.delete(key); }
}

test('conversation and preference persist locally, with a bounded message history', () => {
  const storage = new Storage();
  const one = M.create(storage);
  one.preference('bertahap');
  one.append('user', 'Saya lebih mudah memahami dengan analogi');
  assert.equal(one.view().preference, 'analogi');
  assert.equal(one.view().preferenceOrigin, 'percakapan');
  for (let i = 0; i < 90; i++) one.append('user', `Pesan ${i}`);
  const two = M.create(storage);
  assert.equal(two.view().messages.length, M.MAX_MESSAGES);
  assert.equal(two.view().messages.at(-1).text, 'Pesan 89');
  assert.equal(two.view().preference, 'analogi');
  two.newChat();
  assert.equal(two.view().messages.length, 1);
  assert.equal(two.view().preference, 'analogi', 'new chat is not the same as forgetting all preferences');
  assert.equal(two.forget().removed, true);
  assert.equal(storage.getItem(M.PREFIX + 'guest'), null);
  assert.equal(two.view().preference, 'campuran');
});

test('guest and accounts retain only their own device-local records', () => {
  const storage = new Storage(), memory = M.create(storage);
  memory.append('user', 'Tamu');
  memory.setScope(A); assert.doesNotMatch(JSON.stringify(memory.view()), /Tamu/);
  memory.append('user', 'A'); memory.preference('latihan');
  memory.setScope(B); assert.doesNotMatch(JSON.stringify(memory.view()), /Tamu|"text":"A"/);
  memory.append('user', 'B');
  memory.setScope(A); assert.match(JSON.stringify(memory.view()), /"text":"A"/);
  assert.equal(memory.view().preference, 'latihan');
  memory.forget(); memory.setScope(null); assert.match(JSON.stringify(memory.view()), /Tamu/);
  memory.setScope(B); assert.match(JSON.stringify(memory.view()), /"text":"B"/);
  memory.setScope(A); assert.doesNotMatch(JSON.stringify(memory.view()), /"text":"A"/);
});

test('preference detection is opt-out, changeable and does not infer a fixed ability', () => {
  assert.equal(M.detectPreference('Tolong jelaskan bertahap'), 'bertahap');
  assert.equal(M.detectPreference('Aku ingin latihan'), 'latihan');
  assert.equal(M.detectPreference('Saya tidak suka analogi'), null);
  assert.equal(M.detectPreference('Saya ingin belajar otak kanan'), null);
  assert.equal(M.detectPreference('visual'), null);
  const memory = M.create(new Storage());
  memory.preference('latihan'); memory.personalization(false);
  memory.append('user', 'Saya mau analogi');
  assert.equal(memory.view().preference, 'latihan');
  memory.personalization(true); memory.append('user', 'Saya mau analogi');
  assert.equal(memory.view().preference, 'analogi');
  assert.throws(() => memory.preference('diagnosis'));
});

test('unavailable or full storage is reported; failed deletion does not claim old data vanished', () => {
  const storage = new Storage(), memory = M.create(storage);
  memory.append('user', 'Pesan sebelumnya');
  storage.setItem = () => { throw new Error('quota'); };
  storage.removeItem = () => { throw new Error('blocked'); };
  memory.append('user', 'Pesan baru');
  assert.equal(memory.view().durable, false);
  const result = memory.forget();
  assert.equal(result.removed, false);
  assert.equal(result.durable, false);
  assert.match(storage.getItem(M.PREFIX + 'guest'), /Pesan sebelumnya/);
  assert.doesNotMatch(JSON.stringify(memory.view()), /Pesan sebelumnya/);
  const blocked = M.create(null);
  blocked.append('user', 'sementara');
  assert.equal(blocked.view().durable, false);
  assert.equal(blocked.forget().removed, false);
});

test('corrupt data, oversized messages and untrusted model metadata are sanitized', () => {
  const storage = new Storage();
  storage.setItem(M.PREFIX + 'guest', '{bad json');
  const memory = M.create(storage);
  assert.equal(memory.view().messages[0].text, M.GREETING);
  memory.append('ai', 'x'.repeat(3000), 'ai', {agents:['tutor', 'fake', 'research'], sources:['<img src=x>', 1]});
  const item = memory.view().messages.at(-1);
  assert.equal(item.text.length, 2000);
  assert.deepEqual(item.agents, ['tutor', 'research']);
  assert.deepEqual(item.sources, ['<img src=x>']);
});

test('storage durability warnings stay attached to each profile when identities switch', () => {
  const storage = new Storage(), memory = M.create(storage);
  const write = storage.setItem.bind(storage);
  storage.setItem = (key, value) => { if (key.endsWith(':guest')) throw new Error('quota for guest'); write(key, value); };
  memory.append('user', 'unsaved guest message');
  assert.equal(memory.view().durable, false);
  memory.setScope(A); memory.append('user', 'saved account message');
  assert.equal(memory.view().durable, true);
  memory.setScope(null);
  assert.equal(memory.view().durable, false, 'another profile saving must not hide the guest failure');
  assert.match(JSON.stringify(memory.view()), /unsaved guest message/);
});
