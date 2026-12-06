'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const bank = require('../../content/exam-bank.json');
const { validateCatalog } = require('../scripts/catalog-validator.cjs');
const clone = value => JSON.parse(JSON.stringify(value));
const byId = new Map(bank.questions.map(q => [q.id, q]));
const answer = id => {
  const q = byId.get(id);
  assert.ok(q, `missing ${id}`);
  return q.options[q.answer.charCodeAt(0) - 65];
};

test('partial OSN, modern SNBT and historic UMPTN maps stay separate and cite sources', () => {
  const osn = bank.curricula.find(row => row.id === 'osn-sma-2026');
  const snbt = bank.curricula.find(row => row.id === 'snbt-2026');
  const umptn = bank.curricula.find(row => row.id === 'umptn-historis');
  assert.deepEqual(osn.areas.map(a => a.subject).sort(), ['Astronomi','Biologi','Ekonomi','Fisika','Geografi','Informatika','Kebumian','Kimia','Matematika'].sort());
  assert.deepEqual(snbt.areas.map(a => a.subject).sort(), ['Penalaran Umum','Pengetahuan dan Pemahaman Umum','Pemahaman Bacaan dan Menulis','Pengetahuan Kuantitatif','Literasi Bahasa Indonesia','Literasi Bahasa Inggris','Penalaran Matematika'].sort());
  assert.match(osn.description, /bukan silabus lengkap/);
  assert.match(osn.description, /pemrograman.*uraian belum disimulasikan/);
  assert.match(umptn.description, /1989–2001.*bukan silabus lengkap.*bukan arsip UMPTN/);
  assert.match(snbt.description, /2027 dapat berubah/);
  const refs = new Map(bank.references.map(r => [r.id, r]));
  for (const map of [osn, snbt, umptn]) for (const id of map.references) assert.equal(new URL(refs.get(id).url).protocol, 'https:');
  assert.match(refs.get('umptn-2001-penerbit').note, /bukan arsip resmi/);
  assert.match(refs.get('toki-arsip').note, /tidak disalin/);
  assert.match(refs.get('osn-2026').note, /belum diverifikasi penuh/);
});

test('every lesson has worked teaching, specific valid practice, sources and narrated comparisons', () => {
  assert.deepEqual(Object.fromEntries(['sma','ptn','osn','literacy'].map(col => [col, bank.materials.filter(m => m.collection === col).length])), {sma:3, ptn:50, osn:50, literacy:50});
  for (const m of bank.materials) {
    assert.ok(m.lesson.goals.length && m.lesson.sections.length >= 2 && m.lesson.example.prompt && m.lesson.example.explanation && m.lesson.pitfalls.length, m.id);
    assert.ok(m.references.length, `${m.id}: no learning reference`);
    assert.ok(m.practiceIds.length >= (m.generation?.set === 'original-library-v1' ? 1 : 2), `${m.id}: insufficient specific practice`);
    assert.equal(new Set(m.practiceIds).size, m.practiceIds.length, m.id);
    for (const id of m.practiceIds) {
      const q = byId.get(id);
      assert.ok(q, `${m.id}: missing ${id}`);
      assert.equal(q.collection, m.collection, `${m.id}: ${id} collection`);
      assert.equal(q.subject, m.subject, `${m.id}: ${id} subject`);
      if (m.collection === 'sma') assert.equal(q.grade, m.grade, `${m.id}: ${id} grade`);
      if (m.collection === 'ptn') assert.equal(q.track ?? null, m.track ?? null, `${m.id}: ${id} track`);
      assert.notEqual(m.lesson.example.prompt, q.prompt, `${m.id}: the worked example must not give away the practice prompt`);
    }
    assert.ok(m.comparison?.length, `${m.id}: strategy relation absent`);
    assert.ok(m.comparison.every(row => row.how && row.why), m.id);
    assert.equal(m.source.review, 'draft');
    assert.equal(m.source.kind, 'original');
  }
  for (const area of bank.curricula.find(c => c.id === 'snbt-2026').areas) {
    const lessons = bank.materials.filter(m => m.collection === 'ptn' && m.track === 'snbt-2026' && m.subject === area.subject);
    assert.ok(lessons.length >= 7, area.subject);
    const originalOverview = lessons.find(m => m.id.startsWith('snbt-materi-'));
    assert.equal(originalOverview.practiceIds.length, 3, area.subject);
  }
  for (const grade of ['X', 'XI', 'XII']) assert.equal(bank.materials.filter(m => m.collection === 'sma' && m.grade === grade).length, 1);
});

test('validator rejects bad sources, broken practice links, track mixups and incomplete lessons without crashing', () => {
  const fails = (mutate, pattern) => {
    const sample = clone(bank);
    mutate(sample);
    const errors = validateCatalog(sample).join('\n');
    assert.match(errors, pattern);
  };
  fails(d => { d.references[0].url = 'javascript:alert(1)'; }, /https reference URL/);
  fails(d => { d.references[1].id = d.references[0].id; }, /unique id/);
  fails(d => { d.curricula[0].references.push('not-a-reference'); }, /references must identify/);
  fails(d => { d.curricula[0].areas[1].subject = d.curricula[0].areas[0].subject; }, /distinct subject and topics/);
  fails(d => { d.curricula.find(c => c.id === 'snbt-2026').areas = 'bad'; }, /areas are required/);
  fails(d => { d.materials[0].lesson.sections = []; }, /lesson requires goals/);
  fails(d => { d.materials[0].lesson.example.explanation = ''; }, /worked example/);
  fails(d => { d.materials[0].references = []; }, /references must identify/);
  fails(d => { d.materials[0].practiceIds.push('missing-question'); }, /practice missing-question must match/);
  fails(d => { d.materials[0].practiceIds.push(d.materials[0].practiceIds[0]); }, /distinct linked practiceIds/);
  fails(d => { d.materials[0].practiceIds[0] = 'snbt-pk-aljabar'; }, /must match the material collection/);
  fails(d => { const m = d.materials.find(x => x.id === 'kelas-x-materi-linear'); m.practiceIds[0] = 'latihan-sma-xi-xi-composition-1'; }, /must match the material collection/);
  fails(d => { d.questions.find(x => x.id === 'snbt-pu-deduksi').track = null; }, /SNBT subjects require the SNBT track/);
  fails(d => { d.questions.find(x => x.id === 'osn-modulo').track = 'snbt-2026'; }, /invalid SNBT track/);
  fails(d => { d.questions.find(x => x.id === 'snbt-lbe-main').answerSpeech = ''; }, /answerSpeech must be nonempty/);
  fails(d => { d.questions.find(x => x.id === 'snbt-lbe-main').answerSpeech = 'x'.repeat(2001); }, /answerSpeech must be nonempty/);
});

test('39 added drafts have independently checked answers; numbers follow their stated assumptions', () => {
  // Manual semantic oracles for reading and science plus independent arithmetic, not a copy of answer letters.
  const expectations = {
    'snbt-pu-deduksi':'Aplikasi tidak terbuka', 'snbt-pu-pola':String(13 + 3), 'snbt-pu-jadwal':String(6 * 8 / 2),
    'snbt-ppu-konteks':'Dapat dipercaya', 'snbt-ppu-rujukan':'Menanam pohon di halaman', 'snbt-ppu-hubungan':'Membatasi kekuatan kesimpulan dari uji coba',
    'snbt-pbm-ringkas':'Seluruh peserta hadir', 'snbt-pbm-urutan':'2–3–1', 'snbt-pbm-konjungsi':'Oleh karena itu',
    'snbt-pk-rata':String((70+80+90)/3), 'snbt-pk-aljabar':String((19-4)/3), 'snbt-pk-peluang':'3/10',
    'snbt-lbi-utama':'Pemanfaatan air hujan untuk penyiraman mengurangi pemakaian air keran',
    'snbt-lbi-simpulan':'Sebagian besar siswa yang disurvei membawa botol sendiri',
    'snbt-lbi-bukti':'Waktu perjalanan rute lama dan baru dalam kondisi yang sebanding',
    'snbt-lbe-main':'Saturday hours were extended and afternoon visitors increased', 'snbt-lbe-reference':'The new filter', 'snbt-lbe-inference':'Nina prepared for possible rain',
    'snbt-pm-tangki':String((200-40)/20), 'snbt-pm-tarif':`${(16-10)/(3-2)} km`, 'snbt-pm-diskon':`${200*.8+10} ribu rupiah`,
    'belajar-osn-geom-sudut':`${100/2}°`, 'belajar-osn-geom-sebangun':`${12*(3/2)**2} cm²`,
    'belajar-osn-aljabar-identitas':String(3**2-2), 'belajar-osn-aljabar-selisih':String(Math.sqrt(7**2-4*10)),
    'belajar-osn-energi-jatuh':`${Math.sqrt(2*10*5)} m/s`, 'belajar-osn-energi-pegas':`${.10*Math.sqrt(200/.5)} m/s`,
    'belajar-osn-graf-jarak':'3', 'belajar-osn-kepler':`${Math.sqrt(9**3)} : 1`, 'belajar-osn-pasar-ekuilibrium':String((20-2)/(2+1)),
    'belajar-osn-pasar-geser':'Harga naik, kuantitas naik', 'belajar-osn-geo-overlay':'Irisan kedua lapisan', 'belajar-osn-geo-populasi':`${8000/20} jiwa/km²`,
    'belajar-osn-bumi-subduksi':'Subduksi', 'belajar-osn-bumi-siklus':'Batuan sedimen', 'belajar-osn-ekologi-energi':`${20000*.1*.1} kJ`,
    'belajar-osn-ekologi-percobaan':'Ubah intensitas cahaya, pertahankan faktor lain sejauh mungkin, dan gunakan ulangan',
    'belajar-osn-gerak-perpindahan':`${2*4+.5*3*4**2} m`, 'belajar-osn-gerak-interval':`${(3*2+2**2)-(3*1+1**2)} m`,
  };
  const added = bank.questions.filter(q => (q.id.startsWith('snbt-') && !q.id.startsWith('snbt-baru-')) || q.id.startsWith('belajar-osn-'));
  assert.equal(added.length, 39);
  assert.equal(Object.keys(expectations).length, 39);
  for (const q of added) {
    assert.equal(answer(q.id), expectations[q.id], q.id);
    assert.equal(q.source.kind, 'original');
    assert.equal(q.source.review, 'draft');
    assert.equal(q.source.exam, null);
    assert.equal(q.source.year, null);
  }
});

test('new summary speech is authored and not mislabeled a detailed derivation', () => {
  for (const m of bank.materials.filter(m => m.id.startsWith('snbt-materi-') || m.id.startsWith('kelas-') || ['osn-materi-geometri','osn-materi-graf'].includes(m.id))) {
    assert.equal(m.comparisonDepth, 'summary', m.id);
    assert.ok(m.comparison[0].speech.length > 50, m.id);
    assert.ok(m.comparison[0].general.every(i => i < m.theory.length), m.id);
  }
  assert.match(bank.materials.find(m => m.id === 'snbt-materi-lbe').comparison[0].speech, /bacaan berbahasa Inggris/);
});

test('lessons distinguish midpoint from point elasticity and state invertible equation operations', () => {
  const elasticity = bank.materials.find(m => m.id === 'osn-materi-ekonomi');
  const lessonText = elasticity.lesson.sections.flatMap(s => s.paragraphs).join(' ');
  assert.match(lessonText, /rata-rata.*elastisitas titik.*satu titik/is);
  assert.match(lessonText, /\|\(dQ\/dP\) × \(P\/Q\)\|/);
  assert.match(lessonText, /perubahan harga kecil.*memperkirakan elastisitas titik/);
  assert.ok(elasticity.references.includes('belajar-elastisitas'));
  // A straight demand curve Q = 80 − 2P has point elasticity 1/3 at P=10,
  // whereas the midpoint elasticity from (10,60) to (20,40) is 3/5.
  const midpoint = Math.abs((-20 / 50) / (10 / 15));
  const point = Math.abs(-2 * 10 / 60);
  assert.ok(Math.abs(midpoint - 3/5) < 1e-12);
  assert.ok(Math.abs(point - 1/3) < 1e-12);
  assert.notEqual(midpoint, point);
  for (const id of ['kelas-x-materi-linear', 'snbt-materi-pk']) {
    const item = bank.materials.find(m => m.id === id);
    const text = [...item.theory, ...item.lesson.sections.flatMap(s => s.paragraphs)].join(' ');
    assert.match(text, /mengalikan atau membagi dengan bilangan (?:yang sama )?bukan nol/);
  }
  assert.match(bank.materials.find(m => m.id === 'kelas-x-materi-linear').quickCondition, /Perkalian dan pembagian.*bukan nol/);
});

test('English reading examples have authored Indonesian summaries and spoken answer translations', () => {
  const snippets = {
    'snbt-lbe-main': ['pengunjung pada Sabtu sore', 'jam buka pada hari Sabtu'],
    'snbt-lbe-reference': ['penyaring baru', 'penyaring baru'],
    'snbt-lbe-inference': ['kemungkinan hujan', 'kemungkinan hujan'],
  };
  for (const [id, [explanation, answerText]] of Object.entries(snippets)) {
    const q = byId.get(id);
    assert.ok(q.comparison[0].speech.includes(explanation), id);
    assert.ok(q.conditionSpeech.length && q.answerSpeech.includes(answerText), id);
    assert.ok(q.answerSpeech.startsWith(q.answer + ','), id);
    assert.match(q.prompt, /^Read:/, id);
  }
  assert.match(byId.get('snbt-lbe-inference').general[0], /bukan bahwa hujan pasti terjadi/);
  assert.match(byId.get('snbt-pbm-urutan').comparison[0].why, /setelah matang/);
  assert.match(byId.get('snbt-pm-tangki').prompt, /kapasitas 200 liter/);
  assert.match(bank.materials.find(m => m.id === 'osn-materi-gerak').theory[1], /besar selisih posisi/);
});
