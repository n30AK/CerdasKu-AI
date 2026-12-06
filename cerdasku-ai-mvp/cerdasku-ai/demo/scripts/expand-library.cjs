'use strict';

// Converts individually authored lessons and questions into the shared offline
// catalogue. This does not fabricate review status or publish into Studio.
const fs = require('node:fs');
const path = require('node:path');
const { validateCatalog } = require('./catalog-validator.cjs');
const { preserveReview } = require('./review-preservation.cjs');
const reading = require('./library-data/reading.cjs');
const snbt = require('./library-data/snbt.cjs');
const osn = require('./library-data/osn.cjs');

const file = path.resolve(__dirname, '../../content/exam-bank.json');
const catalog = JSON.parse(fs.readFileSync(file, 'utf8'));
const set = 'original-library-v1';
const original = { kind: 'original', exam: null, year: null, name: 'Contoh orisinal CerdasKu AI', url: null, license: null, rights: null, review: 'draft' };
const extraRefs = [
  { id:'unesco-mil', title:'UNESCO IITE · Literasi media dan informasi', url:'https://iite.unesco.org/mil/', note:'Bacaan lanjutan umum berbahasa Inggris; bukan penilaian atau persetujuan UNESCO terhadap materi CerdasKu.' },
  { id:'openlearn-learning', title:'OpenLearn · Learning how to learn', url:'https://www.open.edu/openlearn/education-development/learning-how-learn/content-section-0?intro=1', note:'Bacaan lanjutan umum tentang belajar; berbahasa Inggris dan dapat memerlukan internet.' },
  { id:'openstax-stats', title:'OpenStax · Introductory Statistics 2e', url:'https://openstax.org/books/introductory-statistics-2e/pages/1-introduction', note:'Rujukan umum statistik berbahasa Inggris; contoh CerdasKu ditulis sendiri dan belum ditinjau guru.' },
  { id:'openstax-physics', title:'OpenStax · College Physics 2e', url:'https://openstax.org/books/college-physics-2e/pages/1-introduction-to-science-and-the-realm-of-physics-physical-quantities-and-units', note:'Bacaan lanjutan umum fisika berbahasa Inggris; pilih bab yang sesuai dengan topik.' },
  { id:'openstax-astronomy', title:'OpenStax · Astronomy 2e', url:'https://openstax.org/books/astronomy-2e/pages/1-introduction', note:'Bacaan lanjutan umum astronomi berbahasa Inggris; pilih bab yang sesuai dengan topik.' },
  { id:'openstax-economics', title:'OpenStax · Principles of Economics 3e', url:'https://openstax.org/books/principles-economics-3e/pages/1-introduction', note:'Bacaan lanjutan umum ekonomi berbahasa Inggris; pilih bab yang sesuai dengan topik.' },
];
const existingRefs = new Map(catalog.references.map(ref => [ref.id, ref]));
for (const ref of extraRefs) {
  const old = existingRefs.get(ref.id);
  if (old && JSON.stringify(old) !== JSON.stringify(ref)) throw new Error(`Reference already exists with different content: ${ref.id}`);
  if (!old) catalog.references.push(ref);
}
function references(collection, subject) {
  if (collection === 'literacy') {
    if (subject === 'Strategi belajar') return ['openlearn-learning'];
    if (subject === 'Literasi data') return ['openstax-stats'];
    if (subject === 'Sains dan lingkungan') return ['bio-open', 'unesco-mil'];
    return ['unesco-mil'];
  }
  if (collection === 'ptn') return subject === 'Pengetahuan Kuantitatif' || subject === 'Penalaran Matematika'
    ? ['snbt-2026', 'belajar-linear', 'openstax-stats'] : ['snbt-2026', 'snbt-info'];
  const specific = { Fisika:'openstax-physics', Kimia:'chem-open', Biologi:'bio-open', Informatika:'toki-silabus', Astronomi:'openstax-astronomy', Ekonomi:'openstax-economics' }[subject];
  return specific ? ['osn-2026', specific] : ['osn-2026'];
}
// The app uses Indonesian TTS; these summaries translate the six English
// reading strategies without claiming to be detailed derivations.
const englishSpoken = {
  'main-idea': { why:'Baca seluruh teks, lalu cari gagasan yang menghubungkan rincian utama. Pilih jawaban yang didukung isi, tanpa menambah asumsi.', condition:'Gunakan informasi yang dinyatakan atau didukung secara wajar oleh teks.' },
  'reference-words': { why:'Baca kalimat di sekitar kata ganti. Ganti kata itu dengan kandidat rujukan, lalu periksa apakah maknanya cocok.', condition:'Pilih rujukan yang didukung oleh konteks yang tersedia.' },
  'english-inference': { why:'Tandai informasi yang dinyatakan lalu simpulkan secara hati-hati. Bedakan sesuatu yang mungkin dari sesuatu yang pasti.', condition:'Kekuatan simpulan bergantung pada informasi dalam bacaan.' },
  'vocabulary-context': { why:'Coba ganti kata dengan makna pilihanmu, lalu baca seluruh kalimat. Gunakan kamus jika konteks belum cukup.', condition:'Konteks dapat ambigu; gunakan informasi tambahan bila diperlukan.' },
  'english-purpose': { why:'Perhatikan apakah teks menjelaskan, membandingkan, atau mengajak. Pilih tujuan yang paling didukung isi keseluruhan.', condition:'Jawaban mengikuti teks yang tersedia, bukan dugaan tentang niat pribadi penulis.' },
  'english-contrast': { why:'Baca gagasan di kedua sisi kata penghubung. Kata but atau however dapat menandai pertentangan, bukan otomatis sebab akibat.', condition:'Hubungan tepatnya bergantung pada seluruh kalimat.' },
};
function requireEntry(row, collection) {
  const prefix = `${collection}/${row.id}`;
  for (const key of ['id','subject','title','concept','application','warning','strategy','condition']) {
    if (typeof row[key] !== 'string' || !row[key].trim()) throw new Error(`${prefix}: ${key} required`);
  }
  if (!/^[a-z0-9-]+$/.test(row.id)) throw new Error(`${prefix}: invalid id`);
  if (!Array.isArray(row.example) || row.example.length !== 2 || row.example.some(x => typeof x !== 'string' || !x.trim())) throw new Error(`${prefix}: example required`);
  if (!Array.isArray(row.question) || row.question.length < 5 || !Array.isArray(row.question[2]) || row.question[2].length !== 3
    || [row.question[0], row.question[1], ...row.question[2], row.question[3], row.question[4]].some(x => typeof x !== 'string' || !x.trim())) throw new Error(`${prefix}: complete question required`);
  if (row.question[0] === row.example[0]) throw new Error(`${prefix}: worked example must differ from practice`);
}
const oldQuestions = new Map(catalog.questions.map(item => [item.id, item]));
const oldMaterials = new Map(catalog.materials.map(item => [item.id, item]));
const materials = [], questions = [];
for (const [collection, rows] of [['literacy', reading], ['ptn', snbt], ['osn', osn]]) {
  for (const row of rows) {
    requireEntry(row, collection);
    const idPrefix = collection === 'literacy' ? 'bacaan' : collection === 'ptn' ? 'snbt-baru' : 'osn-baru';
    const mid = `${idPrefix}-materi-${row.id}`;
    const qid = `${idPrefix}-soal-${row.id}`;
    const track = collection === 'ptn' ? { track: 'snbt-2026' } : {};
    const generation = { set };
    const spoken = collection === 'ptn' && row.subject === 'Literasi Bahasa Inggris' ? englishSpoken[row.id] : null;
    if (collection === 'ptn' && row.subject === 'Literasi Bahasa Inggris' && !spoken) throw new Error(`${qid}: Indonesian spoken summary required`);
    // Answer rotation is deterministic and does not create numeric question variants.
    const position = [...qid].reduce((hash, char) => (hash * 33 + char.codePointAt(0)) >>> 0, 5381) % 4;
    const options = [...row.question[2]];
    options.splice(position, 0, row.question[1]);
    const answer = String.fromCharCode(65 + position);
    const q = {
      id: qid, collection, ...track, subject: row.subject, topic: row.title,
      prompt: row.question[0], options, answer,
      general: [row.question[3]], quick: [row.question[4]], quickCondition: row.condition, conditionSpeech: spoken?.condition || row.condition,
      ...(row.question[5] ? { answerSpeech: `${answer}, ${row.question[5]}` } : {}),
      source: { ...original },
      comparison: [{ general:[0], quick:[0], how:row.question[4], why:row.question[3], speech:row.question[3] }],
      comparisonDepth: 'summary', generation,
    };
    const summary = (row.concept.match(/^.*?[.!?](?:\s|$)/) || [row.concept])[0].trim();
    const m = {
      id: mid, collection, ...track, subject: row.subject, title: row.title,
      summary, theory: [row.concept, row.application], quick: [row.strategy], quickCondition: row.condition, conditionSpeech: spoken?.condition || row.condition,
      source: { ...original },
      comparison: [{ general:[0, 1], quick:[0], how:row.strategy, why:row.application, speech:spoken?.why || row.application }], comparisonDepth:'summary',
      lesson: {
        goals: [`Menjelaskan dan menerapkan konsep ${row.title.toLocaleLowerCase('id-ID')}.`],
        sections: [{ title:'Pahami gagasannya', paragraphs:[row.concept] }, { title:'Terapkan dan periksa', paragraphs:[row.application] }],
        example: { prompt:row.example[0], explanation:row.example[1] }, pitfalls: [row.warning],
      },
      practiceIds: [qid], references: references(collection, row.subject), generation,
    };
    questions.push(preserveReview(q, oldQuestions.get(qid)));
    materials.push(preserveReview(m, oldMaterials.get(mid)));
  }
}
const previous = item => item.generation?.set !== set;
const remaining = catalog.questions.filter(previous);
// expand-examples.cjs keeps all non-generated examples before its own variants.
const insertAt = remaining.findIndex(item => ['original-variants-v1', 'original-curated-v1'].includes(item.generation?.set));
remaining.splice(insertAt < 0 ? remaining.length : insertAt, 0, ...questions);
catalog.questions = remaining;
catalog.materials = catalog.materials.filter(previous).concat(materials);
const errors = validateCatalog(catalog);
if (errors.length) throw new Error(`Invalid expanded library:\n${errors.join('\n')}`);
const output = JSON.stringify(catalog, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (fs.readFileSync(file, 'utf8') !== output) {
    console.error('Pustaka belum sinkron. Jalankan npm run build:library lalu npm run build:catalog.');
    process.exitCode = 1;
  } else console.log(`Pustaka sinkron: ${reading.length} bacaan, ${snbt.length} materi SNBT, ${osn.length} materi OSN tambahan.`);
} else {
  fs.writeFileSync(file, output);
  console.log(`Pustaka dibuat: ${reading.length} bacaan, ${snbt.length} materi SNBT, ${osn.length} materi OSN tambahan, masing-masing dengan latihan orisinal.`);
}
