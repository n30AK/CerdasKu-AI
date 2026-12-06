'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bank = require('../../content/exam-bank.json');
const { validateCatalog } = require('../scripts/catalog-validator.cjs');
const { preserveReview } = require('../scripts/review-preservation.cjs');
const byId = new Map(bank.questions.map(item => [item.id, item]));
const answer = id => {
  const q = byId.get(id);
  assert.ok(q, `missing ${id}`);
  return q.options[q.answer.charCodeAt(0) - 65];
};

test('50 distinct readings, 50 SNBT lessons and 50 OSN lessons contain real teaching and linked original practice', () => {
  assert.deepEqual(validateCatalog(bank), []);
  const added = bank.materials.filter(m => m.generation?.set === 'original-library-v1');
  const addedQuestions = bank.questions.filter(q => q.generation?.set === 'original-library-v1');
  assert.equal(added.length, 123);
  assert.equal(addedQuestions.length, 123);
  assert.equal(new Set(added.map(m => m.title.toLocaleLowerCase('id-ID'))).size, added.length);
  assert.equal(new Set(added.map(m => m.lesson.sections.map(s => s.paragraphs.join(' ')).join(' '))).size, added.length);
  assert.equal(new Set(addedQuestions.map(q => q.prompt)).size, addedQuestions.length);
  const reading = bank.materials.filter(m => m.collection === 'literacy');
  const ptn = bank.materials.filter(m => m.collection === 'ptn');
  const osn = bank.materials.filter(m => m.collection === 'osn');
  assert.equal(reading.length, 50); assert.equal(ptn.length, 50); assert.equal(osn.length, 50);
  assert.equal(new Set(reading.map(m => m.subject)).size, 6);
  assert.equal(new Set(ptn.map(m => m.subject)).size, 7);
  assert.equal(new Set(osn.map(m => m.subject)).size, 9);
  const linked = new Set();
  for (const m of added) {
    assert.ok(m.lesson.sections.length >= 2, m.id);
    assert.ok(m.lesson.sections.every(section => section.paragraphs.join(' ').length >= 95), m.id);
    assert.ok(m.lesson.example.prompt.length && m.lesson.example.explanation.length >= 14, m.id);
    assert.ok(m.lesson.pitfalls[0].length >= 35 && m.quickCondition.length >= 35, m.id);
    assert.ok(m.references.length && m.practiceIds.length === 1, m.id);
    const q = byId.get(m.practiceIds[0]);
    assert.ok(q && !linked.has(q.id), m.id); linked.add(q.id);
    assert.equal(q.subject, m.subject); assert.equal(q.collection, m.collection);
    assert.equal(q.track || null, m.track || null);
    assert.notEqual(q.prompt, m.lesson.example.prompt);
    assert.ok(q.general[0].length >= 25 && q.quick[0].length >= 20, q.id);
    for (const item of [m, q]) {
      assert.equal(item.source.kind, 'original');
      assert.equal(item.source.review, 'draft');
      assert.equal(item.source.year, null); assert.equal(item.source.exam, null);
      assert.equal(item.comparisonDepth, 'summary');
      assert.ok(item.comparison[0].speech.length >= 25);
    }
  }
  const positions = new Set(addedQuestions.map(q => q.answer));
  assert.deepEqual([...positions].sort(), ['A','B','C','D']);
  for (const q of addedQuestions) {
    // The generator rotates options, so explanations must not assume an answer's position.
    const explanations = [...q.general, ...q.quick, ...q.comparison.flatMap(c => [c.how, c.why, c.speech])];
    for (const text of explanations) assert.doesNotMatch(text, /\b(?:pilihan|opsi|jawaban)\s+(?:pertama|kedua|ketiga|keempat|terakhir|[a-d]\b)/i, q.id);
  }
});

test('new calculation keys agree with independently evaluated results', () => {
  const cases = {
    'bacaan-soal-angka-tanpa-pembagi':'Tim A',
    'bacaan-soal-mean-median':String([1,2,3,4,20].sort((a,b)=>a-b)[2]),
    'bacaan-soal-persen-dasar':String(50 * .30),
    'bacaan-soal-poin-persentase':`${75-60} poin persentase`,
    'bacaan-soal-per-kapita':`${900/300} kg`,
    'bacaan-soal-rata-tertimbang':String((100+3*60)/4),
    'bacaan-soal-data-representasi':`${8/20*100}%`,
    'snbt-baru-soal-rasio-satuan':String(25 * 2/5),
    'snbt-baru-soal-diskon-berurutan':`Rp${(200000*.5*.9).toLocaleString('id-ID')}`,
    'snbt-baru-soal-persamaan-dua':String((10-4)/2),
    'snbt-baru-soal-median-genap':String((4+6)/2),
    'snbt-baru-soal-peluang-komplemen':'5/6',
    'snbt-baru-soal-perbandingan-kerja':`${6/2} jam`,
    'snbt-baru-soal-model-ongkir':`Rp${(5000+3000*4).toLocaleString('id-ID')}`,
    'snbt-baru-soal-skala-denah':`${2*200000/100000} km`,
    'snbt-baru-soal-luas-konteks':`Rp${(4*3*20000).toLocaleString('id-ID')}`,
    'snbt-baru-soal-grafik-perubahan':`${(80-20)/(3-1)} km/jam`,
    'snbt-baru-soal-kapasitas':String(30-18),
    'snbt-baru-soal-paket-ekonomis':'Paket A',
    'osn-baru-soal-pigeonhole':`${Math.ceil(25/6)} kartu`,
    'osn-baru-soal-euclid-fpb':String([1,2,3,6].filter(n=>42%n===0 && 30%n===0).at(-1)),
    'osn-baru-soal-kombinasi-komplemen':String(2**3-1),
    'osn-baru-soal-momentum':`${1*4/(1+3)} m/s`,
    'osn-baru-soal-proyektil':`${(15/10).toString().replace('.',',')} s`,
    'osn-baru-soal-hambatan-seri':`${16/(3+5)} A`,
    'osn-baru-soal-archimedes':`${1000*10*.002} N`,
    'osn-baru-soal-gas-ideal':`${1*8/4} atm`,
    'osn-baru-soal-ph-kuat':String(-Math.log10(.01)),
    'osn-baru-soal-hardy-weinberg':String(2*.5*.5).replace('.',','),
    'osn-baru-soal-biner':String(parseInt('1101',2)),
    'osn-baru-soal-stack':'7',
    'osn-baru-soal-kompleksitas-loop':String(5*2),
    'osn-baru-soal-paralaks':`${1/.25} parsek`,
    'osn-baru-soal-biaya-marginal':`Rp${(112000-100000).toLocaleString('id-ID')}`,
    'osn-baru-soal-kepadatan':`${8000/40} orang/km²`,
  };
  for (const [id, expected] of Object.entries(cases)) assert.equal(answer(id), expected, id);
});

test('critical-reading, safety, science, logic and language keys retain their intended meaning', () => {
  const cases = {
    'bacaan-soal-fakta-opini':'Menurut saya, taman itu nyaman.',
    'bacaan-soal-sumber-primer':'Notulen rapat penyusunan aturan',
    'bacaan-soal-korelasi-sebab':'Anggota klub yang diamati memiliki nilai tinggi; penyebabnya belum diketahui.',
    'bacaan-soal-variabel-eksperimen':'Jumlah air',
    'bacaan-soal-fotosintesis-respirasi':'Tumbuhan juga melakukan respirasi sel.',
    'bacaan-soal-tautan-mencurigakan':'Tidak memberikan kode dan memeriksa melalui kanal resmi yang dikenal',
    'bacaan-soal-atribusi':'Izin atau lisensi untuk penggunaan yang direncanakan',
    'bacaan-soal-ai-kritis':'Memeriksa fakta dan sumber sebelum menggunakannya',
    'snbt-baru-soal-modus-tollens':'Sari tidak terdaftar.',
    'snbt-baru-soal-negasi-kuantor':'Ada peserta yang tidak membawa pensil.',
    'snbt-baru-soal-kata-baku':'risiko',
    'snbt-baru-soal-english-inference':'Hana arrives after closing time.',
    'osn-baru-soal-enzim':'Mempercepat reaksi dengan menurunkan energi aktivasi',
    'osn-baru-soal-osmosis':'Dari A ke B',
    'osn-baru-soal-fase-bulan':'Sejajar dengan arah Matahari',
    'osn-baru-soal-eksternalitas':'Eksternalitas negatif',
    'osn-baru-soal-air-tanah':'Permeabilitas',
  };
  for (const [id, expected] of Object.entries(cases)) assert.equal(answer(id), expected, id);
  assert.match(byId.get('bacaan-soal-korelasi-sebab').general[0], /tanpa kelompok pembanding/i);
  assert.match(byId.get('osn-baru-soal-pigeonhole').general[0], /6 tidak selalu terjamin/i);
  assert.match(byId.get('osn-baru-soal-osmosis').prompt, /tekanan awal kedua sisi sama/i);
  const english = bank.questions.filter(q => q.generation?.set === 'original-library-v1' && q.subject === 'Literasi Bahasa Inggris');
  assert.equal(english.length, 6);
  for (const q of english) {
    assert.ok(q.answerSpeech.startsWith(q.answer + ','));
    assert.ok(q.conditionSpeech && q.comparison[0].speech);
  }
  for (const m of bank.materials.filter(m => m.generation?.set === 'original-library-v1' && m.subject === 'Literasi Bahasa Inggris')) {
    assert.match(m.comparison[0].speech, /\b(teks|kata|kalimat|informasi)\b/i, m.id);
  }
});

test('language examples avoid ambiguous fragments and explanations identify the actual answer', () => {
  const grammar = bank.materials.find(m => m.id === 'snbt-baru-materi-struktur-kalimat');
  // A locative phrase may serve as the predicate: do not claim a simple
  // sentence like ‘Para siswa di perpustakaan’ is necessarily incomplete.
  assert.match(grammar.lesson.example.prompt, /siswa yang membaca/i);
  assert.match(grammar.lesson.example.explanation, /predikat utama/i);
  assert.equal(answer('snbt-baru-soal-struktur-kalimat'), 'Siswa membaca buku di perpustakaan.');
  assert.ok(byId.get('snbt-baru-soal-struktur-kalimat').options.includes('Para siswa yang membaca di perpustakaan.'));
  const wordClass = byId.get('snbt-baru-soal-kelompok-kata');
  assert.equal(answer(wordClass.id), 'menulis');
  assert.ok(wordClass.options.every(option => wordClass.prompt.toLocaleLowerCase('id-ID').includes(option.toLocaleLowerCase('id-ID'))));
  const concise = byId.get('bacaan-soal-kalimat-efektif');
  assert.equal(answer(concise.id), 'Para peserta masuk ke aula.');
  assert.ok(concise.general[0].includes(answer(concise.id).replace(/\.$/, '')));
});

test('regeneration preserves a real review only when teaching content is unchanged', () => {
  const item = bank.materials.find(m => m.id === 'bacaan-materi-klaim-bukti');
  const verified = structuredClone(item);
  Object.assign(verified.source, {review:'verified', reviewer:'Peninjau uji', reviewedAt:'2026-12-05'});
  assert.equal(preserveReview(item, verified).source.review, 'verified');
  const changed = structuredClone(item); changed.lesson.sections[0].paragraphs[0] += ' Perubahan.';
  assert.equal(preserveReview(changed, verified).source.review, 'draft');
});

test('Android builds the same JSON asset and has searchable literacy and strategy routes', () => {
  const root = path.resolve(__dirname, '../..');
  const gradle = fs.readFileSync(path.join(root,'android/app/build.gradle.kts'),'utf8');
  const screen = fs.readFileSync(path.join(root,'android/app/src/main/java/id/cerdasku/ui/ExamCatalogScreen.kt'),'utf8');
  const activity = fs.readFileSync(path.join(root,'android/app/src/main/java/id/cerdasku/MainActivity.kt'),'utf8');
  assert.match(gradle, /assets\.srcDir\(rootProject\.file\("\.\.\/content"\)\)/);
  assert.match(screen, /assets\.open\("exam-bank\.json"\)/);
  assert.match(screen, /fun TrickLibraryScreen/);
  assert.match(screen, /origin = when \(collection\).*"literacy" -> "Baca"/);
  assert.match(activity, /"Baca" -> ExamCatalogScreen\(collection = "literacy"/);
});
