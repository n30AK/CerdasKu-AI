/* Browse the shared offline catalogue. Exam text is never treated as HTML. */
(function (root) {
  'use strict';

  const data = root.CerdasKuExamBank || { questions: [], materials: [] };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
  const safeUrl = value => {
    try { return new URL(value).protocol === 'https:' ? value : null; } catch (_) { return null; }
  };
  const list = steps => `<ol>${steps.map(step => `<li>${escape(step)}</li>`).join('')}</ol>`;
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

  function filterQuestions(collection, filters) {
    const query = (filters.query || '').trim();
    return data.questions.filter(q => q.collection === collection
      && (filters.subject === 'all' || q.subject === filters.subject)
      && (filters.year === 'all' || (filters.year === 'example' ? q.source.year === null : String(q.source.year) === filters.year))
      && (!query || matches([q.subject, q.topic, q.prompt, q.source.exam || '', q.source.year || ''], query)));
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
    return `<div class="soft-card bank-filters"><label>Mata pelajaran<select aria-label="Mata pelajaran" onchange="setCatalogFilter('${collection}','subject',this.value)"><option value="all">Semua mapel</option>${subjectOptions}</select></label><label>Tahun soal<select aria-label="Tahun soal" onchange="setCatalogFilter('${collection}','year',this.value)"><option value="all">Semua tahun</option><option value="example" ${filters.year === 'example' ? 'selected' : ''}>Contoh tanpa tahun</option>${yearOptions}</select></label><form class="bank-search" onsubmit="event.preventDefault();setCatalogQuery('${collection}',this.elements.query.value)"><input name="query" value="${escape(filters.query || '')}" maxlength="120" aria-label="Cari topik atau soal" placeholder="Cari topik atau soal…"><button class="btn-outline" type="submit">Cari</button></form></div>`;
  }

  function questionHtml(q) {
    return `<article class="soft-card bank-card"><div class="bank-meta"><span class="tag">${escape(q.subject)}</span><span>${escape(q.topic)}</span></div><p class="bank-source">${escape(sourceInfo(q.source))}${sourceLink(q.source)}</p><h3>${escape(q.prompt)}</h3><ol class="bank-options" type="A">${q.options.map(option => `<li>${escape(option)}</li>`).join('')}</ol><details class="bank-detail"><summary>Lihat kunci dan dua cara penyelesaian</summary><div class="bank-solutions"><p class="bank-answer">Kunci: ${escape(q.answer)}. ${escape(q.options[q.answer.charCodeAt(0) - 65])}</p><section><h4>1. Penyelesaian teori umum</h4>${list(q.general)}</section><section><h4>2. Trik penyelesaian cepat</h4>${list(q.quick)}<p class="bank-condition"><strong>Batas berlaku:</strong> ${escape(q.quickCondition)}</p></section></div></details></article>`;
  }

  function materialHtml(m) {
    return `<article class="soft-card bank-card"><div class="bank-meta"><span class="tag">${escape(m.subject)}</span><span>Materi OSN</span></div><p class="bank-source">${escape(sourceInfo(m.source))}${sourceLink(m.source)}</p><h3>${escape(m.title)}</h3><p class="bank-summary">${escape(m.summary)}</p><details class="bank-detail"><summary>Buka materi dan strategi</summary><div class="bank-solutions"><section><h4>Landasan teori</h4>${list(m.theory)}</section><section><h4>Strategi ringkas</h4>${list(m.quick)}<p class="bank-condition"><strong>Batas berlaku:</strong> ${escape(m.quickCondition)}</p></section></div></details></article>`;
  }

  function render(collection, filters) {
    const osn = collection === 'osn';
    const questions = filterQuestions(collection, filters);
    const materials = osn ? filterMaterials(collection, filters) : [];
    const licensedCount = data.questions.filter(q => q.collection === collection && q.source.kind === 'licensed').length;
    const notice = licensedCount
      ? 'Setiap soal berlabel sumber dan tahun. Contoh orisinal tetap dibedakan dari arsip berizin.'
      : 'Arsip soal resmi per tahun belum tersedia. Isi awal adalah contoh orisinal, bukan soal UMPTN/OSN asli; semuanya masih draf dan perlu ditinjau guru.';
    return `<div class="page-head"><div><div class="eyebrow">${osn ? 'OLIMPIADE SAINS NASIONAL' : 'PERSIAPAN SELEKSI MASUK PTN'}</div><h1>${osn ? 'Materi & soal OSN' : 'Bank soal UMPTN & PTN'}</h1><p>Pelajari teori, bandingkan strategi cepat, dan pahami batas berlakunya.</p></div></div>
    <div class="bank-notice"><strong>📚 Sumber dan status materi</strong><p>${escape(notice)}</p></div>
    ${filtersHtml(collection, filters)}
    ${osn ? `<div class="section-head bank-heading"><h2>Materi OSN</h2><span>${materials.length} materi</span></div><div class="bank-list">${materials.length ? materials.map(materialHtml).join('') : '<p class="bank-empty">Tidak ada materi yang cocok dengan pencarian atau mapel ini.</p>'}</div>` : ''}
    <div class="section-head bank-heading"><h2>${osn ? 'Soal latihan OSN' : 'Kumpulan soal'}</h2><span>${questions.length} soal</span></div><div class="bank-list" aria-live="polite">${questions.length ? questions.map(questionHtml).join('') : '<p class="bank-empty">Belum ada soal untuk filter tersebut. Coba pilihan lain atau tambahkan arsip berizin.</p>'}</div>
    <div class="demo-note">Kunci dan pembahasan contoh memerlukan review guru. Konten tersedia lokal dan tidak terhubung ke Supabase.</div>`;
  }

  root.CerdasKuCatalogUI = { render, subjects, years, filterQuestions, filterMaterials };
})(window);
