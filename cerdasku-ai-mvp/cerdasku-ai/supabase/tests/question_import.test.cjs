'use strict';

// Guards supabase/scripts/build_question_import.cjs.
//
// The point of this builder is refusal: it must never guess a subject mapping and
// must never import unreviewed content. These tests pin both behaviours, plus the
// fact that the generated file is committed in sync with the catalogue.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build, buildMaterials, renderImport, stableUuid, SUBJECT_MAP } = require('../scripts/build_question_import.cjs');

const root = path.resolve(__dirname, '../..');
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'content/exam-bank.json'), 'utf8'));

const verified = (id, subject, extra = {}) => ({
  id, collection: 'sma', subject, topic: `Topik ${id}`, prompt: `Soal ${id}?`,
  options: ['satu', 'dua', 'tiga', 'empat'], answer: 'B',
  source: { kind: 'original', name: 'uji', review: 'verified', reviewer: 'x', reviewedAt: '2026-12-10' },
  ...extra,
});

test('the real catalogue currently imports nothing, and that is reported honestly', () => {
  const questions = build(catalog);
  assert.deepEqual(questions.errors, []);
  assert.equal(questions.rows.length, 0, 'every bundled question is still an unreviewed draft');
  assert.ok(questions.skipped.get('unreviewed') > 0, 'the skip reason must be visible, not silent');

  const materials = buildMaterials(catalog);
  assert.deepEqual(materials.errors, []);
  assert.equal(materials.rows.length, 0, 'every bundled material is still an unreviewed draft too');
  assert.ok(materials.skipped.get('unreviewed') > 0);
});

test('an unmapped subject label fails the build instead of guessing', () => {
  const result = build({ questions: [verified('x1', 'Antariksa Terapan')] });
  assert.equal(result.rows.length, 0);
  assert.ok(result.errors.some(error => /unmapped subject label/.test(error)), JSON.stringify(result.errors));
});

test('a mapped subject is filed under the mapped row, not the closest name', () => {
  const result = build({ questions: [verified('x2', 'Literasi Bahasa Inggris')] });
  assert.deepEqual(result.errors, []);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].subject, 'Bahasa Inggris');
  assert.match(result.sql, /insert into public\.topics/);
  assert.match(result.sql, /where name = 'Bahasa Inggris'/);
});

test('labels with no honest counterpart stay out even when reviewed', () => {
  const result = build({ questions: [verified('x3', 'Astronomi'), verified('x4', 'Matematika')] });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rows.map(row => row.subject), ['Matematika'],
    'Astronomy must not be smuggled into another subject');
  assert.equal(result.skipped.get('Astronomi'), 1);
});

test('rejects answers that do not fit the stored char(1) A-E column', () => {
  const bad = [
    verified('b1', 'Fisika', { options: ['a', 'b', 'c'], answer: 'B' }),      // 3 options
    verified('b2', 'Fisika', { answer: 'F' }),                                // out of range
    verified('b3', 'Fisika', { answer: 'D', options: ['a', 'b', 'c'] }),      // past last option
    verified('b4', 'Fisika', { prompt: '   ' }),                              // empty prompt
    verified('b5', 'Fisika', { topic: '   ' }),                               // no topic to attach to
  ];
  const result = build({ questions: bad });
  assert.equal(result.rows.length, 0);
  assert.equal(result.errors.length, 5, JSON.stringify(result.errors));
});

test('accepts a numeric answer index and normalises it to a letter', () => {
  const result = build({ questions: [verified('n1', 'Kimia', { answer: 2 })] });
  assert.deepEqual(result.errors, []);
  assert.equal(result.rows[0].correct_answer, 'C');
});

test('stable uuids are deterministic, valid v5-shaped uuids', () => {
  const once = stableUuid('ptn-kuadrat');
  assert.equal(once, stableUuid('ptn-kuadrat'));
  assert.notEqual(once, stableUuid('ptn-kuadrat '));
  assert.match(once, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('the committed import file matches the current catalogue', () => {
  const result = build(catalog);
  const generated = path.join(root, 'supabase/import/questions_from_catalog.sql');
  const current = fs.existsSync(generated) ? fs.readFileSync(generated, 'utf8') : '';
  assert.equal(current, result.sql, 'run: node supabase/scripts/build_question_import.cjs --write');
});

test('every catalogue subject label is classified explicitly', () => {
  const labels = new Set(catalog.questions.map(question => question.subject));
  const missing = [...labels].filter(label => !Object.hasOwn(SUBJECT_MAP, label));
  assert.deepEqual(missing, [], 'a new catalogue label must be mapped or explicitly null');
});

const verifiedMaterial = (id, subject, extra = {}) => ({
  id, collection: 'sma', subject, title: `Materi ${id}`,
  summary: `Ringkasan ${id}.`, theory: ['Poin satu.', 'Poin dua.'],
  source: { kind: 'original', name: 'uji', review: 'verified', reviewer: 'x', reviewedAt: '2026-12-10' },
  ...extra,
});

test('materials obey the same refusal rules as questions', () => {
  const mixed = buildMaterials({ materials: [
    verifiedMaterial('m1', 'Matematika'),
    verifiedMaterial('m2', 'Astronomi'),      // no honest subject row
    verifiedMaterial('m3', 'Matematika', { source: { kind: 'original', name: 'x', review: 'draft' } }),
    verifiedMaterial('m4', 'Matematika', { title: '  ' }),
    verifiedMaterial('m5', 'Matematika', { summary: '', theory: [] }),
    // @ts-ignore deliberate: a label nobody mapped
    verifiedMaterial('m6', 'Astrofisika Terapan'),
  ] });
  assert.deepEqual(mixed.rows.map(row => row.title), ['Materi m1']);
  assert.equal(mixed.skipped.get('Astronomi'), 1);
  assert.equal(mixed.skipped.get('unreviewed'), 1);
  assert.equal(mixed.errors.length, 3, JSON.stringify(mixed.errors));
});

test('material content joins summary and theory so the stored text is readable', () => {
  const { rows } = buildMaterials({ materials: [verifiedMaterial('m7', 'Fisika')] });
  assert.equal(rows[0].content, 'Ringkasan m7.\n\nPoin satu.\n\nPoin dua.');
  assert.equal(rows[0].summary, 'Ringkasan m7.');
});

test('a material gets its own topic, and a question with the same label shares it', () => {
  const questions = build({ questions: [verified('q1', 'Biologi', { topic: 'Genetika' })] });
  const materials = buildMaterials({ materials: [verifiedMaterial('m8', 'Biologi', { title: 'Genetika' })] });
  const sql = renderImport(questions, materials);
  const topicInserts = sql.match(/insert into public\.topics/g) || [];
  assert.equal(topicInserts.length, 1, 'one topic block');
  assert.equal((sql.match(/Genetika/g) || []).length >= 1, true);
  // The shared topic appears once as a row, not twice.
  const topicsBlock = sql.split('insert into public.topics (id, subject_id, name)\nvalues\n')[1].split('\non conflict')[0];
  const topicRows = topicsBlock.split('\n').filter(line => line.trim().startsWith('('));
  assert.equal(topicRows.length, 1, JSON.stringify(topicRows));
});

// Proves the generated SQL is not merely plausible text: apply the real schema,
// flip three catalogue questions to "verified", rebuild, and run the SQL.
test('generated SQL actually inserts into the real schema and is idempotent', async t => {
  const { PGlite } = require('@electric-sql/pglite');
  const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
  const db = new PGlite({ extensions: { pgcrypto } });
  t.after(() => db.close());
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create role supabase_auth_admin nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.role() returns text language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role;
    grant usage on schema public to anon, authenticated;
    grant usage on schema auth to supabase_auth_admin;
  `);
  const migrations = path.resolve(__dirname, '../migrations');
  for (const file of fs.readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(path.join(migrations, file), 'utf8'));
  }

  // Pick questions whose subject maps to a real row so the insert can resolve it.
  const mapped = catalog.questions
    .filter(question => SUBJECT_MAP[question.subject])
    .slice(0, 3)
    .map(question => ({
      ...question,
      source: { ...question.source, review: 'verified', reviewer: 'uji', reviewedAt: '2026-12-10' },
    }));
  assert.equal(mapped.length, 3);

  const result = build({ questions: mapped });
  assert.deepEqual(result.errors, []);

  const mappedMaterials = catalog.materials
    .filter(material => SUBJECT_MAP[material.subject])
    .slice(0, 2)
    .map(material => ({
      ...material,
      source: { ...material.source, review: 'verified', reviewer: 'uji', reviewedAt: '2026-12-10' },
    }));
  assert.equal(mappedMaterials.length, 2, 'the catalogue must contain mappable materials');
  const materialResult = buildMaterials({ materials: mappedMaterials });
  assert.deepEqual(materialResult.errors, []);
  assert.equal(materialResult.rows.length, 2);

  assert.equal(result.rows.length, 3);
  const sql = renderImport(result, materialResult);
  await db.exec(sql);
  const inserted = await db.query('select count(*)::int as n from public.questions');
  assert.ok(inserted.rows[0].n >= 3 + 4, 'the four seed questions stay and three arrive');
  const materialsIn = await db.query('select count(*)::int as n from public.materials');
  assert.ok(materialsIn.rows[0].n >= 2, 'materials land in their own table');
  const joined = await db.query(`select count(*)::int as n from public.materials m
    join public.topics t on t.id = m.topic_id join public.subjects s on s.id = t.subject_id
    where s.name is not null`);
  assert.equal(joined.rows[0].n, materialsIn.rows[0].n, 'every material resolves subject via its topic');

  // Idempotent: running it twice must not duplicate or throw.
  await db.exec(sql);
  const again = await db.query('select count(*)::int as n from public.questions');
  assert.equal(again.rows[0].n, inserted.rows[0].n);
  const materialsAgain = await db.query('select count(*)::int as n from public.materials');
  assert.equal(materialsAgain.rows[0].n, materialsIn.rows[0].n);
  const topics = await db.query('select count(*)::int as n from public.topics');
  const topicsAgain = await (async () => { await db.exec(sql); return db.query('select count(*)::int as n from public.topics'); })();
  assert.equal(topicsAgain.rows[0].n, topics.rows[0].n, 'topics are not duplicated either');
});
