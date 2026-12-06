const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const catalog = require('../../content/exam-bank.json');
const generated = require('../exam-bank.js');
const { validateCatalog } = require('../scripts/catalog-validator.cjs');

const question = id => catalog.questions.find(q => q.id === id);
const answer = id => {
  const q = question(id);
  assert.ok(q, `missing question ${id}`);
  return q.options[q.answer.charCodeAt(0) - 65];
};
const copy = value => JSON.parse(JSON.stringify(value));

test('shared catalogue is valid, browser copy is identical, and both solution methods have limits', () => {
  assert.deepEqual(validateCatalog(catalog), []);
  assert.deepEqual(generated, catalog);
  assert.equal(catalog.questions.filter(q => q.collection === 'sma').length, 270);
  for (const grade of ['X', 'XI', 'XII']) assert.equal(catalog.questions.filter(q => q.collection === 'sma' && q.grade === grade).length, 90);
  assert.equal(catalog.questions.filter(q => q.collection === 'ptn').length, 157);
  assert.equal(catalog.questions.filter(q => q.collection === 'osn').length, 150);
  assert.equal(catalog.questions.filter(q => q.collection === 'literacy').length, 50);
  assert.equal(catalog.materials.length, 153);
  for (const collection of ['literacy','ptn','osn']) assert.equal(catalog.materials.filter(m => m.collection === collection).length, 50);
  assert.equal(new Set(catalog.questions.filter(q => q.collection === 'osn').map(q => q.subject)).size, 9);
  for (const q of catalog.questions) {
    assert.ok(q.general.length > 0 && q.quick.length > 0 && q.quickCondition);
  }
});

test('catalogue IDs do not collide with short-practice IDs shared by web and Android', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const block = html.match(/const questions=\[([\s\S]*?)\];\nconst navItems=/);
  assert.ok(block);
  const shortIds = [...block[1].matchAll(/\bid:'([a-z0-9-]+)'/g)].map(match => match[1]);
  assert.ok(shortIds.length >= 3);
  const ids = new Set([...catalog.questions, ...catalog.materials].map(item => item.id));
  for (const id of shortIds) assert.equal(ids.has(id), false, `ID collision: ${id}`);
});

test('original examples never pretend to be official exam questions or have fabricated years', () => {
  for (const item of [...catalog.questions, ...catalog.materials].filter(item => item.source.kind === 'original')) {
    assert.equal(item.source.exam, null);
    assert.equal(item.source.year, null);
  }
});

test('a licensed archive requires exam name, year, HTTPS source, licence and reuse rights', () => {
  const sample = copy(catalog);
  sample.questions[0].source = {
    kind: 'licensed', exam: 'UMPTN', year: 1997, name: 'Sumber contoh untuk tes',
    url: 'https://example.test/archive', license: 'Izin contoh untuk tes',
    rights: 'Penggunaan diberikan untuk tes', review: 'draft',
  };
  assert.deepEqual(validateCatalog(sample), []);
  sample.questions[0].source.rights = '';
  sample.questions[0].source.url = 'javascript:alert(1)';
  sample.questions[0].source.year = null;
  const errors = validateCatalog(sample).join('\n');
  assert.match(errors, /year/);
  assert.match(errors, /rights/);
  assert.match(errors, /https/);
});

test('verified content records a reviewer and a valid review date', () => {
  const sample = copy(catalog);
  sample.questions[0].source.review = 'verified';
  assert.match(validateCatalog(sample).join('\n'), /reviewer/);
  sample.questions[0].source.reviewer = 'Guru peninjau';
  sample.questions[0].source.reviewedAt = '2026-02-30';
  assert.match(validateCatalog(sample).join('\n'), /review date/);
  sample.questions[0].source.reviewedAt = '2026-12-05';
  assert.deepEqual(validateCatalog(sample), []);
});

test('validator rejects fabricated official labels, duplicate ids, missing methods and invalid keys', () => {
  const sample = copy(catalog);
  sample.questions[0].source.exam = 'UMPTN';
  sample.questions[0].source.year = 1999;
  sample.questions[1].id = sample.questions[0].id;
  sample.questions[2].general = [];
  sample.questions[3].quickCondition = '';
  sample.questions[4].answer = 'Z';
  const errors = validateCatalog(sample).join('\n');
  assert.match(errors, /original examples must not claim/);
  assert.match(errors, /duplicate id/);
  assert.match(errors, /general solution/);
  assert.match(errors, /quick-method conditions/);
  assert.match(errors, /answer must identify/);
  assert.deepEqual(validateCatalog({ schemaVersion: 99 }), ['catalog: unsupported schemaVersion']);
});

test('PTN sample answer keys agree with independent calculations', () => {
  assert.equal(answer('ptn-kuadrat'), String(2 ** 2 + 5 ** 2));
  assert.equal(answer('ptn-peluang'), '3/5'); // 6 different-colour pairs out of C(5,2)=10.
  assert.equal(answer('ptn-barisan'), String(Array.from({ length: 20 }, (_, i) => 2 + 3 * i).reduce((a, b) => a + b, 0)));
  assert.equal(answer('ptn-himpunan'), String(24 + 18 - 6));
  assert.equal(answer('ptn-jatuh'), `${Math.sqrt(2 * 80 / 10)} s`);
  assert.equal(answer('ptn-paralel'), `${12 / 6 + 12 / 3} A`);
  assert.equal(answer('ptn-stoikiometri'), '3 mol');
  assert.equal(answer('ptn-genetika'), '1/4');
  assert.equal(answer('ptn-logika'), 'Rani tidak lulus seleksi');
});

test('OSN sample answer keys agree with independent calculations', () => {
  assert.equal(answer('osn-modulo'), String(2n ** 100n % 7n));
  const multiples = Array.from({ length: 1000 }, (_, i) => i + 1).filter(n => n % 6 === 0 || n % 10 === 0);
  assert.equal(answer('osn-inklusi'), String(multiples.length));
  const digits = [1, 2, 3, 4, 5];
  let fourDigits = 0;
  for (const a of digits) for (const b of digits) for (const c of digits) for (const d of digits) {
    if (new Set([a, b, c, d]).size === 4 && d === 5) fourDigits++;
  }
  assert.equal(answer('osn-digit'), String(fourDigits));
  let solutions = 0;
  for (let x = 1; x <= 17; x++) for (let y = 1; y <= 17; y++) if (2 * x + 3 * y === 17) solutions++;
  assert.equal(answer('osn-diofantin'), String(solutions));
  assert.equal(answer('osn-gerak'), '5 : 1');
  assert.equal(answer('osn-pereaksi'), `${Math.min(4 / 2, 3 / 3) * 2} mol`);
  assert.equal(answer('osn-dihibrid'), '3/16');
  assert.equal(answer('osn-astronomi'), '1/4');
  assert.equal(answer('osn-ekonomi'), (Math.abs((-10 / 95) / (2 / 11))).toFixed(2).replace('.', ','));
  assert.equal(answer('osn-geografi'), `${8 * 250000 / 100000} km`);
  assert.equal(answer('osn-kebumian'), `${Math.round(70 / (1 / 3.5 - 1 / 6))} km`);
  const values = Array.from({ length: 64 }, (_, i) => i * 2);
  const count = target => {
    let lo = 0, hi = values.length - 1, checks = 0;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      checks++;
      if (values[mid] === target) return checks;
      if (values[mid] < target) lo = mid + 1; else hi = mid - 1;
    }
    return checks;
  };
  const absent = [-1, ...values.map(n => n + 1)];
  assert.equal(answer('osn-binary-search'), String(Math.max(...absent.map(count))));
});

test('Android bundles the shared catalogue, grade collection and context-aware trick screen', () => {
  const project = path.resolve(__dirname, '../..');
  const gradle = fs.readFileSync(path.join(project, 'android/app/build.gradle.kts'), 'utf8');
  const activity = fs.readFileSync(path.join(project, 'android/app/src/main/java/id/cerdasku/MainActivity.kt'), 'utf8');
  const screen = fs.readFileSync(path.join(project, 'android/app/src/main/java/id/cerdasku/ui/ExamCatalogScreen.kt'), 'utf8');
  assert.match(gradle, /assets\.srcDir\(rootProject\.file\("\.\.\/content"\)\)/);
  assert.match(screen, /assets\.open\("exam-bank\.json"\)/);
  assert.match(activity, /"Latihan" -> ExamCatalogScreen\(collection = "sma", audio = audio, onContext = selectCatalogQuestion/);
  assert.match(activity, /"UMPTN" -> ExamCatalogScreen\(collection = "ptn", audio = audio, onContext = selectCatalogQuestion/);
  assert.match(activity, /"OSN" -> ExamCatalogScreen\(collection = "osn", audio = audio, onContext = selectCatalogQuestion/);
  assert.match(activity, /SubjectCard\("↗", "Fisika"[^\n]+\{ onStart\(1\) \}/);
  assert.match(activity, /context = activeTrick/);
  assert.doesNotMatch(activity, /TrickScreen\(onSpeak = \{ speak\("Untuk persamaan kuadrat/);
  assert.match(screen, /grade == "Semua kelas" \|\| item.grade == grade/);
  assert.match(screen, /onContext\(item.asTrick\(\)\)/);
});

test('Android and web share the original learning illustration and expose local guide paths', () => {
  const project = path.resolve(__dirname, '../..');
  const activity = fs.readFileSync(path.join(project, 'android/app/src/main/java/id/cerdasku/MainActivity.kt'), 'utf8');
  const webImage = fs.readFileSync(path.join(project, 'demo/assets/jelajah-belajar.jpg'));
  const androidImage = fs.readFileSync(path.join(project, 'android/app/src/main/res/drawable/jelajah_belajar.jpg'));
  assert.deepEqual(androidImage, webImage);
  assert.match(activity, /painterResource\(id = R\.drawable\.jelajah_belajar\)/);
  assert.match(activity, /guideVisible = true[\s\S]*guideRequested = true/);
  assert.match(activity, /onOpenCatalog\("Latihan"\)/);
  assert.match(activity, /onOpenCatalog\("UMPTN"\)/);
  assert.match(activity, /onOpenCatalog\("OSN"\)/);
  assert.match(activity, /SubjectCard\("✿", "Biologi"[^\n]+\{ onStart\(2\) \}/);
  assert.match(activity, /SubjectCard\("“”", "Literasi"[^\n]+\{ onStart\(3\) \}/);
});

test('all current examples have explicit, valid how/why links and future records may omit them', () => {
  assert.equal(catalog.questions.length, 627);
  for (const q of catalog.questions) {
    assert.ok(q.comparison?.length, `missing authored link for ${q.id}`);
    for (const link of q.comparison) {
      assert.ok(link.general.every(i => Number.isInteger(i) && i >= 0 && i < q.general.length), q.id);
      assert.ok(link.quick.every(i => Number.isInteger(i) && i >= 0 && i < q.quick.length), q.id);
      assert.ok(link.how.trim() && link.why.trim(), q.id);
    }
  }
  const fall = question('ptn-jatuh');
  assert.match(fall.comparison[0].why, /½gt².*5t²/);
  assert.deepEqual(fall.comparison[1].general, [1]);
  assert.deepEqual(fall.comparison[1].quick, [1]);
  assert.match(question('latihan-sma-xii-xii-ohm-1').comparison[0].why, /hasil kali arus dan hambatan/);
  assert.match(question('kurasi-osn-kepler').comparison[0].why, /√\(4³\) = 8/);
  const withoutLinks = copy(catalog);
  delete withoutLinks.questions[0].comparison;
  delete withoutLinks.questions[0].comparisonDepth;
  assert.deepEqual(validateCatalog(withoutLinks), [], 'an unreviewed new record may omit mappings');
});

test('validator rejects missing explanations, duplicate and out-of-range step links', () => {
  const sample = copy(catalog);
  sample.questions[0].comparison = [
    { general: [0, 0], quick: [0], how: 'Bagaimana', why: 'Mengapa' },
    { general: [99], quick: [-1], how: 'Bagaimana', why: '' },
  ];
  const errors = validateCatalog(sample).join('\n');
  assert.match(errors, /comparison\[0\]/);
  assert.match(errors, /comparison\[1\]/);
  sample.questions[0].comparison = [];
  assert.match(validateCatalog(sample).join('\n'), /at least one relationship/);
});

test('Nara image is shared by web and Android and both expose a local tutor', () => {
  const project = path.resolve(__dirname, '../..');
  const web = fs.readFileSync(path.join(project, 'demo/assets/nara-tutor.jpg'));
  const android = fs.readFileSync(path.join(project, 'android/app/src/main/res/drawable/nara_tutor.jpg'));
  assert.deepEqual(web, android);
  assert.ok(web.length > 1000);
  const native = fs.readFileSync(path.join(project, 'android/app/src/main/java/id/cerdasku/ui/NaraScreen.kt'), 'utf8');
  assert.match(native, /R\.drawable\.nara_tutor/);
  assert.match(native, /NaraMemoryStore/);
  assert.match(native, /playTutor/);
  assert.doesNotMatch(native, /Rekaman tambahan/);
});

test('web and Android expose platform TTS without the removed extra-recording UI', () => {
  const project = path.resolve(__dirname, '../..');
  const comparison = fs.readFileSync(path.join(project, 'demo/comparison-ui.js'), 'utf8');
  const speech = fs.readFileSync(path.join(project, 'android/app/src/main/java/id/cerdasku/ui/SpeechNarration.kt'), 'utf8');
  const comparisonView = fs.readFileSync(path.join(project, 'android/app/src/main/java/id/cerdasku/ui/ComparisonView.kt'), 'utf8');
  const manifest = fs.readFileSync(path.join(project, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(comparison, /SpeechSynthesisUtterance/);
  assert.match(comparison, /suara sintetis Bahasa Indonesia/);
  assert.match(speech, /TextToSpeech/);
  assert.match(speech, /Locale\("id", "ID"\)/);
  assert.match(manifest, /android\.intent\.action\.TTS_SERVICE/);
  assert.doesNotMatch(comparison, /Rekaman tambahan \(opsional\)/);
  assert.doesNotMatch(comparisonView, /HumanAudioControls/);
});

test('detailed quadratic derivations explain factor expansion, coefficients, identity and answer for every variant', () => {
  const { rootSquaresComparison } = require('../scripts/comparison-explanations.cjs');
  const rows = [question('ptn-kuadrat'), ...catalog.questions.filter(q => q.generation?.template === 'ptn-root-squares')];
  assert.equal(rows.length, 7);
  for (const row of rows) {
    const first = row.id === 'ptn-kuadrat' ? 2 : row.generation.variant;
    const second = row.id === 'ptn-kuadrat' ? 5 : first + 1;
    const sum = first + second, product = first * second;
    assert.equal(row.comparisonDepth, 'detailed');
    assert.deepEqual(row.comparison, rootSquaresComparison(first, second, row.id === 'ptn-kuadrat' ? 1 : 0));
    assert.equal(Number(row.options[row.answer.charCodeAt(0) - 65]), first * first + second * second);
    assert.match(row.comparison[0].why, new RegExp(`x² − ${sum}x \\+ ${product}`));
    assert.match(row.comparison[1].why, /a\(x − x₁\)\(x − x₂\).*ax₁x₂/);
    assert.match(row.comparison[2].why, /−b\/a.*c\/a/);
    assert.match(row.comparison[3].why, /\(x₁ \+ x₂\)².*2x₁x₂/);
    assert.match(row.comparison[4].why, new RegExp(`= ${first * first + second * second}`));
    assert.ok(row.comparison.every(link => link.speech?.length > 40));
  }
});

test('detailed labels require complete authored speech, while summary and absent links remain supported', () => {
  const sample = copy(catalog);
  sample.questions[0].comparison[0].speech = '';
  assert.match(validateCatalog(sample).join('\n'), /speech.*required/);
  sample.questions[0].comparison[0].speech = 'x'.repeat(2001);
  assert.match(validateCatalog(sample).join('\n'), /speech.*2000/);
  sample.questions[0].comparisonDepth = 'automatic';
  assert.match(validateCatalog(sample).join('\n'), /comparisonDepth/);
  delete sample.questions[0].comparison;
  sample.questions[0].comparisonDepth = 'detailed';
  assert.match(validateCatalog(sample).join('\n'), /requires authored relationships/);
  delete sample.questions[0].comparisonDepth;
  assert.deepEqual(validateCatalog(sample), []);
});

test('OSN materials have explicitly authored comparisons with valid theory and strategy references', () => {
  assert.equal(catalog.materials.length, 153);
  for (const collection of ['literacy','ptn','osn']) assert.equal(catalog.materials.filter(m => m.collection === collection).length, 50);
  for (const material of catalog.materials) {
    assert.ok(material.comparison?.length, material.id);
    for (const link of material.comparison) {
      assert.ok(link.general.every(index => index >= 0 && index < material.theory.length), material.id);
      assert.ok(link.quick.every(index => index >= 0 && index < material.quick.length), material.id);
      assert.ok(link.how && link.why, material.id);
    }
  }
  const material = catalog.materials.find(m => m.id === 'osn-materi-kebumian');
  assert.match(material.comparison[0].why, /5\/42.*8,4Δt/);
  const invalid = copy(catalog);
  invalid.materials[0].comparison[0].general = [99];
  assert.match(validateCatalog(invalid).join('\n'), /materials\[0\]\.comparison\[0\]/);
});

test('Android session progress counts checked catalogue and short answers without invented statistics', () => {
  const project = path.resolve(__dirname, '../..');
  const activity = fs.readFileSync(path.join(project, 'android/app/src/main/java/id/cerdasku/MainActivity.kt'), 'utf8');
  const screen = fs.readFileSync(path.join(project, 'android/app/src/main/java/id/cerdasku/ui/ExamCatalogScreen.kt'), 'utf8');
  assert.match(activity, /recordAttempt\(question.id, picked == question.correct\)/);
  assert.match(screen, /onAttempt\(item.id, selected == answerIndex\)/);
  assert.match(activity, /SessionProgressSaver/);
  assert.doesNotMatch(activity, /mutableIntStateOf\(240\)|72%|32 soal dicoba|🔥 6/);
});

test('six additional templates and three OSN materials contain explicit spoken derivations', () => {
  const { detailedTemplate, materialDetails } = require('../scripts/detailed-explanations.cjs');
  const expected = {
    'x-linear': n => n + 2,
    'x-arithmetic': n => n + 16,
    'x-system': n => n + 2,
    'xi-dilution': n => 20 * n,
    'ptn-fall': n => n,
    'osn-modular-cycle': n => Number(2n ** BigInt(n + 4) % 7n),
  };
  const rows = catalog.questions.filter(q => Object.hasOwn(expected, q.generation?.template));
  assert.equal(rows.length, 36);
  for (const q of rows) {
    const n = q.generation.variant;
    const detail = detailedTemplate(q.generation.template, n, q.general, q.quick);
    assert.equal(q.comparisonDepth, 'detailed', q.id);
    assert.deepEqual(q.comparison, detail.comparison, q.id);
    assert.equal(Number(q.options[q.answer.charCodeAt(0) - 65]), expected[q.generation.template](n), q.id);
    assert.ok(q.comparison.length >= 3 && q.comparison.every(link => link.speech.length > 45), q.id);
    assert.ok(q.conditionSpeech.length > 30, q.id);
  }
  for (const [id, detail] of Object.entries(materialDetails)) {
    const m = catalog.materials.find(item => item.id === id);
    assert.equal(m.comparisonDepth, 'detailed', id);
    assert.deepEqual(m.comparison, detail.comparison, id);
    assert.ok(m.comparison.every(link => link.speech.length > 45), id);
  }
  assert.equal(Number(2n ** 100n % 7n), 2);
  assert.equal((1/4) * (3/4), 3/16);
  assert.deepEqual([1,2,3].map(n => n*n-(n-1)*(n-1)), [1,3,5]);
});

test('Studio link works on the API mount, a nested static site and local files', () => {
  const vm = require('node:vm');
  const code = fs.readFileSync(path.join(__dirname, '../catalog-ui.js'), 'utf8');
  for (const [protocol, pathname, expected] of [
    ['https:', '/demo/', '/studio/'],
    ['http:', '/demo/index.html', '/studio/'],
    ['https:', '/CerdasKu-AI/cerdasku-ai-mvp/cerdasku-ai/demo/', '../admin-dashboard/index.html'],
    ['file:', '/some/folder/demo/index.html', '../admin-dashboard/index.html'],
  ]) {
    const window = { location:{protocol,pathname} };
    vm.runInNewContext(code,{window});
    assert.equal(window.CerdasKuCatalogUI.studioHref(),expected,`${protocol} ${pathname}`);
  }
});
