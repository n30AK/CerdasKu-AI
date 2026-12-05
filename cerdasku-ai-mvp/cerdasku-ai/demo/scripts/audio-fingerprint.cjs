'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');
const catalog = require('../../content/exam-bank.json');
const { contentFingerprint } = require('./audio-validator.cjs');

const [id, file] = process.argv.slice(2);
const item = [...catalog.questions, ...catalog.materials].find(row => row.id === id);
if (!item) {
  console.error('Gunakan: npm run audio:fingerprint -- <id-soal-atau-materi> [path-rekaman]');
  process.exitCode = 1;
} else {
  console.log(`contentHash: ${contentFingerprint(item)}`);
  if (file) {
    try { console.log(`sha256: ${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`); }
    catch (error) { console.error(`Berkas tidak dapat dibaca: ${error.message}`); process.exitCode = 1; }
  }
}
