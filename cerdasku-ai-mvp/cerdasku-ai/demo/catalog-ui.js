/* Browse and practise the shared offline catalogue. Content is never treated as HTML. */
(function (root) {
  'use strict';

  const data = root.CerdasKuExamBank || { questions: [], materials: [], references: [], curricula: [] };
  const pageSize = 12;
  // The FastAPI preview mounts /demo/ and /studio/ at the origin root. A
  // standalone file or static site (e.g. GitHub Pages under a repository
  // prefix) instead has the dashboard as a sibling directory.
  const studioHref = () => root.location?.protocol !== 'file:' && /^\/demo\/?(?:index\.html)?$/.test(root.location?.pathname || '')
    ? '/studio/' : '../admin-dashboard/index.html';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
  const safeUrl = value => {
    try { return new URL(value).protocol === 'https:' ? value : null; } catch (_) { return null; }
  };
  const matches = (parts, query) => parts.join(' ').toLocaleLowerCase('id-ID').includes(query.toLocaleLowerCase('id-ID'));
  const trackMatches = (item, track) => !track || track === 'all'
    || (track === 'snbt' && item.track === 'snbt-2026')
    || (track === 'mapel' && item.track !== 'snbt-2026');

  function subjects(collection, filters = {}) {
    const relevant = item => item.collection === collection
      && (collection !== 'ptn' || trackMatches(item, filters.track))
      && (collection !== 'sma' || !filters.grade || filters.grade === 'all' || item.grade === filters.grade);
    return [...new Set([
      ...data.questions.filter(relevant).map(item => item.subject),
      ...data.materials.filter(relevant).map(item => item.subject),
    ])].sort((a, b) => a.localeCompare(b, 'id'));
  }

  function years(collection) {
    return [...new Set(data.questions.filter(q => q.collection === collection && Number.isInteger(q.source.year)).map(q => q.source.year))]
      .sort((a, b) => b - a);
  }

  function filterQuestions(collection, filters, savedProgress = null) {
    const today = root.CerdasKuProgress?.dateKey(new Date());
    const saved = savedProgress?.questions || {};
    const query = (filters.query || '').trim();
    return data.questions.filter(q => q.collection === collection
      && (collection !== 'ptn' || trackMatches(q, filters.track))
      && (filters.subject === 'all' || q.subject === filters.subject)
      && (!filters.grade || filters.grade === 'all' || q.grade === filters.grade)
      && (filters.year === 'all' || (filters.year === 'example' ? q.source.year === null : String(q.source.year) === filters.year))
      && (!filters.status || filters.status === 'all' || (filters.status === 'new' && !(saved[q.id]?.attempts > 0))
        || (filters.status === 'tried' && saved[q.id]?.attempts > 0)
        || (filters.status === 'due' && saved[q.id]?.nextReview && saved[q.id].nextReview <= today))
      && (!query || matches([q.grade || '', q.subject, q.topic, q.prompt, q.source.exam || '', q.source.year || ''], query)));
  }

  function filterMaterials(collection, filters) {
    const query = (filters.query || '').trim();
    return data.materials.filter(m => m.collection === collection
      && (collection !== 'ptn' || trackMatches(m, filters.track))
      && (filters.subject === 'all' || m.subject === filters.subject)
      && (!filters.grade || filters.grade === 'all' || m.grade === filters.grade)
      && (!query || matches([m.subject, m.grade || '', m.title, m.summary, ...(m.lesson?.goals || []),
        ...(m.lesson?.sections || []).flatMap(section => [section.title, ...section.paragraphs])], query)));
  }

  function sourceInfo(source, kind = 'question') {
    const review = source.review === 'verified'
      ? `Ditinjau ${source.reviewer || ''} · ${source.reviewedAt || ''}`
      : 'Draf · belum ditinjau guru';
    if (source.kind === 'original') return `${kind === 'material' ? 'Materi orisinal · bukan naskah resmi' : 'Contoh orisinal · bukan soal resmi'} · ${review}`;
    return `${source.exam} ${source.year} · ${source.name} · ${source.license} · ${review}`;
  }

  function sourceLink(source) {
    const url = source.kind === 'licensed' ? safeUrl(source.url) : null;
    return url ? ` <a href="${escape(url)}" target="_blank" rel="noopener noreferrer">Lihat sumber</a>` : '';
  }

  function referencesHtml(ids) {
    const refs = (ids || []).map(id => (data.references || []).find(ref => ref.id === id)).filter(Boolean);
    if (!refs.length) return '';
    return `<ul class="reference-list">${refs.map(ref => {
      const url = safeUrl(ref.url);
      const title = escape(ref.title);
      return `<li>${url ? `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${title} ↗</a>` : title}<small>${escape(ref.note)}</small></li>`;
    }).join('')}</ul>`;
  }

  function syllabusHtml(collection) {
    return (data.curricula || []).filter(item => item.collection === collection).map(syllabus =>
      `<details class="soft-card syllabus-map" data-preserve-open="syllabus-${escape(syllabus.id)}"><summary>${escape(syllabus.title)} <span>· Lihat peta &amp; sumber</span></summary><p>${escape(syllabus.description)}</p>
      <div class="syllabus-grid">${syllabus.areas.map(area => `<div><strong>${escape(area.subject)}</strong><p>${escape(area.topics.join(' · '))}</p></div>`).join('')}</div>
      <h3>Rujukan &amp; arsip eksternal</h3>${referencesHtml(syllabus.references)}<p class="lesson-footnote">Tautan eksternal memerlukan internet. Peta bersifat ringkasan, bukan salinan soal resmi.</p></details>`).join('');
  }

  function filtersHtml(collection, filters) {
    const subjectOptions = subjects(collection, filters).map(subject => `<option value="${escape(subject)}" ${filters.subject === subject ? 'selected' : ''}>${escape(subject)}</option>`).join('');
    const yearOptions = years(collection).map(year => `<option value="${year}" ${filters.year === String(year) ? 'selected' : ''}>${year}</option>`).join('');
    const gradeOrYear = collection === 'literacy' ? '' : collection === 'sma'
      ? `<label>Kelas<select data-bank-filter="grade" aria-label="Kelas" onchange="setCatalogFilter('sma','grade',this.value)"><option value="all">Semua kelas</option>${['X','XI','XII'].map(grade => `<option value="${grade}" ${filters.grade === grade ? 'selected' : ''}>Kelas ${grade}</option>`).join('')}</select></label>`
      : `<label>Tahun soal<select data-bank-filter="year" aria-label="Tahun soal" onchange="setCatalogFilter('${collection}','year',this.value)"><option value="all">Semua tahun</option><option value="example" ${filters.year === 'example' ? 'selected' : ''}>Contoh tanpa tahun</option>${yearOptions}</select></label>`;
    const track = collection === 'ptn' ? `<label>Jalur<select data-bank-filter="track" aria-label="Jalur PTN" onchange="setCatalogFilter('ptn','track',this.value)">${[['all','Semua jalur'],['snbt','Subtes SNBT 2026'],['mapel','Latihan mapel umum']].map(([value,label]) => `<option value="${value}" ${(filters.track || 'all') === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>` : '';
    return `<div class="soft-card bank-filters">${track}${gradeOrYear}<label>${collection === 'ptn' ? 'Subtes / mata pelajaran' : collection === 'literacy' ? 'Kategori bacaan' : 'Mata pelajaran'}<select data-bank-filter="subject" aria-label="${collection === 'literacy' ? 'Kategori bacaan' : 'Mata pelajaran'}" onchange="setCatalogFilter('${collection}','subject',this.value)"><option value="all">Semua ${collection === 'ptn' ? 'subtes / mapel' : collection === 'literacy' ? 'kategori' : 'mapel'}</option>${subjectOptions}</select></label><label>Status latihan<select data-bank-filter="status" aria-label="Status latihan" onchange="setCatalogFilter('${collection}','status',this.value)">${[['all','Semua soal'],['new','Belum dicoba'],['tried','Sudah dicoba'],['due','Siap diulang']].map(([value,label]) => `<option value="${value}" ${(filters.status || 'all') === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label><form class="bank-search" onsubmit="event.preventDefault();setCatalogQuery('${collection}',this.elements.query.value)"><input name="query" value="${escape(filters.query || '')}" maxlength="120" aria-label="Cari topik atau soal" placeholder="Cari materi, topik, atau soal…"><button class="btn-outline" type="submit">Cari</button></form><button type="button" class="inline-link bank-clear" onclick="clearCatalogFilters('${collection}')">Atur ulang filter</button></div>`;
  }

  function questionHtml(q, answers, savedProgress) {
    const current = answers[q.id] || { selected: -1, checked: false };
    const saved = savedProgress?.questions?.[q.id];
    const history = saved?.attempts ? `${saved.attempts} kali dicoba` : 'Belum dicoba';
    const correctIndex = q.answer.charCodeAt(0) - 65;
    const options = q.options.map((option, index) => {
      let cls = 'option bank-option';
      if (current.selected === index) cls += ' selected';
      if (current.checked && index === correctIndex) cls += ' correct';
      if (current.checked && current.selected === index && index !== correctIndex) cls += ' wrong';
      return `<button type="button" class="${cls}" data-bank-action="select" data-question-id="${escape(q.id)}" data-option="${index}" aria-pressed="${current.selected === index}" ${current.checked ? 'disabled' : ''}><span class="letter">${String.fromCharCode(65 + index)}</span><span>${escape(option)}</span></button>`;
    }).join('');
    const reviewDate = root.CerdasKuProgress?.parseDate(current.reviewDate);
    const reviewLabel = reviewDate ? reviewDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const result = current.selected === correctIndex
      ? (current.xpEarned ? `Tepat! +${escape(current.xpEarned)} XP.` : 'Tepat! XP untuk jawaban benar pertama sudah diperoleh.')
      : 'Belum tepat.';
    const feedback = current.checked
      ? `<p class="bank-answer" role="status">${result} Kunci: ${escape(q.answer)}. ${escape(q.options[correctIndex])}${reviewLabel ? ` · Jadwal ulang: ${escape(reviewLabel)}` : ''}</p>`
      : '';
    const comparison = root.CerdasKuComparison.render({ ...q, answerText: `${q.answer}. ${q.options[correctIndex]}` });
    const track = q.collection === 'ptn' ? `<span>${q.track === 'snbt-2026' ? 'Latihan subtes SNBT' : 'Mapel umum · bukan subtes SNBT 2026'}</span>` : '';
    return `<article class="soft-card bank-card bank-question"><div class="bank-meta"><span class="tag">${escape(q.subject)}</span>${q.grade ? `<span>Kelas ${escape(q.grade)}</span>` : ''}${track}<span>${escape(q.topic)}</span><span class="bank-history">${escape(history)}</span></div><p class="bank-source">${escape(sourceInfo(q.source))}${sourceLink(q.source)}</p><h3>${escape(q.prompt)}</h3><div class="bank-options" role="group" aria-label="Pilihan jawaban">${options}</div><div class="bank-actions"><button type="button" class="btn-primary" data-bank-action="${current.checked ? 'retry' : 'check'}" data-question-id="${escape(q.id)}" ${!current.checked && current.selected < 0 ? 'disabled' : ''}>${current.checked ? 'Coba lagi' : 'Periksa jawaban'}</button><button type="button" class="btn-outline" data-bank-action="trick" data-question-id="${escape(q.id)}">Trik soal ini</button><button type="button" class="btn-outline" data-bank-action="tutor" data-question-id="${escape(q.id)}">Tanya tutor tentang soal ini</button></div>${feedback}<details class="bank-detail" data-preserve-open="question-${escape(q.id)}" ${current.checked ? 'open' : ''}><summary>Lihat kunci dan dua cara penyelesaian</summary><p class="bank-answer">Kunci: ${escape(q.answer)}. ${escape(q.options[correctIndex])}</p>${comparison}</details></article>`;
  }

  function materialLabel(m) {
    return m.collection === 'osn' ? 'OSN' : m.collection === 'ptn' ? (m.track === 'snbt-2026' ? 'SNBT 2026' : 'Mapel umum') : m.collection === 'literacy' ? 'Bacaan' : `Kelas ${m.grade}`;
  }

  // Keep authored ordering, but do not show broken or unrelated links even if data is malformed.
  function relatedQuestions(m) {
    return [...new Set(m.practiceIds || [])].map(id => data.questions.find(q => q.id === id)).filter(q => q
      && q.collection === m.collection && q.subject === m.subject
      && (m.collection !== 'sma' || q.grade === m.grade)
      && (m.collection !== 'ptn' || (q.track || null) === (m.track || null)));
  }

  function materialHtml(m) {
    const label = materialLabel(m);
    const review = m.source.review === 'verified' ? 'Ditinjau' : 'Draf';
    return `<article class="soft-card bank-card material-card"><div class="bank-meta"><span class="tag">${escape(m.subject)}</span><span>${escape(label)}</span></div><h3>${escape(m.title)}</h3><p class="bank-summary">${escape(m.summary)}</p><div class="material-overview"><span>Materi belajar</span><span>${relatedQuestions(m).length} soal terkait</span><span>${review}</span></div><button type="button" class="btn-outline" data-bank-action="material" data-material-id="${escape(m.id)}">Buka materi dan latihan →</button></article>`;
  }

  function renderLesson(m, answers, savedProgress) {
    const lesson = m.lesson;
    const related = relatedQuestions(m);
    const comparison = root.CerdasKuComparison.render({ ...m, general: m.theory }, { generalTitle: 'Landasan teori', quickTitle: 'Strategi ringkas', scope: 'materi' });
    const label = m.collection === 'osn' ? 'OSN SMA' : m.collection === 'ptn' ? (m.track === 'snbt-2026' ? 'PERSIAPAN SNBT 2026' : 'LATIHAN MAPEL UMUM') : m.collection === 'literacy' ? 'RUANG BACA' : `KELAS ${m.grade}`;
    return `<button class="lesson-back inline-link" type="button" data-bank-action="materials">← Kembali ke daftar materi &amp; soal</button>
      <div class="page-head lesson-head" id="lessonHeading" tabindex="-1"><div><div class="eyebrow">${escape(label)} · ${escape(m.subject)}</div><h1>${escape(m.title)}</h1><p>${escape(m.summary)}</p><p class="bank-source">${escape(sourceInfo(m.source, 'material'))}${sourceLink(m.source)}</p></div></div>
      <section class="soft-card lesson-content" aria-labelledby="lessonGoals"><div class="lesson-kicker">01 · PAHAMI KONSEPNYA</div><h2 id="lessonGoals">Setelah belajar, kamu bisa</h2><ul>${lesson.goals.map(goal => `<li>${escape(goal)}</li>`).join('')}</ul>
        ${lesson.sections.map(section => `<section class="lesson-section"><h3>${escape(section.title)}</h3>${section.paragraphs.map(p => `<p>${escape(p)}</p>`).join('')}</section>`).join('')}
        <div class="lesson-example"><span>CONTOH DIBAHAS · berbeda dari latihan</span><h3>${escape(lesson.example.prompt)}</h3><p>${escape(lesson.example.explanation)}</p></div>
        <div class="lesson-pitfalls"><h3>Perhatikan</h3><ul>${lesson.pitfalls.map(pitfall => `<li>${escape(pitfall)}</li>`).join('')}</ul></div></section>
      <div class="section-head bank-heading" id="lessonPractice" tabindex="-1"><div><span class="lesson-kicker">02 · COBA SENDIRI</span><h2>Latihan topik ini</h2></div><span>${related.length} soal terkait</span></div><p class="lesson-hint">Pilih jawaban dan periksa. Kunci dan pembahasan tidak terbuka sebelum kamu memeriksa, kecuali kamu memilih membukanya.</p><div class="bank-list">${related.length ? related.map(q => questionHtml(q, answers, savedProgress)).join('') : '<p class="bank-empty">Belum ada soal terkait yang valid untuk materi ini.</p>'}</div>
      <details class="soft-card lesson-strategy" data-preserve-open="strategy-${escape(m.id)}"><summary>03 · Buka strategi &amp; asal caranya</summary><p class="lesson-hint">Pelajari hubungan antara teori, strategi, dan batas berlakunya.</p>${comparison}</details>
      ${m.references?.length ? `<section class="soft-card lesson-references"><h2>Rujukan untuk belajar lebih lanjut</h2><p>Rujukan menjelaskan cakupan atau konsep. Sumber dan status setiap soal tercantum pada kartunya.</p>${referencesHtml(m.references)}</section>` : ''}
      <div class="demo-note">Periksa sumber dan status tinjauan setiap kartu. Cakupan latihan baru sebagian dan bukan simulasi ujian resmi.</div>`;
  }

  function render(collection, filters, answers = {}, savedProgress = null, materialId = null) {
    const active = data.materials.find(item => item.id === materialId && item.collection === collection);
    if (active) return renderLesson(active, answers, savedProgress);
    const osn = collection === 'osn';
    const school = collection === 'sma';
    const reading = collection === 'literacy';
    const questions = filterQuestions(collection, filters, savedProgress);
    const materials = filterMaterials(collection, filters);
    const licensedCount = data.questions.filter(q => q.collection === collection && q.source.kind === 'licensed').length;
    const notice = reading
      ? 'Bacaan dan latihan adalah contoh orisinal draf, belum ditinjau guru. Rujukan adalah bacaan lanjutan, bukan bukti bahwa isinya telah diverifikasi.'
      : school
      ? 'Materi dan soal kelas ini adalah contoh orisinal, masih draf dan belum ditinjau guru. Cakupan baru sebagian; penempatan kelas dapat berbeda menurut kurikulum sekolah.'
      : collection === 'ptn'
        ? 'Subtes SNBT merujuk kerangka 2026. UMPTN adalah ujian historis (1989–2001), bukan nama atau format SNBT. Latihan mapel umum bukan subtes SNBT 2026. Contoh orisinal bukan soal resmi; periksa sumber dan status tinjauan pada tiap kartu.'
        : licensedCount
          ? 'Setiap soal berlabel sumber dan tahun. Contoh orisinal tetap dibedakan dari arsip berizin.'
          : 'Peta OSN SMA memakai acuan 2026. Materi dan soal adalah contoh orisinal draf, bukan soal OSN asli; cakupan dan format latihan belum lengkap, serta perlu ditinjau guru.';
    const pages = Math.max(1, Math.ceil(questions.length / pageSize));
    const page = Math.max(1, Math.min(pages, Number.isInteger(filters.page) ? filters.page : 1));
    const visible = questions.slice((page - 1) * pageSize, page * pageSize);
    const tried = questions.filter(q => savedProgress?.questions?.[q.id]?.attempts > 0).length;
    const range = questions.length ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, questions.length)} dari ${questions.length}` : '0 soal';
    const pagination = pages > 1 ? `<div class="bank-pagination"><button class="btn-outline" onclick="setCatalogPage('${collection}',${page - 1})" ${page === 1 ? 'disabled' : ''}>← Sebelumnya</button><span>Halaman ${page} dari ${pages}</span><button class="btn-outline" onclick="setCatalogPage('${collection}',${page + 1})" ${page === pages ? 'disabled' : ''}>Berikutnya →</button></div>` : '';
    const materialPages = Math.max(1, Math.ceil(materials.length / pageSize));
    const materialPage = Math.max(1, Math.min(materialPages, Number.isInteger(filters.materialPage) ? filters.materialPage : 1));
    const visibleMaterials = materials.slice((materialPage - 1) * pageSize, materialPage * pageSize);
    const materialPagination = materialPages > 1 ? `<nav class="bank-pagination" aria-label="Halaman materi"><button class="btn-outline" onclick="setCatalogMaterialPage('${collection}',${materialPage - 1})" ${materialPage === 1 ? 'disabled' : ''}>← Sebelumnya</button><span>Materi ${materialPage} dari ${materialPages}</span><button class="btn-outline" onclick="setCatalogMaterialPage('${collection}',${materialPage + 1})" ${materialPage === materialPages ? 'disabled' : ''}>Berikutnya →</button></nav>` : '';
    const title = reading ? 'Ruang literasi' : school ? 'Materi & latihan kelas X, XI & XII' : osn ? 'Materi & soal OSN' : 'Persiapan PTN: SNBT & mapel';
    const eyebrow = reading ? 'BACA SINGKAT · PAHAM LEBIH DALAM' : school ? 'BELAJAR BERDASARKAN KELAS' : osn ? 'OLIMPIADE SAINS NASIONAL' : 'PERSIAPAN SELEKSI MASUK PTN';
    const featured = reading ? `<div class="soft-card literacy-spot"><span class="tag">CONTOH PEMBUKA</span><h2>Jangan mudah percaya judul: membaca informasi secara kritis</h2><p>Bedakan klaim, bukti, dan opini. Periksa sumber, data, dan penjelasan alternatif sebelum menarik kesimpulan.</p><button class="btn-primary" onclick="startPractice(3)">Uji pemahaman →</button> <span class="lesson-hint">Pembahasan memiliki TTS jika suara tersedia.</span><details class="reading-expansion" data-preserve-open="literacy-strategy"><summary>Ringkasan strategi belajar</summary><p>Tentukan satu tujuan kecil. Coba mengingat atau menjawab tanpa melihat catatan, lalu bandingkan dengan penjelasan. Catat satu bagian yang perlu diperbaiki dan rencanakan pengulangan.</p><small>Contoh edukasi, belum ditinjau guru.</small></details></div><section id="studioMaterials" class="studio-materials"><div class="section-head"><h2>Materi dari Studio pilot</h2><span class="studio-pilot-label">SERVER PILOT</span></div><p class="studio-feed-status" data-studio-status>Memuat materi yang diterbitkan…</p><div data-studio-list></div><a href="${studioHref()}" class="studio-link">Buka dashboard admin Studio ↗</a><p class="studio-feed-status">Studio terpisah dari katalog contoh di bawah. Mode server perlu disiapkan operator; simulasi tidak menerbitkan materi.</p></section>` : '';
    return `<div class="page-head"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${reading ? `${data.materials.filter(m => m.collection === 'literacy').length} bacaan contoh · cari topik, baca konsep, dan coba latihan terkait.` : 'Pelajari konsep, coba soal terkait, lalu buka pembahasan dan strategi.'}</p>${reading ? '<a class="reading-jump btn-outline" href="#bankMaterials">Jelajahi bacaan ↓</a>' : ''}</div></div>
    ${featured}<div class="bank-notice"><strong>Sumber dan status materi</strong><p>${escape(notice)}</p></div>
    ${syllabusHtml(collection)}${filtersHtml(collection, filters)}
    <p class="filter-note">Filter ${school || reading ? 'status hanya untuk soal' : 'tahun dan status hanya untuk soal'}; materi mengikuti ${collection === 'ptn' ? 'jalur, ' : ''}${school ? 'kelas, ' : ''}${reading ? 'kategori' : 'mapel'} dan pencarian.</p>
    <div class="catalog-jump"><a href="#bankMaterials">Lihat materi ↓</a><a href="#bankQuestions">Langsung ke soal ↓</a></div>
    <div class="section-head bank-heading" id="bankMaterials" tabindex="-1"><div><h2>${reading ? 'Jelajahi bacaan' : 'Materi belajar'}</h2><p class="lesson-hint">Setiap materi berisi penjelasan, contoh, dan latihan topik terkait.</p></div><span aria-live="polite">${materials.length} ${reading ? 'bacaan' : 'materi'}</span></div><div class="bank-list material-grid">${visibleMaterials.length ? visibleMaterials.map(materialHtml).join('') : '<p class="bank-empty">Belum ada materi untuk filter ini; soal yang sesuai tetap dapat dicari di bawah.</p>'}</div>${materialPagination}
    <div class="section-head bank-heading" id="bankQuestions" tabindex="-1"><h2>${osn ? 'Soal latihan OSN' : 'Kumpulan soal'}</h2><span aria-live="polite">${questions.length} soal · ${tried} sudah dicoba · ${range}</span></div><div class="bank-list">${visible.length ? visible.map(q => questionHtml(q, answers, savedProgress)).join('') : '<p class="bank-empty">Belum ada soal untuk filter tersebut. Coba pilihan lain atau tambahkan arsip berizin.</p>'}</div>${pagination}
    <div class="demo-note">Percobaan bank masuk XP dan jadwal pengulangan contoh; pilihan pada kartu bertahan selama halaman terbuka. Progres tamu lokal; progres akun dapat disinkronkan. Contoh perlu review guru.</div>`;
  }

  root.CerdasKuCatalogUI = { render, subjects, years, filterQuestions, filterMaterials, relatedQuestions, sourceInfo, studioHref, pageSize };
})(window);
