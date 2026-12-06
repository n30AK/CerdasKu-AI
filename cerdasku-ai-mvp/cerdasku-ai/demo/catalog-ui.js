/* Browse and practise the shared offline catalogue. Content is never treated as HTML. */
(function (root) {
  'use strict';

  const data = root.CerdasKuExamBank || { questions: [], materials: [] };
  const pageSize = 12;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
  const safeUrl = value => {
    try { return new URL(value).protocol === 'https:' ? value : null; } catch (_) { return null; }
  };
  const matches = (parts, query) => parts.join(' ').toLocaleLowerCase('id-ID').includes(query.toLocaleLowerCase('id-ID'));

  function subjects(collection) {
    return [...new Set([
      ...data.questions.filter(item => item.collection === collection).map(item => item.subject),
      ...data.materials.filter(item => item.collection === collection).map(item => item.subject),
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
      && (filters.subject === 'all' || m.subject === filters.subject)
      && (!query || matches([m.subject, m.title, m.summary], query)));
  }

  function sourceInfo(source) {
    const review = source.review === 'verified'
      ? `Ditinjau ${source.reviewer || ''} · ${source.reviewedAt || ''}`
      : 'Draf · belum ditinjau guru';
    if (source.kind === 'original') return `Contoh orisinal · bukan soal resmi · ${review}`;
    return `${source.exam} ${source.year} · ${source.name} · ${source.license} · ${review}`;
  }

  function sourceLink(source) {
    const url = source.kind === 'licensed' ? safeUrl(source.url) : null;
    return url ? ` <a href="${escape(url)}" target="_blank" rel="noopener noreferrer">Lihat sumber</a>` : '';
  }

  function filtersHtml(collection, filters) {
    const subjectOptions = subjects(collection).map(subject => `<option value="${escape(subject)}" ${filters.subject === subject ? 'selected' : ''}>${escape(subject)}</option>`).join('');
    const yearOptions = years(collection).map(year => `<option value="${year}" ${filters.year === String(year) ? 'selected' : ''}>${year}</option>`).join('');
    const gradeOrYear = collection === 'sma'
      ? `<label>Kelas<select data-bank-filter="grade" aria-label="Kelas" onchange="setCatalogFilter('sma','grade',this.value)"><option value="all">Semua kelas</option>${['X','XI','XII'].map(grade => `<option value="${grade}" ${filters.grade === grade ? 'selected' : ''}>Kelas ${grade}</option>`).join('')}</select></label>`
      : `<label>Tahun soal<select data-bank-filter="year" aria-label="Tahun soal" onchange="setCatalogFilter('${collection}','year',this.value)"><option value="all">Semua tahun</option><option value="example" ${filters.year === 'example' ? 'selected' : ''}>Contoh tanpa tahun</option>${yearOptions}</select></label>`;
    return `<div class="soft-card bank-filters">${gradeOrYear}<label>Mata pelajaran<select data-bank-filter="subject" aria-label="Mata pelajaran" onchange="setCatalogFilter('${collection}','subject',this.value)"><option value="all">Semua mapel</option>${subjectOptions}</select></label><label>Status latihan<select data-bank-filter="status" aria-label="Status latihan" onchange="setCatalogFilter('${collection}','status',this.value)">${[['all','Semua soal'],['new','Belum dicoba'],['tried','Sudah dicoba'],['due','Siap diulang']].map(([value,label]) => `<option value="${value}" ${(filters.status || 'all') === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label><form class="bank-search" onsubmit="event.preventDefault();setCatalogQuery('${collection}',this.elements.query.value)"><input name="query" value="${escape(filters.query || '')}" maxlength="120" aria-label="Cari topik atau soal" placeholder="Cari topik atau soal…"><button class="btn-outline" type="submit">Cari</button></form><button type="button" class="inline-link bank-clear" onclick="clearCatalogFilters('${collection}')">Atur ulang filter</button></div>`;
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
    return `<article class="soft-card bank-card bank-question"><div class="bank-meta"><span class="tag">${escape(q.subject)}</span>${q.grade ? `<span>Kelas ${escape(q.grade)}</span>` : ''}<span>${escape(q.topic)}</span><span class="bank-history">${escape(history)}</span></div><p class="bank-source">${escape(sourceInfo(q.source))}${sourceLink(q.source)}</p><h3>${escape(q.prompt)}</h3><div class="bank-options" role="group" aria-label="Pilihan jawaban">${options}</div><div class="bank-actions"><button type="button" class="btn-primary" data-bank-action="${current.checked ? 'retry' : 'check'}" data-question-id="${escape(q.id)}" ${!current.checked && current.selected < 0 ? 'disabled' : ''}>${current.checked ? 'Coba lagi' : 'Periksa jawaban'}</button><button type="button" class="btn-outline" data-bank-action="trick" data-question-id="${escape(q.id)}">Trik soal ini</button><button type="button" class="btn-outline" data-bank-action="tutor" data-question-id="${escape(q.id)}">Tanya tutor tentang soal ini</button></div>${feedback}<details class="bank-detail" ${current.checked ? 'open' : ''}><summary>Lihat kunci dan dua cara penyelesaian</summary><p class="bank-answer">Kunci: ${escape(q.answer)}. ${escape(q.options[correctIndex])}</p>${comparison}</details></article>`;
  }

  function materialHtml(m) {
    const comparison = root.CerdasKuComparison.render({ ...m, general: m.theory }, { generalTitle: 'Landasan teori', quickTitle: 'Strategi ringkas', scope: 'materi' });
    return `<article class="soft-card bank-card"><div class="bank-meta"><span class="tag">${escape(m.subject)}</span><span>Materi OSN</span></div><p class="bank-source">${escape(sourceInfo(m.source))}${sourceLink(m.source)}</p><h3>${escape(m.title)}</h3><p class="bank-summary">${escape(m.summary)}</p><div class="material-overview"><span>${m.theory.length} landasan teori</span><span>${m.quick.length} strategi</span><span>${m.comparisonDepth === 'detailed' ? 'Asal trik rinci' : 'Hubungan ringkas'}</span></div><details class="bank-detail"><summary>Buka materi dan strategi</summary><p class="material-intro">Bandingkan landasan dan strategi, lalu dengarkan asal trik dan batas berlakunya.</p>${comparison}<button type="button" class="btn-outline" data-bank-action="subject" data-subject="${escape(m.subject)}">Latihan ${escape(m.subject)} →</button></details></article>`;
  }

  function render(collection, filters, answers = {}, savedProgress = null) {
    const osn = collection === 'osn';
    const school = collection === 'sma';
    const questions = filterQuestions(collection, filters, savedProgress);
    const materials = osn ? filterMaterials(collection, filters) : [];
    const licensedCount = data.questions.filter(q => q.collection === collection && q.source.kind === 'licensed').length;
    const notice = school
      ? 'Latihan kelas ini berisi contoh orisinal dan variasi angka, masih draf dan perlu ditinjau guru. Penempatan kelas dapat berbeda menurut kurikulum sekolah.'
      : licensedCount
        ? 'Setiap soal berlabel sumber dan tahun. Contoh orisinal tetap dibedakan dari arsip berizin.'
        : 'Arsip soal resmi per tahun belum tersedia. Ini contoh orisinal, bukan soal UMPTN/OSN asli; semuanya masih draf dan perlu ditinjau guru.';
    const pages = Math.max(1, Math.ceil(questions.length / pageSize));
    const page = Math.max(1, Math.min(pages, Number.isInteger(filters.page) ? filters.page : 1));
    const visible = questions.slice((page - 1) * pageSize, page * pageSize);
    const tried = questions.filter(q => savedProgress?.questions?.[q.id]?.attempts > 0).length;
    const range = questions.length ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, questions.length)} dari ${questions.length}` : '0 soal';
    const pagination = pages > 1 ? `<div class="bank-pagination"><button class="btn-outline" onclick="setCatalogPage('${collection}',${page - 1})" ${page === 1 ? 'disabled' : ''}>← Sebelumnya</button><span>Halaman ${page} dari ${pages}</span><button class="btn-outline" onclick="setCatalogPage('${collection}',${page + 1})" ${page === pages ? 'disabled' : ''}>Berikutnya →</button></div>` : '';
    const title = school ? 'Latihan kelas X, XI & XII' : osn ? 'Materi & soal OSN' : 'Bank soal UMPTN & PTN';
    const eyebrow = school ? 'LATIHAN BERDASARKAN KELAS' : osn ? 'OLIMPIADE SAINS NASIONAL' : 'PERSIAPAN SELEKSI MASUK PTN';
    return `<div class="page-head"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>Pilih jawaban, periksa, dan pelajari dua cara penyelesaian beserta batas berlakunya.</p></div></div>
    <div class="bank-notice"><strong>Sumber dan status materi</strong><p>${escape(notice)}</p></div>
    ${filtersHtml(collection, filters)}
    ${osn ? `<div class="section-head bank-heading"><h2>Materi OSN</h2><span>${materials.length} materi</span></div><div class="bank-list">${materials.length ? materials.map(materialHtml).join('') : '<p class="bank-empty">Tidak ada materi yang cocok dengan pencarian atau mapel ini.</p>'}</div>` : ''}
    <div class="section-head bank-heading" id="bankQuestions" tabindex="-1"><h2>${osn ? 'Soal latihan OSN' : 'Kumpulan soal'}</h2><span aria-live="polite">${questions.length} soal · ${tried} sudah dicoba · ${range}</span></div><div class="bank-list">${visible.length ? visible.map(q => questionHtml(q, answers, savedProgress)).join('') : '<p class="bank-empty">Belum ada soal untuk filter tersebut. Coba pilihan lain atau tambahkan arsip berizin.</p>'}</div>${pagination}
    <div class="demo-note">Percobaan bank masuk XP dan jadwal pengulangan contoh; pilihan pada kartu bertahan selama halaman terbuka. Progres tamu lokal; progres akun dapat disinkronkan. Contoh perlu review guru.</div>`;
  }

  root.CerdasKuCatalogUI = { render, subjects, years, filterQuestions, filterMaterials, sourceInfo, pageSize };
})(window);
