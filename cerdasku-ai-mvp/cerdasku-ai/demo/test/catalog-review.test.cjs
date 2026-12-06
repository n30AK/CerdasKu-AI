'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const bank = require('../../content/exam-bank.json');
const { assess, csvCell, toCsv, summary } = require('../scripts/catalog-review.cjs');

test('review inventory counts existing metadata without inventing approval', () => {
  const result = assess(bank);
  const items = [...bank.questions, ...bank.materials];
  assert.equal(result.total, items.length);
  assert.equal(result.verified, items.filter(item => item.source.review === 'verified').length);
  assert.equal(result.pending, result.total - result.verified);
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts['osn:soal'].total, bank.questions.filter(item => item.collection === 'osn').length);
  assert.match(summary(result), /not a quality or rights certification/);
  assert.match(summary(result), /excludes short-practice/);
});

test('review gate needs valid review metadata and still cannot certify its truth', () => {
  const clone = structuredClone(bank);
  for (const item of [...clone.questions, ...clone.materials]) {
    item.source.review = 'verified'; item.source.reviewer = 'Reviewer Uji'; item.source.reviewedAt = '2026-12-05';
  }
  const reviewed = assess(clone);
  assert.equal(reviewed.pending, 0); assert.deepEqual(reviewed.errors, []);
  delete clone.questions[0].source.reviewer;
  const invalid = assess(clone);
  assert.equal(invalid.pending, 0);
  assert.ok(invalid.errors.some(error => error.includes('requires a reviewer')));
  clone.questions[0].source.review = 'draft';
  assert.equal(assess(clone).pending, 1);
});

test('CSV is escaped, formula-safe, and keeps review metadata as data', () => {
  for (const value of ['=1+2', ' +SUM(A1)', '\t@evil', '-1+1', '\n=1']) {
    assert.match(csvCell(value), /^"'/);
  }
  assert.equal(csvCell('normal "quoted", text'), '"normal ""quoted"", text"');
  const result = {rows:[{kind:'soal',id:'=evil',collection:'sma',subject:'A',title:'"x", y\nnext',status:'draft',reviewer:'',reviewedAt:'',source:'a'}]};
  const csv = toCsv(result);
  assert.match(csv, /"'=evil"/);
  assert.match(csv, /""x"", y\nnext/);
});

test('command-line enforcement reflects the inventory; reporting remains available', () => {
  const script = path.join(__dirname, '../scripts/catalog-review.cjs');
  const expected = assess(bank);
  const report = spawnSync(process.execPath, [script], {encoding:'utf8'});
  assert.equal(report.status, 0); assert.match(report.stdout, new RegExp(`pending: ${expected.pending}`));
  const gate = spawnSync(process.execPath, [script, '--enforce'], {encoding:'utf8'});
  assert.equal(gate.status, expected.pending || expected.errors.length || !expected.total ? 1 : 0);
  assert.match(gate.stdout, new RegExp(`pending: ${expected.pending}`));
  const bad = spawnSync(process.execPath, [script, '--bogus'], {encoding:'utf8'});
  assert.equal(bad.status, 2);
});
