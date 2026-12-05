'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const catalog = require('../../content/exam-bank.json');
const library = require('../../content/human-audio.json');
const generated = require('../human-audio.js');
const { MAX_BYTES, contentFingerprint, validateAudioLibrary } = require('../scripts/audio-validator.cjs');
const copy = value => JSON.parse(JSON.stringify(value));

// Dummy bytes and fictitious metadata below exercise validation only; they are NOT human audio.
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cerdasku-audio-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'human-audio'));
  const bytes = Buffer.from('not-a-recording: validation fixture');
  fs.writeFileSync(path.join(dir, 'human-audio', 'fixture.wav'), bytes);
  const item = catalog.questions.find(q => q.id === 'ptn-jatuh');
  const recording = {
    itemId: item.id, side: 'general', voiceOrigin: 'human', narrator: 'Narator fiktif',
    license: 'Lisensi tes', rights: 'Hanya untuk tes',
    review: { status: 'verified', reviewer: 'Peninjau fiktif', reviewedAt: '2026-12-05' },
    transcript: 'Transkrip fiktif, bukan rekaman manusia.', durationMs: 10_000,
    contentHash: contentFingerprint(item), sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    file: 'human-audio/fixture.wav',
    cues: [{ atMs: 0, stage: 'intro' }, { atMs: 1000, stage: 'general', index: 0 },
      { atMs: 3000, stage: 'quick', index: 0 }, { atMs: 6000, stage: 'link', index: 0 }, { atMs: 9000, stage: 'condition' }],
  };
  return { dir, item, recording, sample: { schemaVersion: 1, recordings: [recording] } };
}

test('shared library is valid and the offline web manifest is identical', () => {
  assert.equal(library.schemaVersion, 1);
  assert.ok(Array.isArray(library.recordings));
  assert.deepEqual(generated, library);
  assert.deepEqual(validateAudioLibrary(library, catalog, { contentDir: path.join(__dirname, '../../content') }), []);
});

test('validated recording requires human review, rights, transcript, a known item, exact content and file hashes', t => {
  const { dir, sample } = fixture(t);
  assert.deepEqual(validateAudioLibrary(sample, catalog, { contentDir: dir }), []);
  const bad = copy(sample);
  Object.assign(bad.recordings[0], { itemId: 'not-in-catalog', voiceOrigin: 'synthetic', narrator: '', rights: '', transcript: '', contentHash: 'wrong', sha256: 'bad' });
  bad.recordings[0].review = { status: 'draft', reviewer: '', reviewedAt: '2026-02-30' };
  const errors = validateAudioLibrary(bad, catalog, { contentDir: dir }).join('\n');
  for (const word of ['itemId', 'human voice', 'review', 'transcript', 'sha256']) assert.match(errors, new RegExp(word));
  bad.recordings[0] = copy(sample.recordings[0]);
  bad.recordings[0].contentHash = 'wrong';
  assert.match(validateAudioLibrary(bad, catalog, { contentDir: dir }).join('\n'), /contentHash/);
  bad.recordings[0] = copy(sample.recordings[0]);
  bad.recordings.push(copy(bad.recordings[0]));
  assert.match(validateAudioLibrary(bad, catalog, { contentDir: dir }).join('\n'), /duplicate/);
});

test('revision hash covers narrated content but not JSON key order or review status', t => {
  const { item, sample } = fixture(t);
  const original = contentFingerprint(item);
  const reordered = copy(item);
  reordered.comparison = reordered.comparison.map(link => ({ why: link.why, quick: link.quick, how: link.how, general: link.general }));
  assert.equal(contentFingerprint(reordered), original);
  reordered.source.review = 'verified';
  assert.equal(contentFingerprint(reordered), original);
  for (const mutate of [
    q => { q.prompt += ' berubah'; }, q => { q.options[0] += '!'; }, q => { q.answer = 'A'; },
    q => { q.general[0] += '!'; }, q => { q.quick[0] += '!'; },
    q => { q.quickCondition += '!'; }, q => { q.comparison[0].why += '!'; },
  ]) {
    const changed = copy(item); mutate(changed);
    assert.notEqual(contentFingerprint(changed), original);
    const changedCatalog = copy(catalog);
    changedCatalog.questions[changedCatalog.questions.findIndex(q => q.id === changed.id)] = changed;
    assert.match(validateAudioLibrary(sample, changedCatalog).join('\n'), /contentHash/);
  }
  const material = catalog.materials[0];
  const changedMaterial = copy(material); changedMaterial.theory[0] += '!';
  assert.notEqual(contentFingerprint(changedMaterial), contentFingerprint(material));
});

test('cues must start at zero, increase, stay within duration and refer to real authored stages', t => {
  const { sample } = fixture(t);
  const cases = [
    r => { r.cues[0].atMs = 1; }, r => { r.cues[1].atMs = 0; }, r => { r.cues[1].atMs = 10000; },
    r => { r.cues[1].atMs = 0.5; }, r => { r.cues[1].index = 99; },
    r => { r.cues[1].stage = 'made-up'; }, r => { r.cues[3].index = 99; },
    r => { r.cues[0].index = 0; }, r => { r.durationMs = 0; }, r => { r.cues = null; },
  ];
  for (const mutate of cases) {
    const bad = copy(sample); mutate(bad.recordings[0]);
    assert.notDeepEqual(validateAudioLibrary(bad, catalog), [], JSON.stringify(bad.recordings[0]));
  }
  const withoutCues = copy(sample); withoutCues.recordings[0].cues = [];
  assert.deepEqual(validateAudioLibrary(withoutCues, catalog), [], 'recordings without timing can still be played manually');
  const material = catalog.materials[0];
  const materialSample = copy(sample);
  Object.assign(materialSample.recordings[0], {
    itemId: material.id, contentHash: contentFingerprint(material),
    cues: [{ atMs: 0, stage: 'general', index: material.theory.length - 1 }, { atMs: 1000, stage: 'link', index: 0 }],
  });
  assert.deepEqual(validateAudioLibrary(materialSample, catalog), []);
  materialSample.recordings[0].cues[0].index = material.theory.length;
  assert.match(validateAudioLibrary(materialSample, catalog).join('\n'), /cues\[0\]/);
});

test('asset validation rejects traversal, symlinks, changed bytes, missing and oversized files', t => {
  const { dir, sample } = fixture(t);
  for (const file of ['../secret.mp3', 'human-audio/../secret.mp3', 'https://example.test/voice.mp3', 'human-audio/file.exe']) {
    const bad = copy(sample); bad.recordings[0].file = file;
    assert.match(validateAudioLibrary(bad, catalog, { contentDir: dir }).join('\n'), /safe relative/);
  }
  const asset = path.join(dir, 'human-audio', 'fixture.wav');
  fs.appendFileSync(asset, '!');
  assert.match(validateAudioLibrary(sample, catalog, { contentDir: dir }).join('\n'), /sha256 does not match/);
  fs.truncateSync(asset, MAX_BYTES + 1);
  assert.match(validateAudioLibrary(sample, catalog, { contentDir: dir }).join('\n'), /exceeds 25 MB/);
  fs.unlinkSync(asset);
  assert.match(validateAudioLibrary(sample, catalog, { contentDir: dir }).join('\n'), /missing/);
  fs.symlinkSync(path.join(dir, 'outside.wav'), asset);
  fs.writeFileSync(path.join(dir, 'outside.wav'), 'x');
  assert.match(validateAudioLibrary(sample, catalog, { contentDir: dir }).join('\n'), /symlink/);
});

test('generator handles a non-empty test manifest and rejects stale source or changed asset', t => {
  const { dir, sample } = fixture(t);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cerdasku-audio-build-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const content = path.join(temp, 'content');
  const scripts = path.join(temp, 'demo', 'scripts');
  fs.mkdirSync(path.join(content, 'human-audio'), { recursive: true });
  fs.mkdirSync(scripts, { recursive: true });
  for (const name of ['generate-audio.cjs', 'audio-validator.cjs', 'catalog-validator.cjs']) {
    fs.copyFileSync(path.join(__dirname, '../scripts', name), path.join(scripts, name));
  }
  fs.copyFileSync(path.join(dir, 'human-audio', 'fixture.wav'), path.join(content, 'human-audio', 'fixture.wav'));
  fs.writeFileSync(path.join(content, 'human-audio.json'), JSON.stringify(sample));
  fs.writeFileSync(path.join(content, 'exam-bank.json'), JSON.stringify(catalog));
  const run = (...args) => spawnSync(process.execPath, [path.join(scripts, 'generate-audio.cjs'), ...args], { encoding: 'utf8' });
  assert.notEqual(run('--check').status, 0, 'missing generated JS is detected');
  assert.equal(run().status, 0);
  assert.deepEqual(require(path.join(temp, 'demo', 'human-audio.js')), sample);
  assert.equal(run('--check').status, 0);
  const changed = copy(catalog); changed.questions.find(q => q.id === 'ptn-jatuh').prompt += ' changed';
  fs.writeFileSync(path.join(content, 'exam-bank.json'), JSON.stringify(changed));
  const stale = run('--check');
  assert.notEqual(stale.status, 0);
  assert.match(stale.stderr, /contentHash/);
  fs.writeFileSync(path.join(content, 'exam-bank.json'), JSON.stringify(catalog));
  fs.appendFileSync(path.join(content, 'human-audio', 'fixture.wav'), '!');
  const tampered = run('--check');
  assert.notEqual(tampered.status, 0);
  assert.match(tampered.stderr, /sha256/);
});
