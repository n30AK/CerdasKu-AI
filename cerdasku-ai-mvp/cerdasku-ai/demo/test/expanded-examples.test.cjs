const test = require('node:test');
const assert = require('node:assert/strict');
const bank = require('../../content/exam-bank.json');
const { validateCatalog } = require('../scripts/catalog-validator.cjs');

const factorial = n => Array.from({ length: n }, (_, i) => i + 1).reduce((a, b) => a * b, 1);
// Independent answer oracles for each parameterised concept. These deliberately
// do not import the example generator, so changing the generator alone cannot
// silently change the expected answer. Every variant is still a draft.
const expected = {
  'x-linear': n => ( (n + 1) * (n + 2) + 2 - 2 ) / (n + 1),
  'x-arithmetic': n => Array.from({ length: 6 }, (_, i) => n + 1 + i * 3).at(-1),
  'x-system': n => ((2*n + 3) + 1) / 2,
  'x-speed': n => ((n + 4) * 6) / 6,
  'x-newton': n => (n + 1) * (n + 2),
  'x-kinetic': n => .5 * (2*n) * (4 ** 2),
  'x-moles': n => (40*n) / 40,
  'x-neutrons': n => 2*(n+6) - (n+6),
  'x-molarity': n => (2*n) / 2,
  'x-microscope': n => 10 * (10*n),
  'x-population': n => 100 + 10*n + 2*n - n + 5 - 3,
  'x-binary': n => (2 ** n).toString(2).length,
  'x-map': n => n * 100000 / 100000,
  'xi-composition': n => 2 * (4 + n) + 3,
  'xi-geometric': n => n * 2 ** 4,
  'xi-circle': n => 2 * (22/7) * 7*n,
  'xi-torque': n => 5*n*2,
  'xi-hydrostatic': n => 1000*10*n / 1000,
  'xi-heat': n => n*1000*10 / 1000,
  'xi-hess': n => -10*n + (-20),
  'xi-gas': n => n * (600/300),
  'xi-dilution': n => 2*(10*n)/1,
  'xi-meiosis': n => (12*n)/2,
  'xi-photosynthesis': n => 6*n/6,
  'xi-break-even': n => 100*n/(30-20),
  'xi-ph': n => -Math.log10(10 ** -n),
  'xii-derivative': n => 2*n*2 + 3,
  'xii-integral': n => (n/2 * 2**2 + 2*2) - 0,
  'xii-permutation': n => factorial(n+3),
  'xii-coin': n => 2**n,
  'xii-ohm': n => 2*(n+2),
  'xii-parallel': n => 1/(1/(2*n) + 1/(2*n)),
  'xii-half-life': n => 64*n*(.5**3),
  'xii-electrons': n => 2*n,
  'xii-yield': n => (5*n)*80/100,
  'xii-boiling': n => .5*(2*n),
  'xii-genetics': n => 4*n/4,
  'xii-codon': n => 3*n/3,
  'xii-interest': n => 100*n*(1+10/100),
  'ptn-sum': n => Array.from({ length: n+5 }, (_, i) => i+1).reduce((a,b) => a+b, 0),
  'ptn-log': n => Math.log2(2**(n+2)),
  'ptn-root-squares': n => n**2 + (n+1)**2,
  'ptn-combination': n => (n+4)*(n+3)/2,
  'ptn-fall': n => Math.sqrt(2*(5*n*n)/10),
  'ptn-parallel-current': n => (12*n/6) + (12*n/3),
  'ptn-spring': n => .5*(2*n)*2**2,
  'ptn-hydrogen': n => (2*n)*2/2,
  'ptn-neutral': n => 2*n - n,
  'ptn-testcross': n => 4*n*(1/4),
  'ptn-profit': n => 20*(n+10) - (12*(n+10) + 40),
  'ptn-circle-permutation': n => factorial(n+2),
  'osn-modular-cycle': n => Number((2n ** BigInt(n+4)) % 7n),
  'osn-grid-paths': n => (n+2)*(n+1)/2,
  'osn-friction': n => .5*2*10**2 - .2*2*10*n,
  'osn-buffer': n => (n+3) + Math.log10(10),
  'osn-genetic-expectation': n => 16*n*(3/4)*(1/4),
  'osn-binary-comparisons': n => Math.log2((2**(n+1)-1)+1),
  'osn-flux-distance': n => (n+1)**2,
  'osn-revenue': n => (4*n+8)/(2*2),
  'osn-map-distance': n => 2*100000*(n+1)/100000,
  'osn-seismic': n => (n+1)/(1/3 - 1/6),
  'osn-hardy-weinberg': n => 10000*(n/10)**2,
  'osn-positive-solutions': n => Array.from({ length: n+4 }, (_, x) => x).filter(x => x > 0 && n+4-x > 0).length,
  'osn-limiting': n => Math.min((2*(n+1))/2, n/1)*2,
};

test('all 384 generated examples have independent numerical answer checks and matching solution results', () => {
  const generated = bank.questions.filter(q => q.generation?.set === 'original-variants-v1');
  assert.equal(generated.length, 384);
  assert.equal(Object.keys(expected).length, 64);
  const counts = new Map();
  for (const q of generated) {
    const { template, variant } = q.generation;
    assert.ok(Object.hasOwn(expected, template), `missing independent oracle for ${template}`);
    counts.set(template, (counts.get(template) || 0) + 1);
    assert.ok(Number.isInteger(variant) && variant >= 1 && variant <= 6);
    const computed = expected[template](variant);
    assert.ok(Number.isFinite(computed), q.id);
    const actual = Number(q.options[q.answer.charCodeAt(0)-65]);
    assert.ok(Math.abs(actual - computed) < 1e-8, `${q.id}: key ${actual} != ${computed}`);
    assert.equal(new Set(q.options).size, q.options.length, `${q.id}: repeated choice`);
    assert.equal(q.options.filter(option => Math.abs(Number(option) - computed) < 1e-8).length, 1, `${q.id}: one numerical key`);
    const result = new RegExp(`(?<![\\d])${actual}(?![\\d])`);
    assert.match(q.general.at(-1), result, `${q.id}: general solution must conclude with answer`);
    assert.match(q.quick.at(-1), result, `${q.id}: quick solution must conclude with answer`);
    assert.ok(q.quickCondition, `${q.id}: missing applicability condition`);
  }
  assert.equal(counts.size, 64);
  assert.ok([...counts.values()].every(count => count === 6));
  assert.equal(new Set(bank.questions.map(q => q.prompt)).size, bank.questions.length, 'no identical prompts');
});

test('school grade and distinct choices are required by catalogue validation', () => {
  const copy = structuredClone(bank);
  const school = copy.questions.find(q => q.collection === 'sma');
  school.grade = 'IX';
  school.options[1] = school.options[0];
  const errors = validateCatalog(copy).join('\n');
  assert.match(errors, /grade/);
  assert.match(errors, /distinct/);
});

test('individually written examples preserve separately asserted keys and cover wider subjects', () => {
  // Explicit answer expectations are maintained separately from the content list.
  const answers = {
    'kurasi-x-ide-pokok': 'Pemanfaatan sisa sayur sebagai kompos memiliki manfaat',
    'kurasi-x-fakta': 'Air murni mendidih sekitar 100 °C pada tekanan 1 atm',
    'kurasi-x-efektif': 'Para siswa mengikuti lomba itu',
    'kurasi-x-present': 'goes', 'kurasi-x-agreement': 'are', 'kurasi-x-reading': 'Rain was predicted',
    'kurasi-x-sumber': 'Surat yang ditulis saksi ketika peristiwa berlangsung',
    'kurasi-x-kronologi': 'Menata peristiwa menurut urutan waktu untuk memahami rangkaian kejadian',
    'kurasi-x-musyawarah': 'Musyawarah perwakilan pada sila keempat Pancasila',
    'kurasi-x-hukum': 'Setiap orang diproses berdasarkan hukum tanpa perlakuan istimewa yang sewenang-wenang',
    'kurasi-x-interaksi': 'Dua siswa saling menanggapi saat berdiskusi', 'kurasi-x-kontur': 'Lebih curam',
    'kurasi-xi-deduksi': 'Lampu berkedip',
    'kurasi-xi-argumen': 'Pengukuran suhu sebelum dan sesudah, dengan lokasi pembanding yang relevan',
    'kurasi-xi-sebab': 'Genangan menjadi alasan warga memakai jalur alternatif',
    'kurasi-xi-passive': 'are stored', 'kurasi-xi-conditional': 'will postpone', 'kurasi-xi-since': 'since',
    'kurasi-xi-mobilitas': 'Mobilitas sosial vertikal naik', 'kurasi-xi-sosialisasi': 'Agen sosialisasi',
    'kurasi-xi-verifikasi': 'Memeriksa asal, waktu pembuatan, dan membandingkan dokumen dengan sumber lain',
    'kurasi-xi-peluang-biaya': 'Kegiatan menonton pertunjukan yang dikorbankan',
    'kurasi-xi-atom': '6', 'kurasi-xi-katup': 'Mencegah aliran darah berbalik arah',
    'kurasi-xii-korelasi': 'Ada hubungan pada data survei, tetapi sebab-akibat belum terbukti',
    'kurasi-xii-sumber': 'Data statistik resmi yang mencantumkan tahun dan metode',
    'kurasi-xii-generalisasi': 'Setidaknya dua siswa tersebut menyukai film sains',
    'kurasi-xii-past-passive': 'was completed', 'kurasi-xii-reading': '8',
    'kurasi-xii-second-conditional': 'would read',
    'kurasi-xii-pendapat': 'Menyampaikan kritik dengan menghormati hak orang lain dan aturan yang berlaku',
    'kurasi-xii-checks': 'Mencegah kekuasaan terkonsentrasi tanpa pengawasan',
    'kurasi-xii-inflasi': 'Kenaikan tingkat harga umum yang berlangsung terus-menerus',
    'kurasi-xii-seleksi': 'Bakteri tahan yang sudah ada lebih mungkin bertahan dan berkembang biak',
    'kurasi-xii-asam-basa': '1 : 1',
    'kurasi-xii-bencana': 'Mengenali peta bahaya dan jalur evakuasi resmi serta berlatih evakuasi',
    'kurasi-ptn-premis': 'Sebagian siswa kelas XII membaca jurnal',
    'kurasi-ptn-sesat': 'Jalan basah dapat memiliki penyebab lain', 'kurasi-ptn-persen': '96%',
    'kurasi-ptn-koin': '1/2', 'kurasi-ptn-rata': '5', 'kurasi-ptn-percepatan': '4',
    'kurasi-ptn-pengenceran': 'Jumlah mol zat terlarut', 'kurasi-ptn-respirasi': 'Akseptor elektron terakhir',
    'kurasi-ptn-english': 'The location changed, but the start time remained 4 p.m.',
    'kurasi-ptn-pilihan': 'Manfaat terbaik dari pekerjaan B yang dikorbankan',
    'kurasi-ptn-bukti': 'Perbandingan hasil tes yang relevan sebelum dan sesudah dengan kelompok pembanding',
    'kurasi-ptn-inferensi': 'Teks tidak menyatakan perpustakaan buka pada hari Sabtu',
    'kurasi-osn-modulo': '4', 'kurasi-osn-stars-bars': '21', 'kurasi-osn-arus': '2 A',
    'kurasi-osn-proyektil': '4 : 1', 'kurasi-osn-alumina': '2', 'kurasi-osn-rekombinasi': '5%',
    'kurasi-osn-tree': '19', 'kurasi-osn-kepler': '8 : 1', 'kurasi-osn-elastisitas': '1,5',
    'kurasi-osn-slope': '20%', 'kurasi-osn-gempa': '120', 'kurasi-osn-hardy': '32%',
  };
  const curated = bank.questions.filter(q => q.generation?.set === 'original-curated-v1');
  assert.equal(curated.length, 60);
  assert.equal(Object.keys(answers).length, curated.length);
  for (const q of curated) {
    assert.ok(Object.hasOwn(answers, q.id), q.id);
    assert.equal(q.options[q.answer.charCodeAt(0) - 65], answers[q.id], q.id);
    assert.ok(q.general.length && q.quick.length && q.quickCondition, q.id);
  }
  const schoolSubjects = new Set(bank.questions.filter(q => q.collection === 'sma').map(q => q.subject));
  for (const subject of ['Bahasa Indonesia', 'Bahasa Inggris', 'Sejarah', 'PPKn', 'Sosiologi', 'Matematika', 'Fisika', 'Kimia', 'Biologi']) assert.ok(schoolSubjects.has(subject), subject);
  const selected = id => {
    const q = curated.find(item => item.id === id);
    return q.options[q.answer.charCodeAt(0) - 65];
  };
  assert.equal(selected('kurasi-osn-modulo'), String(3n ** 100n % 7n));
  assert.equal(selected('kurasi-osn-stars-bars'), String(7*6/2));
  assert.equal(selected('kurasi-osn-arus'), `${10 / (6/2 + 2)} A`);
  assert.equal(selected('kurasi-osn-gempa'), String(15 / (1/4 - 1/8)));
  assert.equal(selected('kurasi-osn-hardy'), `${Math.round(2 * 0.8 * 0.2 * 100)}%`);
  assert.equal(selected('kurasi-ptn-persen'), `${Math.round(1.2 * 0.8 * 100)}%`);
});

test('regenerating retains teacher review only for unchanged content', () => {
  const { preserveReview } = require('../scripts/review-preservation.cjs');
  const original = structuredClone(bank.questions.find(q => q.generation?.set === 'original-variants-v1'));
  const reviewed = structuredClone(original);
  reviewed.source = { ...reviewed.source, review: 'verified', reviewer: 'Guru uji', reviewedAt: '2026-12-05' };
  assert.equal(preserveReview(structuredClone(original), reviewed).source.review, 'verified');
  const changed = structuredClone(original);
  changed.prompt += ' Perubahan.';
  assert.equal(preserveReview(changed, reviewed).source.review, 'draft');
  const changedTrick = structuredClone(original);
  changedTrick.quick[0] += ' Berubah.';
  assert.equal(preserveReview(changedTrick, reviewed).source.review, 'draft');
  const changedRelationship = structuredClone(original);
  changedRelationship.comparison[0].why += ' Berubah.';
  assert.equal(preserveReview(changedRelationship, reviewed).source.review, 'draft');
});
