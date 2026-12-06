#!/usr/bin/env node
'use strict';

// Inventory and mechanical review-status gate for the bundled catalogue only.
// A name/date is not proof of teacher review, accuracy, safety, or licence.
const fs = require('node:fs');
const path = require('node:path');
const { validateCatalog } = require('./catalog-validator.cjs');

function assess(catalog) {
  const errors = validateCatalog(catalog);
  const rows = [];
  for (const [kind, list] of [['soal', catalog?.questions], ['materi', catalog?.materials]]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      rows.push({
        kind, id: item.id || '', collection: item.collection || '', subject: item.subject || '',
        title: item.title || item.prompt || '', status: item.source?.review || 'missing',
        reviewer: item.source?.reviewer || '', reviewedAt: item.source?.reviewedAt || '',
        source: item.source?.name || '',
      });
    }
  }
  const pending = rows.filter(row => row.status !== 'verified');
  const counts = {};
  for (const row of rows) {
    const key = `${row.collection}:${row.kind}`;
    const entry = counts[key] ||= { total: 0, verified: 0, pending: 0 };
    entry.total++;
    entry[row.status === 'verified' ? 'verified' : 'pending']++;
  }
  return { total: rows.length, verified: rows.length - pending.length, pending: pending.length, counts, errors, rows };
}

function csvCell(value) {
  let text = String(value ?? '').replace(/\r\n?/g, '\n');
  // Spreadsheet tools can interpret a cell as a formula after leading space,
  // tab or newline. Quote the cell as literal text before CSV escaping.
  if (/^[\s\uFEFF]*[=+\-@]/u.test(text) || /^[\t\r\n]/u.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
function toCsv(result) {
  const fields = ['kind','id','collection','subject','title','status','reviewer','reviewedAt','source'];
  return [fields.map(csvCell).join(','), ...result.rows.map(row => fields.map(field => csvCell(row[field])).join(','))].join('\n') + '\n';
}
function summary(result) {
  const counts = Object.entries(result.counts).sort(([a], [b]) => a.localeCompare(b))
    .map(([key, count]) => `  ${key}: ${count.verified}/${count.total} verified; ${count.pending} pending`);
  return [
    'Bundled catalogue review inventory (not a quality or rights certification)',
    `Total: ${result.total}; verified: ${result.verified}; pending: ${result.pending}`,
    ...counts,
    `Structural validation errors: ${result.errors.length}`,
    'Scope excludes short-practice questions, UI copy, curriculum claims, AI output and human/legal approval.',
  ].join('\n') + '\n';
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  const allowed = new Set(['--csv', '--json', '--enforce']);
  if ([...args].some(arg => !allowed.has(arg)) || (args.has('--csv') && args.has('--json'))) {
    console.error('Usage: node scripts/catalog-review.cjs [--csv|--json] [--enforce]');
    process.exitCode = 2;
  } else {
    try {
      const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../../content/exam-bank.json'), 'utf8'));
      const result = assess(catalog);
      process.stdout.write(args.has('--csv') ? toCsv(result) : args.has('--json') ? JSON.stringify(result, null, 2) + '\n' : summary(result));
      if (args.has('--enforce') && (result.pending > 0 || result.errors.length > 0 || result.total === 0)) process.exitCode = 1;
    } catch (_) {
      console.error('Unable to read or validate catalogue review inventory.');
      process.exitCode = 2;
    }
  }
}
module.exports = { assess, csvCell, toCsv, summary };
