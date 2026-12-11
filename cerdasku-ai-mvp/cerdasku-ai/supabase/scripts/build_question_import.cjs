#!/usr/bin/env node
'use strict';

// Turns content/exam-bank.json into a reviewable SQL import for public.questions
// and public.materials.
//
// Why this exists: the bundled catalogue uses 28 subject labels while the database
// has 8 `subjects` rows. Mapping "the closest looking name" would silently file
// Astronomy questions under Mathematics, so the mapping is explicit below and any
// unmapped label fails the build instead of guessing.
//
// Output is inert SQL that is safe to review: it is idempotent (keyed by stable
// uuids derived from the catalogue slug), it never deletes, and it inserts with
// ON CONFLICT DO NOTHING. Nothing here contacts a database.
//
// public.questions.topic_id references public.topics(id), NOT subjects. A question
// therefore needs a topic row (subject_id + name) before it can be filed, and the
// generated SQL creates the missing topics first with a deterministic uuid so the
// mapping stays reviewable and repeatable.
//
//   node supabase/scripts/build_question_import.cjs            # summary only
//   node supabase/scripts/build_question_import.cjs --check    # fail if output is stale
//   node supabase/scripts/build_question_import.cjs --write    # rewrite the .sql file
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const catalogPath = path.join(root, 'content/exam-bank.json');
const outputPath = path.join(root, 'supabase/import/questions_from_catalog.sql');

// content subject label -> public.subjects.name, or null when the catalogue label
// has no honest counterpart in the current 8 subjects. null keeps the question
// out of the import rather than mislabelling it.
const SUBJECT_MAP = {
  'Matematika': 'Matematika',
  'Penalaran Matematika': 'Matematika',
  'Penalaran': null,
  'Penalaran Umum': null,
  'Pengetahuan Kuantitatif': null,
  'Pengetahuan dan Pemahaman Umum': null,
  'Pemahaman Bacaan dan Menulis': null,
  'Fisika': 'Fisika',
  'Astronomi': null,
  'Kimia': 'Kimia',
  'Biologi': 'Biologi',
  'Kebumian': null,
  'Informatika': null,
  'Ekonomi': null,
  'Sosiologi': null,
  'PPKn': null,
  'Sejarah': 'Sejarah',
  'Geografi': 'Geografi',
  'Bahasa Indonesia': 'Bahasa Indonesia',
  'Literasi Bahasa Indonesia': 'Bahasa Indonesia',
  'Bahasa Inggris': 'Bahasa Inggris',
  'Literasi Bahasa Inggris': 'Bahasa Inggris',
  'Membaca kritis': null,
  'Literasi data': null,
  'Strategi belajar': null,
  'Sains dan lingkungan': null,
  'Bahasa dan bacaan': null,
  'Warga digital': null,
};

// A deterministic uuid per question slug keeps the import idempotent without
// inventing a second identity system: the same slug always maps to the same row.
const NAMESPACE = '1f0c3d1e-8b2a-4f6b-9d3e-c7a5b4d2e901';
function stableUuid(slug) {
  const hash = crypto.createHash('sha1').update(`${NAMESPACE}:${slug}`).digest('hex');
  const variant = ((parseInt(hash[16], 16) & 0x3) | 0x8).toString(16);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-${variant}${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

function sqlText(value) {
  if (value === null || value === undefined) return 'null';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function build(catalog) {
  const questions = Array.isArray(catalog?.questions) ? catalog.questions : [];
  const errors = [];
  const skipped = new Map();
  const rows = [];
  const seen = new Set();

  for (const question of questions) {
    if (!question || typeof question.id !== 'string' || !question.id) {
      errors.push('a question is missing its id');
      continue;
    }
    if (seen.has(question.id)) errors.push(`duplicate question id: ${question.id}`);
    seen.add(question.id);

    if (!Object.hasOwn(SUBJECT_MAP, question.subject)) {
      errors.push(`unmapped subject label: ${JSON.stringify(question.subject)} (${question.id})`);
      continue;
    }
    const subject = SUBJECT_MAP[question.subject];
    if (!subject) {
      skipped.set(question.subject, (skipped.get(question.subject) || 0) + 1);
      continue;
    }

    // The database column is char(1) constrained to A-E; the catalogue stores the
    // answer as an index into `options` for some items and as a letter for others.
    const options = Array.isArray(question.options) ? question.options : [];
    if (![4, 5].includes(options.length)) {
      errors.push(`unsupported option count ${options.length} for ${question.id}`);
      continue;
    }
    let letter = question.answer;
    if (typeof letter === 'number') letter = 'ABCDE'[letter];
    if (typeof letter !== 'string' || !/^[A-E]$/.test(letter)) {
      errors.push(`unusable answer ${JSON.stringify(question.answer)} for ${question.id}`);
      continue;
    }
    if ('ABCDE'.indexOf(letter) >= options.length) {
      errors.push(`answer ${letter} is past the last option for ${question.id}`);
      continue;
    }
    if (typeof question.prompt !== 'string' || !question.prompt.trim()) {
      errors.push(`missing prompt for ${question.id}`);
      continue;
    }
    if (!question.source || question.source.review !== 'verified') {
      // Deliberate: unreviewed content never becomes a database question.
      skipped.set('unreviewed', (skipped.get('unreviewed') || 0) + 1);
      continue;
    }

    const topic = typeof question.topic === 'string' ? question.topic.trim() : '';
    if (!topic) {
      errors.push(`missing topic label for ${question.id}; a question must attach to a topic`);
      continue;
    }

    rows.push({
      id: stableUuid(question.id),
      topicKey: `${subject}::${topic}`,
      subject,
      topic,
      difficulty: question.collection === 'osn' ? 4 : question.collection === 'ptn' ? 3 : 2,
      question_text: question.prompt.trim(),
      options: options.map(option => String(option)),
      correct_answer: letter,
      explanation: typeof question.general === 'string' ? question.general : null,
      source: 'manual',
    });
  }

  if (errors.length) return { errors, rows: [], skipped };

  const sql = renderImport({ rows }, { rows: [] });

  return { errors: [], rows, skipped, sql };
}

// Materials have no `topic` field of their own: they are filed under a topic named
// after the material itself, inside its mapped subject. A material with an unmapped
// subject is skipped by the same explicit rule as a question; nothing is guessed.
function buildMaterials(catalog) {
  const materials = Array.isArray(catalog?.materials) ? catalog.materials : [];
  const errors = [];
  const skipped = new Map();
  const rows = [];
  const seen = new Set();

  for (const material of materials) {
    if (!material || typeof material.id !== 'string' || !material.id) {
      errors.push('a material is missing its id');
      continue;
    }
    if (seen.has(material.id)) errors.push(`duplicate material id: ${material.id}`);
    seen.add(material.id);

    if (!Object.hasOwn(SUBJECT_MAP, material.subject)) {
      errors.push(`unmapped subject label: ${JSON.stringify(material.subject)} (${material.id})`);
      continue;
    }
    const subject = SUBJECT_MAP[material.subject];
    if (!subject) {
      skipped.set(material.subject, (skipped.get(material.subject) || 0) + 1);
      continue;
    }
    if (!material.source || material.source.review !== 'verified') {
      skipped.set('unreviewed', (skipped.get('unreviewed') || 0) + 1);
      continue;
    }
    const title = typeof material.title === 'string' ? material.title.trim() : '';
    if (!title) {
      errors.push(`missing title for ${material.id}`);
      continue;
    }

    // `content` is plain text; the structured lesson stays in the client bundle.
    // Joining theory bullets keeps the stored text readable without inventing markup.
    const theory = Array.isArray(material.theory) ? material.theory.filter(line => typeof line === 'string') : [];
    const content = [material.summary, ...theory].filter(line => typeof line === 'string' && line.trim()).join('\n\n');
    if (!content) {
      errors.push(`no summary or theory to store for ${material.id}`);
      continue;
    }

    rows.push({
      id: stableUuid(`material:${material.id}`),
      topicKey: `${subject}::${title}`,
      subject,
      topic: title,
      title,
      summary: typeof material.summary === 'string' ? material.summary : null,
      content,
      reading_time: null,
      source_url: null,
    });
  }

  return { errors, rows, skipped };
}

function renderImport(questions, materials) {
  const topicKeys = new Map();
  for (const row of [...questions.rows, ...materials.rows]) {
    if (!topicKeys.has(row.topicKey)) {
      topicKeys.set(row.topicKey, {
        id: stableUuid(`topic:${row.topicKey}`),
        subject: row.subject,
        topic: row.topic,
      });
    }
  }
  const topicValues = [...topicKeys.values()].map(topic =>
    `  (${sqlText(topic.id)}, (select id from public.subjects where name = ${sqlText(topic.subject)}),` +
    ` ${sqlText(topic.topic)})`);

  const questionValues = questions.rows.map(row => {
    const opts = row.options;
    const pad = i => sqlText(opts[i] ?? null);
    return `  (${sqlText(row.id)}, ${sqlText(topicKeys.get(row.topicKey).id)},` +
      ` ${sqlText(row.question_text)}, ${pad(0)}, ${pad(1)}, ${pad(2)}, ${pad(3)}, ${pad(4)},` +
      ` ${sqlText(row.correct_answer)}, ${sqlText(row.explanation)}, ${row.difficulty}, ${sqlText(row.source)})`;
  });

  const materialValues = materials.rows.map(row =>
    `  (${sqlText(row.id)}, ${sqlText(topicKeys.get(row.topicKey).id)}, ${sqlText(row.title)},` +
    ` ${sqlText(row.summary)}, ${sqlText(row.content)})`);

  const sections = [];
  if (topicValues.length) {
    sections.push(`-- Topics first: questions.topic_id and materials.topic_id reference topics(id).
-- Deterministic uuids mean re-running this file cannot duplicate a topic.
insert into public.topics (id, subject_id, name)
values
${topicValues.join(',\n')}
on conflict (id) do nothing;
`);
  }
  if (questionValues.length) {
    sections.push(`insert into public.questions
  (id, topic_id, question_text, option_a, option_b, option_c, option_d, option_e,
   correct_answer, explanation, difficulty, source)
values
${questionValues.join(',\n')}
on conflict (id) do nothing;
`);
  }
  if (materialValues.length) {
    sections.push(`insert into public.materials (id, topic_id, title, summary, content)
values
${materialValues.join(',\n')}
on conflict (id) do nothing;
`);
  }

  return `-- Generated by supabase/scripts/build_question_import.cjs from content/exam-bank.json.
-- Do not edit by hand; run the script with --write instead.
--
-- Only entries whose source.review is "verified" and whose subject maps to one of
-- the 8 rows in public.subjects are included. The import is idempotent (stable uuid
-- per catalogue slug + ON CONFLICT DO NOTHING) and never deletes anything.
--
-- Generated rows in this build: ${questions.rows.length} questions, ${materials.rows.length} materials
--                             (${topicKeys.size} topics to create)
--
-- Review this file before applying it. Applying it is a separate, approved step:
--   psql "$CERDASKU_DB_URL" -f supabase/import/questions_from_catalog.sql

begin;

${sections.join('\n') || '-- Nothing to import: no catalogue entry is both mapped and verified.'}
commit;
`;
}

function main() {
  const args = new Set(process.argv.slice(2));
  const allowed = new Set(['--check', '--write']);
  if ([...args].some(arg => !allowed.has(arg))) {
    console.error('Usage: node supabase/scripts/build_question_import.cjs [--check|--write]');
    process.exitCode = 2;
    return;
  }
  let catalog;
  try {
    catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  } catch (_) {
    console.error('Unable to read or parse content/exam-bank.json.');
    process.exitCode = 2;
    return;
  }

  const result = build(catalog);
  const materials = buildMaterials(catalog);
  const errors = [...result.errors, ...materials.errors];
  if (errors.length) {
    console.error(`Import build failed with ${errors.length} error(s):`);
    for (const error of errors.slice(0, 20)) console.error(`  - ${error}`);
    if (errors.length > 20) console.error(`  ... and ${errors.length - 20} more`);
    process.exitCode = 1;
    return;
  }

  const skippedText = [...result.skipped.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, count]) => `    ${label}: ${count}`)
    .join('\n');
  const topicCount = new Set([...result.rows, ...materials.rows].map(row => row.topicKey)).size;
  console.log(`importable questions: ${result.rows.length}, materials: ${materials.rows.length}` +
    ` (topics to create: ${topicCount})`);
  const materialsSkipped = [...materials.skipped.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, count]) => `    ${label}: ${count}`)
    .join('\n');
  if (skippedText) console.log(`skipped questions:\n${skippedText}`);
  if (materialsSkipped) console.log(`skipped materials:\n${materialsSkipped}`);

  if (args.has('--check')) {
    const current = fs.existsSync(outputPath) ? fs.readFileSync(outputPath, 'utf8') : '';
    if (current !== result.sql) {
      console.error('supabase/import/questions_from_catalog.sql is stale; run with --write.');
      process.exitCode = 1;
    }
    return;
  }
  if (args.has('--write')) {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, result.sql);
    console.log(`wrote ${path.relative(root, outputPath)}`);
  }
}

if (require.main === module) main();
module.exports = { build, buildMaterials, renderImport, stableUuid, SUBJECT_MAP };
