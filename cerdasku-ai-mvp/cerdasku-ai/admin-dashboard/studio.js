/* Studio is a prototype. Simulation never calls the editorial API; live mode
   requires Supabase Auth and independently provisioned server-side roles. */
(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]);
  const svg = (body, cls = 'icon') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  const icons = {
    grid: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
    book: svg('<path d="M4 5.5c2.8-1 5.4-.8 8 .7v14c-2.6-1.5-5.2-1.7-8-.7z"/><path d="M20 5.5c-2.8-1-5.4-.8-8 .7v14c2.6-1.5 5.2-1.7 8-.7z"/>'),
    check: svg('<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 3h8M8 12l2.5 2.5L16 9"/>'),
    chart: svg('<path d="M4 20V4M4 20h17M8 16v-5M13 16V7M18 16v-8"/>'),
    spark: svg('<path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7zM19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7z"/>'),
    award: svg('<circle cx="12" cy="9" r="6"/><path d="M8 14l-1 7 5-2 5 2-1-7M10 9l1.3 1.3L14 7.7"/>'),
    shield: svg('<path d="M12 3l7 3v5c0 4.5-2.7 7.7-7 10-4.3-2.3-7-5.5-7-10V6zM9 12l2 2 4-4"/>'),
    pen: svg('<path d="M4 20l4.5-1 10-10-3.5-3.5-10 10zM13.5 7l3.5 3.5M15 5.5l2-2a2 2 0 012.8 2.8l-2 2"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>'),
    layers: svg('<path d="M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>'),
    search: svg('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    arrow: svg('<path d="M5 12h14M14 7l5 5-5 5"/>'),
  };
  document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icons[node.dataset.icon] || ''; });

  const names = {overview:'Ringkasan', content:'Konten & soal', review:'Antrean review', analytics:'Analisis pengguna', assistant:'Asisten AI', certificate:'Sertifikat', governance:'Tata kelola'};
  const roleNames = {editor:'Editor', reviewer:'Peninjau', publisher:'Penerbit', analyst:'Analis', admin:'Admin'};
  const personas = {
    editor:    {id:'10000000-0000-4000-8000-000000000001', name:'Editor contoh'},
    reviewer:  {id:'10000000-0000-4000-8000-000000000002', name:'Peninjau contoh'},
    publisher: {id:'10000000-0000-4000-8000-000000000003', name:'Penerbit contoh'},
    admin:     {id:'10000000-0000-4000-8000-000000000004', name:'Admin contoh'},
    analyst:   {id:'10000000-0000-4000-8000-000000000005', name:'Analis contoh'},
  };
  const checksKeys = ['accuracy','curriculum','source_rights','child_safety'];
  const checkNames = {accuracy:'Akurasi',curriculum:'Kurikulum',source_rights:'Sumber & hak',child_safety:'Keselamatan'};
  const checksSummary = checks => checksKeys.map(key => `${checkNames[key]}: ${checks?.[key] ? 'diperiksa' : 'belum'}`).join(' · ');
  const simKey = 'cerdasku-studio-simulation-v1';
  const utcToday = () => new Date().toISOString().slice(0,10);
  const addDays = (date, days) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0,10); };
  const newId = () => globalThis.crypto?.randomUUID?.() || `sim-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const basePayload = (title, subject, body) => ({ kind:'materi', title, subject, level:'SMA X–XII', body,
    source_kind:'original', source_name:'Tim CerdasKu (contoh)', source_url:'', rights:'Materi contoh buatan tim; hak pakai harus diperiksa sebelum penggunaan nyata.',
    review_days:90, options:[], answer:'', explanation:'', origin:'manual' });
  function sampleData() {
    const now = new Date().toISOString(), past = addDays(utcToday(), -5);
    const item = (id, status, payload, extra = {}) => ({id, status, revision:1, created_by:personas.editor.id, author_id:personas.editor.id,
      authors:[personas.editor.id], approved_by:null, created_at:now, updated_at:now, published:null, published_revision:null,
      published_at:null, next_review:null, latest_review:null, payload, ...extra});
    const review = {revision:1, reviewer_id:personas.reviewer.id, decision:'approve', checks:{accuracy:true,curriculum:true,source_rights:true,child_safety:true}, note:'Contoh: konsep, jenjang, hak pakai dan bahasa sudah diperiksa.', created_at:now};
    return {items:[
      item('20000000-0000-4000-8000-000000000001','draft',basePayload('Memahami persamaan kuadrat','Matematika','Persamaan kuadrat berbentuk ax² + bx + c = 0 dengan a tidak sama dengan nol. Periksa contoh dan batas berlakunya.')),
      item('20000000-0000-4000-8000-000000000002','review',basePayload('Membedakan klaim dan bukti','Literasi','Sebuah klaim adalah pernyataan yang perlu didukung bukti. Periksa sumber dan konteks sebelum membagikan informasi.')),
      item('20000000-0000-4000-8000-000000000003','approved',basePayload('Mengenal jaring-jaring makanan','Biologi','Jaring-jaring makanan menggambarkan keterkaitan beberapa rantai makanan dalam sebuah ekosistem.'), {approved_by:personas.reviewer.id, latest_review:review}),
      item('20000000-0000-4000-8000-000000000004','published',basePayload('Peluang dalam kehidupan sehari-hari','Matematika','Peluang menggambarkan kemungkinan suatu kejadian pada ruang sampel yang ditentukan.'), {approved_by:personas.reviewer.id, published:1, published_revision:1, published_at:now, next_review:past, latest_review:review})
    ], tasks:[{id:'example-due', item_id:'20000000-0000-4000-8000-000000000004', revision:1, due_date:past, status:'open', created_at:now}], audit:[]};
  }
  let durable = true;
  function loadSimulation() {
    try {
      const saved = localStorage.getItem(simKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.items) && Array.isArray(parsed.tasks) && Array.isArray(parsed.audit)) return parsed;
      }
    } catch (_) { durable = false; }
    return sampleData();
  }
  let simulation = loadSimulation(), persona = 'editor', mode = 'simulation', page = 'overview', filter = 'all', query = '';
  let liveState = null, token = null, serverStatus = {configured:false, model_configured:false};
  let assistantResult = null, assistantDraft = null, busy = false;
  function persist() { try { localStorage.setItem(simKey, JSON.stringify(simulation)); return true; } catch (_) { durable = false; return false; } }
  function snapshot() {
    if (mode === 'server') return liveState || {actor:'',roles:[],items:[],tasks:[],audit:[]};
    const canSee = persona !== 'analyst';
    return {actor:personas[persona].id, roles:[persona], items:canSee ? simulation.items : [], tasks:canSee ? simulation.tasks.filter(t => t.status === 'open') : [], audit:persona === 'admin' ? simulation.audit.slice(-80).reverse() : []};
  }
  const hasRole = (...roles) => snapshot().roles.some(role => roles.includes(role));
  const canSeeItems = () => hasRole('editor','reviewer','publisher','admin');
  function actorLabel(id) {
    if (!id) return '—';
    if (id === 'operator') return 'Operator';
    if (mode === 'simulation') return Object.values(personas).find(x => x.id === id)?.name || 'Akun contoh';
    return `Akun ${String(id).slice(0,8)}…`;
  }
  function dateLabel(value) {
    if (!value) return '—';
    const d = new Date(String(value).length === 10 ? `${value}T00:00:00Z` : value);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('id-ID', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
  }
  function timeLabel(value) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('id-ID', {day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'UTC'});
  }
  function safeUrl(value) {
    try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null; } catch (_) { return null; }
  }
  function report(message) {
    const toast = $('#toast'); toast.textContent = message; toast.hidden = false;
    clearTimeout(report.timer); report.timer = setTimeout(() => { toast.hidden = true; }, 5000);
  }
  const fail = message => { throw new Error(message); };
  const statusMeta = {
    draft:['Draf','gray'], changes:['Perlu revisi','red'], review:['Menunggu review','amber'],
    approved:['Siap terbit','blue'], published:['Terbit','green'], withdrawn:['Ditarik','gray']
  };
  function badge(status) { const [label, cls] = statusMeta[status] || ['Tidak diketahui','gray']; return `<span class="pill ${cls}">${esc(label)}</span>`; }
  function eventLog(action, id, details = {}) { simulation.audit.push({actor_id:personas[persona].id,action,object_id:id,details:JSON.stringify(details),created_at:new Date().toISOString()}); }
  function requireRole(...roles) { if (!roles.includes(persona)) fail('Peran simulasi ini tidak memiliki izin untuk tindakan tersebut.'); }
  function validate(content, complete = false) {
    if (!content || !['materi','soal'].includes(content.kind) || !['original','licensed'].includes(content.source_kind)) fail('Jenis draf atau sumber tidak valid.');
    if ((content.title || '').trim().length < 3 || (content.subject || '').trim().length < 2 || !(content.level || '').trim() || (content.body || '').trim().length < 10) fail('Isi judul, mata pelajaran, jenjang, dan isi minimal 10 karakter.');
    if (!Number.isInteger(content.review_days) || content.review_days < 7 || content.review_days > 365) fail('Interval peninjauan harus 7–365 hari.');
    if (content.source_url && !safeUrl(content.source_url)) fail('URL sumber harus HTTPS dan tidak mengandung kredensial.');
    if (complete && ((content.source_name || '').trim().length < 3 || (content.rights || '').trim().length < 10)) fail('Isi nama sumber dan keterangan hak pakai sebelum mengirim review.');
    if (complete && content.source_kind === 'licensed' && !content.source_url) fail('Cantumkan URL HTTPS untuk sumber berlisensi sebelum mengirim review.');
    if (complete && content.kind === 'soal') {
      const options = content.options || [];
      if (options.length < 4 || options.length > 5 || options.some(x => !x.trim()) || new Set(options.map(x => x.trim().toLocaleLowerCase('id-ID'))).size !== options.length) fail('Soal memerlukan 4–5 opsi berbeda dan tidak kosong.');
      if (!content.answer || !'ABCDE'.includes(content.answer) || 'ABCDE'.indexOf(content.answer) >= options.length) fail('Kunci harus cocok dengan salah satu opsi.');
      if ((content.explanation || '').trim().length < 10) fail('Pembahasan minimal 10 karakter sebelum dikirim untuk review.');
    }
  }
  function simulationAction(action, data = {}) {
    const actor = personas[persona].id, now = new Date().toISOString();
    if (action === 'state') return snapshot();
    if (action === 'create') {
      requireRole('editor'); validate(data.content); const id = newId();
      simulation.items.unshift({id,status:'draft',revision:1,created_by:actor,author_id:actor,authors:[actor],approved_by:null,created_at:now,updated_at:now,published:null,published_revision:null,published_at:null,next_review:null,latest_review:null,payload:data.content,history:[{revision:1,author_id:actor,payload:data.content,created_at:now}],reviews:[]});
      eventLog('create_draft', id, {revision:1}); persist(); return {id,revision:1};
    }
    if (action === 'scan-due') {
      requireRole('editor','publisher','admin'); let created = 0;
      for (const item of simulation.items) if (item.published && item.next_review <= utcToday() && !simulation.tasks.some(task => task.item_id === item.id && task.revision === item.published_revision && task.due_date === item.next_review)) {
        simulation.tasks.push({id:newId(), item_id:item.id, revision:item.published_revision, due_date:item.next_review, status:'open', created_at:now});
        eventLog('review_due',item.id,{revision:item.published_revision,due:item.next_review}); created++;
      }
      persist(); return {created};
    }
    const item = simulation.items.find(x => x.id === data.id);
    if (!item) fail('Draf tidak ditemukan.');
    if (action === 'history') {
      requireRole('editor','reviewer','publisher','admin');
      const versions = item.history || [{revision:item.revision,author_id:item.author_id,payload:item.payload,created_at:item.updated_at}];
      const reviews = item.reviews || (item.latest_review ? [item.latest_review] : []);
      return {revisions:versions.slice(-50).reverse(),reviews:reviews.slice(-50).reverse()};
    }
    if (action !== 'withdraw' && item.revision !== data.revision) fail('Draf telah berubah; muat ulang sebelum melanjutkan.');
    if (action === 'edit') {
      requireRole('editor'); if (item.status === 'review') fail('Draf sedang ditinjau; tunggu keputusan peninjau.'); validate(data.content);
      item.history ||= [{revision:item.revision,author_id:item.author_id,payload:item.payload,created_at:item.updated_at}];
      item.revision++; item.author_id = actor; item.authors ||= [item.created_by]; if (!item.authors.includes(actor)) item.authors.push(actor);
      item.payload = data.content; item.status = 'draft'; item.approved_by = null; item.updated_at = now;
      item.history.push({revision:item.revision,author_id:actor,payload:data.content,created_at:now});
      eventLog('revise',item.id,{revision:item.revision});
    } else if (action === 'submit') {
      requireRole('editor'); if (!['draft','changes'].includes(item.status)) fail('Status draf tidak dapat dikirim untuk review.');
      validate(item.payload, true); item.status = 'review'; item.updated_at = now; eventLog('submit_review',item.id,{revision:item.revision});
    } else if (action === 'review') {
      requireRole('reviewer'); if (item.status !== 'review') fail('Draf tidak sedang dalam antrean review.');
      if ((item.authors || [item.created_by]).includes(actor)) fail('Penulis item tidak boleh meninjau itemnya sendiri.');
      if ((data.note || '').trim().length < 10) fail('Catatan peninjau minimal 10 karakter.');
      if (!['approve','changes'].includes(data.decision) || !checksKeys.every(k => typeof data.checks?.[k] === 'boolean')) fail('Daftar pemeriksaan tidak valid.');
      if (data.decision === 'approve' && !checksKeys.every(k => data.checks[k])) fail('Semua pemeriksaan wajib diselesaikan sebelum persetujuan.');
      item.status = data.decision === 'approve' ? 'approved' : 'changes'; item.approved_by = data.decision === 'approve' ? actor : null; item.updated_at = now;
      item.reviews ||= item.latest_review ? [item.latest_review] : [];
      item.latest_review = {revision:item.revision, reviewer_id:actor, decision:data.decision, checks:data.checks, note:data.note.trim(), created_at:now};
      item.reviews.push(item.latest_review);
      eventLog(`review_${data.decision}`,item.id,{revision:item.revision});
    } else if (action === 'publish') {
      requireRole('publisher'); if (item.status !== 'approved' || !item.approved_by) fail('Hanya revisi yang disetujui peninjau dapat diterbitkan.');
      const reviewers = item.reviews || (item.latest_review ? [item.latest_review] : []);
      if (reviewers.some(review => review.reviewer_id === actor) || (item.authors || [item.created_by]).includes(actor)) fail('Penerbit harus berbeda dari penulis dan peninjau item ini.');
      validate(item.payload,true); item.published = 1; item.published_revision = item.revision; item.published_at = now;
      item.next_review = addDays(utcToday(), item.payload.review_days); item.status = 'published'; item.updated_at = now;
      simulation.tasks.filter(t => t.item_id === item.id && t.status === 'open').forEach(t => { t.status = 'completed'; });
      eventLog('publish',item.id,{revision:item.revision,next_review:item.next_review});
    } else if (action === 'withdraw') {
      requireRole('publisher'); if (!item.published) fail('Materi terbit tidak ditemukan.');
      if ((data.reason || '').trim().length < 10) fail('Alasan penarikan minimal 10 karakter.');
      item.published = 0; if (item.status === 'published') item.status = 'withdrawn'; item.updated_at = now;
      simulation.tasks.filter(t => t.item_id === item.id && t.status === 'open').forEach(t => { t.status = 'cancelled'; });
      eventLog('withdraw',item.id,{revision:item.published_revision,reason:data.reason.trim()});
    } else fail('Tindakan tidak dikenal.');
    persist(); return {ok:true,next_review:item.next_review};
  }
  async function api(action, data = {}) {
    if (mode === 'simulation') return simulationAction(action, data);
    if (!token) fail('Sesi berakhir. Masuk kembali.');
    let response;
    try {
      response = await fetch(`/api/studio/${action}`, {method:'POST', redirect:'error', credentials:'omit', cache:'no-store',
        headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`}, body:JSON.stringify(data)});
    } catch (_) { fail('Server tidak dapat dihubungi. Periksa koneksi dan origin.'); }
    let payload = {}; try { payload = await response.json(); } catch (_) { /* generic error below */ }
    if (!response.ok) fail(typeof payload.detail === 'string' ? payload.detail : `Permintaan ditolak (${response.status}).`);
    return payload;
  }
  async function refresh() { if (mode === 'server') liveState = await api('state'); }
  function header(kicker, title, description, actions = '') {
    return `<div class="page-head"><div><div class="eyebrow">${esc(kicker)}</div><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="head-actions">${actions}</div></div>`;
  }
  function createButton(label = 'Buat draf baru') {
    return `<button class="button" type="button" data-action="create" ${hasRole('editor') ? '' : 'disabled title="Memerlukan peran editor"'}>${icons.plus} ${esc(label)}</button>`;
  }
  function metric(label, value, caption, icon, color = '') {
    return `<article class="metric"><div class="metric-top"><span>${esc(label)}</span><span class="metric-icon ${color}">${icons[icon]}</span></div><strong>${esc(value)}</strong><small>${esc(caption)}</small></article>`;
  }
  function itemRows(items) {
    if (!items.length) return '<tr><td colspan="5"><div class="empty">Belum ada konten yang cocok. Buat draf atau ubah filter.</div></td></tr>';
    return items.map(item => `<tr><td><div class="table-title"><span class="recent-mark">${item.payload.kind === 'soal' ? icons.pen : icons.book}</span><div><strong>${esc(item.payload.title)}</strong><small>${esc(item.payload.kind === 'soal' ? 'Soal' : 'Materi')} · versi ${esc(item.revision)}${item.payload.origin === 'ai' ? ' · draf AI' : ''}</small></div></div></td>
      <td>${esc(item.payload.subject)}<br><span class="inline-note">${esc(item.payload.level)}</span></td><td>${badge(item.status)}${item.published && item.status !== 'published' ? `<br><span class="inline-note">Versi ${esc(item.published_revision)} masih terbit</span>` : ''}</td>
      <td>${esc(item.next_review ? dateLabel(item.next_review) : '—')}</td><td><button class="text-button" type="button" data-action="detail" data-id="${esc(item.id)}">Buka detail →</button></td></tr>`).join('');
  }
  function itemsTable(items, title, description) {
    return `<section class="card table-card"><div class="card-head"><div><h2>${esc(title)}</h2><p>${esc(description)}</p></div><span class="pill gray">${items.length} ditampilkan</span></div><div class="table-wrap"><table class="content-table"><thead><tr><th scope="col">Konten</th><th scope="col">Pelajaran</th><th scope="col">Status kerja</th><th scope="col">Review berikutnya</th><th scope="col">Tindakan</th></tr></thead><tbody id="itemsBody">${itemRows(items)}</tbody></table></div></section>`;
  }
  function nextTasks() {
    const state = snapshot(), tasks = state.tasks.filter(t => t.status === 'open').slice(0,3);
    if (!canSeeItems()) return '<div class="empty">Peran ini tidak memiliki akses ke konten editorial.</div>';
    if (!tasks.length) return '<div class="empty">Belum ada tugas jatuh tempo. Jalankan pemeriksaan jadwal untuk memperbarui antrean.</div>';
    return `<div class="task-list">${tasks.map(task => {
      const item = state.items.find(i => i.id === task.item_id);
      return `<div class="task"><span class="task-mark">◷</span><div><strong>${esc(item?.payload?.title || 'Konten tidak tersedia')}</strong><small>Versi ${esc(task.revision)} · jatuh tempo ${esc(dateLabel(task.due_date))}</small></div>${item ? `<button class="text-button" type="button" data-action="detail" data-id="${esc(item.id)}">Buka</button>` : ''}</div>`;
    }).join('')}</div>`;
  }
  function chart() {
    const values = [24,31,27,38,34,46,41], labels = ['Sen','Sel','Rab','Kam','Jum','Sab','Min'];
    const bars = values.map((v,i) => { const x = 78 + i * 80, y = 190 - v * 2.9; return `<rect class="bar ${i === 5 ? 'highlight' : ''}" x="${x}" y="${y}" width="32" height="${v * 2.9}" rx="7"/><text class="value" x="${x + 16}" y="${y - 8}" text-anchor="middle">${v}</text><text class="axis" x="${x + 16}" y="213" text-anchor="middle">${labels[i]}</text>`; }).join('');
    return `<svg class="chart-svg" viewBox="0 0 660 225" role="img" aria-label="Simulasi pengguna aktif harian: Senin 24, Selasa 31, Rabu 27, Kamis 38, Jumat 34, Sabtu 46, Minggu 41. Bukan data pengguna sebenarnya.">
      ${[0,20,40,60].map(v => `<line class="gridline" x1="52" x2="635" y1="${190-v*2.9}" y2="${190-v*2.9}"/><text class="axis" x="38" y="${194-v*2.9}" text-anchor="end">${v}</text>`).join('')}${bars}</svg>
      <p class="chart-caption">Jumlah akun aktif per hari, contoh fiktif. Perhitungan pengguna unik lintas hari belum tersedia.</p>
      <details class="data-table"><summary>Lihat tabel data simulasi</summary><table><thead><tr><th scope="col">Hari</th><th scope="col">Pengguna aktif contoh</th></tr></thead><tbody>${labels.map((label,i) => `<tr><td>${label}</td><td>${values[i]}</td></tr>`).join('')}</tbody></table></details>`;
  }
  function overview() {
    const state = snapshot(), available = canSeeItems();
    const count = predicate => available ? state.items.filter(predicate).length : '—';
    const captions = available ? (mode === 'simulation' ? 'Dari contoh di browser ini' : 'Maks. 500 item terbaru') : 'Tidak tersedia untuk peran ini';
    return header('RUANG KERJA EDITORIAL','Selamat datang di Studio','Satu tempat untuk merawat konten yang dapat dipercaya.', `${createButton()}`) +
      `<section class="hero"><div class="hero-copy"><div class="hero-kicker">✦ &nbsp; DIBUAT BERSAMA, DITINJAU MANUSIA</div><h2>Ide yang baik layak sampai dengan tepat.</h2><p>Susun draf, cek sumber dan kesesuaiannya, lalu libatkan peninjau serta penerbit yang berbeda. AI hanya membantu menyiapkan draf.</p><button type="button" class="button light" data-page="review">Lihat alur review ${icons.arrow}</button></div><div class="hero-art" aria-hidden="true">${icons.book}<span class="hero-spark">✦</span></div></section>
      <div class="metrics">${metric('Draf & revisi',count(i=>['draft','changes'].includes(i.status)),captions,'pen')}${metric('Menunggu review',count(i=>i.status==='review'),captions,'clock','amber')}${metric('Siap diterbitkan',count(i=>i.status==='approved'),captions,'check','blue')}${metric('Versi aktif',count(i=>!!i.published),captions,'layers','green')}</div>
      <div class="dashboard-grid"><div class="card-stack"><section class="card"><div class="card-head"><div><h2>Alur penerbitan</h2><p>Setiap revisi melewati keputusan manusia.</p></div><span class="pill">4 LANGKAH</span></div><div class="pipeline"><div class="step"><span class="step-index">01</span><strong>Susun draf</strong><small>Editor menulis dan mencatat sumber.</small></div><div class="step"><span class="step-index">02</span><strong>Tinjau</strong><small>Peninjau independen memeriksa isi.</small></div><div class="step"><span class="step-index">03</span><strong>Terbitkan</strong><small>Penerbit berbeda memutuskan.</small></div><div class="step"><span class="step-index">04</span><strong>Perbarui</strong><small>Periksa kembali saat jatuh tempo.</small></div></div><div class="callout"><strong>Jangan lewatkan sumber.</strong> Kelengkapan formulir bukan bukti akurasi atau izin; keduanya tetap perlu diverifikasi manusia.</div></section>
      <section class="card"><div class="card-head"><div><h2>Aktivitas pengguna</h2><p>Contoh visualisasi, bukan analitik pengguna CerdasKu.</p></div><span class="pill amber">SIMULASI</span></div>${chart()}</section></div>
      <div class="card-stack"><section class="card"><div class="card-head"><div><h2>Perlu perhatian</h2><p>Jadwal review konten</p></div><button type="button" class="text-button" data-page="review">Lihat semua →</button></div>${nextTasks()}</section>
      <section class="card"><div class="card-head"><div><h2>Konten terbaru</h2><p>${available ? 'Maksimal empat item teratas' : 'Tidak tersedia untuk peran ini'}</p></div><button type="button" class="text-button" data-page="content">Semua →</button></div>${!available ? '<div class="empty">Akses editorial tidak diberikan.</div>' : !state.items.length ? '<div class="empty">Belum ada draf.</div>' : `<div class="recent-list">${state.items.slice(0,4).map(i=>`<div class="recent-item"><span class="recent-mark">${i.payload.kind === 'soal' ? icons.pen : icons.book}</span><div><strong>${esc(i.payload.title)}</strong><small>${esc(i.payload.subject)} · versi ${esc(i.revision)}</small></div>${badge(i.status)}</div>`).join('')}</div>`}</section></div></div>`;
  }
  function filteredItems() {
    const text = query.toLocaleLowerCase('id-ID').trim();
    return snapshot().items.filter(item => {
      const statusMatch = filter === 'all' || (filter === 'draft' && ['draft','changes'].includes(item.status)) || (filter === 'published' && !!item.published) || item.status === filter;
      return statusMatch && (!text || `${item.payload.title} ${item.payload.subject} ${item.payload.level}`.toLocaleLowerCase('id-ID').includes(text));
    });
  }
  function contentPage() {
    if (!canSeeItems()) return header('PERPUSTAKAAN EDITORIAL','Konten & soal','Draf, review, dan versi terbit dalam satu alur.') + '<div class="notice">Peran ini tidak memiliki akses ke konten editorial.</div>';
    const filters = [['all','Semua'],['draft','Draf / revisi'],['review','Review'],['approved','Siap terbit'],['published','Versi aktif']];
    return header('PERPUSTAKAAN EDITORIAL','Konten & soal','Kelola materi dan soal dengan riwayat versi dan sumber.',createButton()) +
      `<div class="notice"><strong>Berbeda dari katalog bawaan.</strong> Hanya materi yang diterbitkan pada server pilot yang masuk ke menu Baca web. Soal tercatat di Studio, tetapi belum dikirim ke siswa; Android dan 504 soal contoh belum terhubung.</div>
      <div class="toolbar"><div class="filters" aria-label="Filter status">${filters.map(([id,label])=>`<button type="button" class="chip ${filter === id ? 'active' : ''}" data-filter="${id}" aria-pressed="${filter === id}">${label}</button>`).join('')}</div><label class="search-field">${icons.search}<span class="sr-only">Cari konten</span><input id="contentSearch" type="search" placeholder="Cari judul atau pelajaran" value="${esc(query)}" maxlength="100"></label></div>
      ${itemsTable(filteredItems(), 'Daftar konten','Maksimal 500 item terbaru pada server pilot.')}`;
  }
  function reviewPage() {
    if (!canSeeItems()) return header('KUALITAS KONTEN','Antrean review','Tinjau draf dan jaga materi tetap mutakhir.') + '<div class="notice">Peran ini tidak memiliki akses ke antrean editorial.</div>';
    const state = snapshot(), reviewing = state.items.filter(i=>i.status==='review'), approved = state.items.filter(i=>i.status==='approved');
    const cards = (items, empty) => items.length ? items.map(item=>`<article class="card review-card">${badge(item.status)}<h3>${esc(item.payload.title)}</h3><p>${esc(item.payload.subject)} · ${esc(item.payload.level)}<br>Versi ${esc(item.revision)} · ${esc(actorLabel(item.author_id))}</p><button type="button" class="button secondary" data-action="detail" data-id="${esc(item.id)}">Buka &amp; periksa</button></article>`).join('') : `<div class="card empty">${esc(empty)}</div>`;
    return header('KUALITAS KONTEN','Antrean review','Keputusan dan penerbitan adalah dua langkah manusia yang terpisah.') +
      `<div class="notice"><strong>Independensi:</strong> peninjau tidak boleh menjadi penulis item; penerbit harus berbeda dari penulis dan peninjau. Persetujuan saja tidak menerbitkan konten.</div>
      <div class="card-head"><div><h2>Menunggu peninjau</h2><p>${reviewing.length} item pada daftar yang dimuat</p></div><span class="pill amber">REVIEW</span></div><div class="review-grid">${cards(reviewing,'Tidak ada draf yang menunggu review.')}</div>
      <div class="card-head section-spaced"><div><h2>Menunggu keputusan penerbit</h2><p>Peninjau sudah menyetujui revisi ini.</p></div><span class="pill blue">SIAP TERBIT</span></div><div class="review-grid">${cards(approved,'Belum ada draf yang siap diterbitkan.')}</div>
      <section class="card section-spaced"><div class="card-head"><div><h2>Peninjauan berkala</h2><p>Jadwal dihitung saat penerbitan. Tugas dibuat saat diperiksa; tidak ada notifikasi otomatis.</p></div><button type="button" class="button secondary" data-action="scan" ${hasRole('editor','publisher','admin') ? '' : 'disabled'}>Periksa jatuh tempo</button></div>${nextTasks()}<p class="inline-note">Konten yang jatuh tempo tetap aktif sampai penerbit menarik atau menerbitkan revisi baru. Penjadwal harian perlu dikonfigurasi operator.</p></section>`;
  }
  function analyticsPage() {
    return header('MEMAHAMI PENGGUNA','Analisis pengguna','Contoh diagram untuk merancang pengukuran yang bertanggung jawab.') +
      `<div class="notice"><strong>Seluruh angka di halaman ini adalah simulasi.</strong> Tidak terhubung ke akun, progres, atau data siswa nyata; jangan gunakan untuk keputusan tentang individu.</div>
      <div class="metrics">${metric('Aktif per hari','24–46','Rentang contoh, bukan data riil','chart')}${metric('Sesi latihan','186','Jumlah fiktif selama 7 hari','layers','green')}${metric('Jalur terpilih','3','Kategori contoh, bukan preferensi nyata','book','blue')}${metric('Data siswa nyata','—','Belum ada koneksi analitik','shield','amber')}</div>
      <div class="analytics-grid"><section class="card"><div class="card-head"><div><h2>Pengguna aktif harian</h2><p>Contoh tujuh hari · angka fiktif</p></div><span class="pill amber">SIMULASI</span></div>${chart()}</section>
      <section class="card"><div class="card-head"><div><h2>Jalur yang dipilih</h2><p>Distribusi sesi contoh</p></div><span class="pill amber">SIMULASI</span></div><div class="legend-item"><div><span>SMA / mapel</span><strong>42%</strong></div><div class="bar-track"><i class="v42"></i></div></div><div class="legend-item"><div><span>PTN &amp; SNBT</span><strong>35%</strong></div><div class="bar-track"><i class="mint v35"></i></div></div><div class="legend-item"><div><span>Olimpiade OSN</span><strong>23%</strong></div><div class="bar-track"><i class="gold v23"></i></div></div><div class="callout"><strong>Untuk implementasi nyata:</strong> definisikan metrik, tujuan, persetujuan dan retensi; gunakan agregasi dengan ambang minimum serta cegah identifikasi ulang.</div></section></div>
      <section class="card section-spaced"><div class="card-head"><div><h2>Batas penggunaan analitik</h2><p>Rancangan, belum menjadi kontrol teknis yang lengkap</p></div></div><div class="policy-grid"><div class="policy-card"><span class="metric-icon">${icons.shield}</span><h3>Privasi sejak awal</h3><p>Hindari data sensitif dan profil individu; telaah pengolahan data anak bersama penasihat.</p></div><div class="policy-card"><span class="metric-icon green">${icons.chart}</span><h3>Agregat yang bermakna</h3><p>Tentukan definisi aktif, zona waktu, periode, dan ambang jumlah minimum sebelum mengumpulkan data.</p></div><div class="policy-card"><span class="metric-icon amber">${icons.check}</span><h3>Bukan nilai resmi</h3><p>Progres klien dapat diubah. Jangan gunakan contoh ini untuk seleksi, diagnosis, atau prediksi prestasi.</p></div></div></section>`;
  }
  let assistantInputs = {kind:'materi', subject:'Matematika', topic:'Persamaan kuadrat', level:'SMA X–XII'};
  function assistantPage() {
    const info = assistantResult ? `<div class="assistant-result"><span class="pill ${assistantResult.ai ? '' : 'amber'}">${assistantResult.ai ? 'DRAF AI · BELUM DIREVIEW' : 'TEMPLATE MANUAL · BUKAN AI'}</span><p class="inline-note">${esc(assistantResult.note)}</p><pre>${esc(assistantResult.text)}</pre><button type="button" class="button secondary" data-action="use-assistant" ${hasRole('editor') ? '' : 'disabled'}>Pindahkan ke editor</button></div>` : '';
    return header('PENDAMPING EDITOR','Asisten penyusun draf','Mulai lebih cepat tanpa menyerahkan keputusan kepada mesin.') +
      `<div class="notice"><strong>Manusia tetap memegang kendali.</strong> Agen riset hanya memakai basis pengetahuan lokal yang masih draf, bukan pencarian web. Periksa fakta, kurikulum, sumber, hak pakai, kunci dan keselamatan sebelum mengirim review.</div>
      <div class="ai-grid"><article class="card ai-card"><span class="metric-icon">${icons.search}</span><h3>1. Agen riset</h3><p>Menemukan bagian basis pengetahuan lokal yang relevan dan menandai hal yang perlu diperiksa.</p></article><article class="card ai-card"><span class="metric-icon amber">${icons.spark}</span><h3>2. Agen penyusun</h3><p>Menyiapkan draf materi atau soal. Model dapat keliru dan tidak membuktikan lisensi.</p></article><article class="card ai-card"><span class="metric-icon green">${icons.check}</span><h3>3. Tim manusia</h3><p>Editor melengkapi metadata. Peninjau dan penerbit yang berbeda memutuskan langkah berikutnya.</p></article></div>
      <div class="ai-layout section-spaced"><section class="card"><div class="card-head"><div><h2>Rancang draf</h2><p>${mode === 'simulation' ? 'Simulasi menyediakan template manual, bukan keluaran AI.' : 'AI daring memerlukan konfigurasi model di server.'}</p></div><span class="pill ${mode === 'simulation' ? 'amber' : ''}">${mode === 'simulation' ? 'SIMULASI' : 'SERVER PILOT'}</span></div>
      <form id="assistantForm"><div class="form-grid"><div class="field"><label for="aiKind">Jenis</label><select id="aiKind" name="kind"><option value="materi" ${assistantInputs.kind === 'materi' ? 'selected' : ''}>Materi</option><option value="soal" ${assistantInputs.kind === 'soal' ? 'selected' : ''}>Soal</option></select></div><div class="field"><label for="aiLevel">Jenjang</label><input id="aiLevel" name="level" value="${esc(assistantInputs.level)}" required maxlength="80"></div><div class="field"><label for="aiSubject">Mata pelajaran</label><input id="aiSubject" name="subject" value="${esc(assistantInputs.subject)}" required minlength="2" maxlength="80"></div><div class="field"><label for="aiTopic">Topik</label><input id="aiTopic" name="topic" value="${esc(assistantInputs.topic)}" required minlength="3" maxlength="160"></div></div>
      ${mode === 'server' ? `<label class="check"><input type="checkbox" name="consent" required><span>Saya setuju mengirim topik ini dan cuplikan basis pengetahuan draf ke penyedia AI yang dikonfigurasi. Jangan masukkan data siswa, pribadi, rahasia, atau teks tanpa izin.</span></label>` : '<p class="inline-note">Template tidak menghubungi model dan tidak memverifikasi fakta.</p>'}
      <div class="form-actions"><button type="submit" class="button" ${hasRole('editor') ? '' : 'disabled'}>${icons.spark} ${mode === 'server' ? 'Minta draf AI' : 'Buat template manual'}</button></div><p id="assistantStatus" class="form-status" role="alert"></p></form>${info}</section>
      <aside class="card"><div class="card-head"><div><h2>Sebelum menggunakan</h2><p>Checklist editor</p></div></div><ul class="policy-list"><li>Jangan masukkan identitas atau data pelajar.</li><li>Verifikasi setiap klaim dan kutipan dengan sumber yang layak.</li><li>Catat izin dan hak penggunaan; jangan mengandalkan klaim model.</li><li>Untuk soal, masukkan opsi, kunci dan pembahasan secara terpisah.</li><li>Simpan sebagai draf. Tidak ada fungsi terbit otomatis.</li></ul><div class="callout">${mode === 'server' ? (serverStatus.model_configured ? 'Konfigurasi model terdeteksi; konektivitas dan kualitas belum diverifikasi.' : 'Model belum dikonfigurasi pada server ini.') : 'Beralih ke server pilot dan masuk sebagai editor untuk mencoba AI daring setelah operator mengonfigurasinya.'}</div></aside></div>`;
  }
  function certificatePage() {
    return header('PENGAKUAN BELAJAR','Sertifikat penyelesaian','Rancangan bukti penyelesaian nonformal atas nama CerdasKu.') +
      `<div class="notice"><strong>CONTOH / BELUM DITERBITKAN.</strong> Ini bukan ijazah, akreditasi, sertifikasi kompetensi resmi, atau tanda tangan elektronik tersertifikasi. Masukkan hanya nama fiktif; tidak ada data peserta atau penerbitan yang disimpan.</div>
      <div class="certificate-layout"><section class="card certificate-controls"><div class="card-head"><div><h2>Pratinjau contoh</h2><p>Perubahan hanya di tampilan tab ini.</p></div></div><div class="form-grid"><div class="field full"><label for="certificateName">Nama fiktif</label><input id="certificateName" value="Alya Contoh" maxlength="80"></div><div class="field full"><label for="certificateProgram">Program contoh</label><input id="certificateProgram" value="Literasi Digital Dasar" maxlength="120"></div></div><div class="form-actions"><button type="button" class="button secondary" data-action="print-certificate">Cetak contoh</button></div><p class="inline-note">Hasil cetak tetap bertanda CONTOH / BELUM DITERBITKAN. Tidak ada nomor, QR verifikasi, atau tanda tangan.</p></section>
      <div class="certificate-preview"><article class="certificate" aria-label="Contoh sertifikat belum diterbitkan"><div class="certificate-brand"><img src="../demo/assets/cerdasku-logo.png" alt=""><span>CerdasKu</span></div><div class="certificate-label">CONTOH PENGAKUAN PEMBELAJARAN NONFORMAL</div><h2>Bukti Penyelesaian</h2><p>Pratinjau rancangan untuk</p><div class="recipient" id="certificateRecipient">Alya Contoh</div><p>pada program contoh</p><div class="program" id="certificateCourse">Literasi Digital Dasar</div><p>Bukan dokumen yang diterbitkan atau bukti kelulusan.</p><div class="certificate-watermark" aria-hidden="true">CONTOH · BELUM DITERBITKAN</div><p class="certificate-disclaimer">CONTOH / BELUM DITERBITKAN — TIDAK BERLAKU SEBAGAI BUKTI</p></article></div></div>
      <section class="card section-spaced certificate-help"><div class="card-head"><div><h2>Gerbang sebelum penerbitan nyata</h2><p>Belum diimplementasikan pada prototipe ini</p></div><span class="pill amber">PERLU PERSETUJUAN</span></div><div class="policy-grid"><div class="policy-card"><h3>Kriteria &amp; bukti</h3><p>Tetapkan kriteria penyelesaian, bukti yang dapat diaudit, identitas peserta dan pemeriksaan manusia yang berwenang. Progres demo bukan bukti.</p></div><div class="policy-card"><h3>Otoritas &amp; verifikasi</h3><p>Tetapkan penerbit berwenang, pencatatan, nomor unik, verifikasi, koreksi, dan pencabutan sebelum menerbitkan.</p></div><div class="policy-card"><h3>Status hukum &amp; privasi</h3><p>Telaah kewenangan lembaga, persetujuan sesuai usia, keamanan dan retensi. Jika butuh tanda tangan tersertifikasi, integrasikan layanan berwenang.</p></div></div></section>`;
  }
  function governancePage() {
    const state = snapshot();
    const audits = hasRole('admin') ? (state.audit.length ? `<div class="table-wrap"><table class="content-table"><thead><tr><th scope="col">Waktu (UTC)</th><th scope="col">Aktor</th><th scope="col">Tindakan</th><th scope="col">Objek</th><th scope="col">Rincian</th></tr></thead><tbody>${state.audit.map(a=>`<tr><td>${esc(timeLabel(a.created_at))}</td><td>${esc(actorLabel(a.actor_id))}</td><td>${esc(a.action)}</td><td>${esc(String(a.object_id || '').slice(0,8))}…</td><td>${esc(a.details || '{}')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Belum ada aktivitas yang dicatat dalam ruang kerja ini.</div>') : '<div class="empty">Log editorial terbatas untuk peran admin. Tidak ada data pelajar di sini.</div>';
    return header('MEMBANGUN DENGAN TANGGUNG JAWAB','Tata kelola & keberlanjutan','Kontrol yang tersedia dan pekerjaan yang perlu disepakati sebelum peluncuran.') +
      `<div class="notice"><strong>Prototipe satu server, bukan enterprise-ready.</strong> Belum ada isolasi sekolah/tenant, MFA, audit antiubah, backup teruji, moderasi, penghapusan cloud atau keamanan produksi. Skema Supabase lama memberi guru/admin akses global; jangan gunakan data siswa nyata.</div>
      <div class="policy-grid"><article class="card policy-card"><span class="metric-icon">${icons.shield}</span><h3>Peran &amp; pemisahan tugas</h3><p>Editor menyusun, peninjau independen menyetujui, penerbit berbeda mengambil keputusan. Operator tepercaya memberikan dan mencabut peran secara terpisah, bukan melalui form publik.</p></article>
      <article class="card policy-card"><span class="metric-icon green">${icons.book}</span><h3>Sumber &amp; hak cipta</h3><p>Catat sumber, hak pakai dan waktu review. Simpan bukti izin/kontrak di tempat aman; pernyataan di form bukan bukti lisensi yang valid.</p></article>
      <article class="card policy-card"><span class="metric-icon amber">${icons.clock}</span><h3>Jadwal &amp; audit</h3><p>Jatuh tempo membuat tugas jika pemeriksaan dijalankan. Log prototipe tersimpan lokal dan dapat diubah operator; belum memenuhi persyaratan audit enterprise.</p></article>
      <article class="card policy-card"><span class="metric-icon blue">${icons.shield}</span><h3>Privasi &amp; anak</h3><p>Minimalkan data, rancang persetujuan orang tua/wali yang sesuai, penilaian risiko, pelaporan, retensi, penghapusan, dan aksesibilitas sebelum pilot siswa.</p></article>
      <article class="card policy-card"><span class="metric-icon">${icons.check}</span><h3>Keluhan &amp; perlindungan</h3><p>Siapkan kanal koreksi, penarikan konten, insiden dan keluhan; jelaskan harga, syarat serta pembatalan sebelum ada transaksi.</p></article>
      <article class="card policy-card"><span class="metric-icon green">${icons.spark}</span><h3>Akuntabilitas AI</h3><p>Batasi biaya dan data, evaluasi dampak terhadap anak, moderasi keluaran dan dokumentasikan siapa memeriksa hasil; model tidak menerbitkan.</p></article></div>
      <section class="card section-spaced"><div class="card-head"><div><h2>Pendanaan yang tidak memberatkan</h2><p>Pilihan untuk diputuskan, bukan fitur pembayaran yang sudah aktif.</p></div><span class="pill green">SARAN</span></div><div class="policy-grid"><div><h3 class="detail-heading">Inti gratis, dukungan opsional</h3><p class="inline-note">Pertahankan materi inti gratis; donasi sukarela transparan dan premium opsional dengan beasiswa atau harga terjangkau.</p></div><div><h3 class="detail-heading">Kemitraan yang adil</h3><p class="inline-note">Lisensi sekolah dan sponsor dengan harga serta kontrak jelas. Jaga pemisahan sponsor dari keputusan editorial.</p></div><div><h3 class="detail-heading">Iklan bukan bawaan</h3><p class="inline-note">Hindari penjualan data dan iklan berbasis profil anak. Jika iklan kontekstual dipertimbangkan, lakukan asesmen anak, moderasi, transparansi dan review hukum terlebih dahulu.</p></div></div></section>
      <section class="card section-spaced"><div class="card-head"><div><h2>Jejak aktivitas editorial</h2><p>${mode === 'simulation' ? 'Hanya aktivitas simulasi di browser ini.' : 'Maksimum 80 peristiwa terbaru; bukan log antiubah.'}</p></div><span class="pill gray">TERBATAS</span></div>${audits}</section>
      <section class="card section-spaced"><div class="card-head"><div><h2>Rujukan untuk telaah hukum</h2><p>Verifikasi perubahan peraturan dan penerapannya bersama penasihat sebelum peluncuran.</p></div></div><div class="link-list"><a href="https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022" target="_blank" rel="noopener noreferrer">UU 27/2022 · Pelindungan Data Pribadi ↗</a><a href="https://jdih.komdigi.go.id/produk_hukum/view/id/965/t/peraturan+pemerintah+nomor+17+tahun+2025" target="_blank" rel="noopener noreferrer">PP 17/2025 · Pelindungan anak dalam PSE ↗</a><a href="https://jdih.komdigi.go.id/produk_hukum/view/id/1007/t/peraturan+menteri+komunikasi+dan+digital+nomor+9+tahun+2026" target="_blank" rel="noopener noreferrer">Permenkomdigi 9/2026 · Penyelenggaraan pelindungan anak ↗</a><a href="https://peraturan.bpk.go.id/Details/38690/uu-no-28-tahun-2014" target="_blank" rel="noopener noreferrer">UU 28/2014 · Hak Cipta ↗</a><a href="https://peraturan.bpk.go.id/Home/Details/43920" target="_blank" rel="noopener noreferrer">UU 20/2003 · Sistem Pendidikan Nasional ↗</a><a href="https://peraturan.bpk.go.id/Details/45288/uu-no" target="_blank" rel="noopener noreferrer">UU 8/1999 · Perlindungan Konsumen ↗</a></div></section>`;
  }
  function render() {
    const state = snapshot();
    $('#pageCrumb').textContent = names[page];
    document.querySelectorAll('#mainNav [data-page]').forEach(button => {
      if (button.dataset.page === page) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current');
    });
    $('#navReviewCount').textContent = canSeeItems() ? state.items.filter(i=>i.status==='review').length : '—';
    $('#environmentLabel').classList.toggle('server',mode === 'server');
    $('#environmentLabel').innerHTML = `<span></span> ${mode === 'server' ? 'Server pilot' : 'Simulasi lokal'}`;
    $('#rolePickerLabel').hidden = mode === 'server';
    $('#accountButton').textContent = mode === 'server' ? 'Keluar server' : 'Masuk server';
    const banner = $('#modeBanner'); banner.classList.toggle('live', mode === 'server');
    banner.innerHTML = mode === 'server' ? `<div class="mode-icon" aria-hidden="true">i</div><div><strong>Server pilot terhubung.</strong> Peran: ${esc(state.roles.map(r=>roleNames[r] || r).join(', '))}. Publikasi materi dapat muncul di web Baca pada server ini. Jangan gunakan data siswa nyata.</div>` : `<div class="mode-icon" aria-hidden="true">i</div><div><strong>Anda sedang di simulasi.</strong> Data contoh dan perubahan hanya ada di browser ini; tidak diterbitkan ke siswa.</div><button type="button" data-action="reset-simulation">Reset contoh</button>`;
    $('#storageWarning').hidden = durable || mode === 'server';
    const pages = {overview,content:contentPage,review:reviewPage,analytics:analyticsPage,assistant:assistantPage,certificate:certificatePage,governance:governancePage};
    $('#pageContent').innerHTML = pages[page]();
  }
  function openDialog(html) {
    $('#modalContent').innerHTML = html;
    if (!$('#modal').open) $('#modal').showModal();
    $('#modalTitle')?.focus();
  }
  function closeDialog() { if ($('#modal').open) $('#modal').close(); }
  const dialogHead = (title, description) => `<div class="dialog-head"><div><div class="eyebrow">CERDASKU STUDIO</div><h2 id="modalTitle" tabindex="-1">${esc(title)}</h2><p>${esc(description)}</p></div><button class="close-button" type="button" data-action="close-dialog" aria-label="Tutup">×</button></div>`;
  function showError(error) { const target = ($('#modal').open && $('#modalError')) || $('#assistantStatus'); if (target) target.textContent = error?.message || 'Permintaan gagal.'; else report(error?.message || 'Permintaan gagal.'); }
  function findItem(id) { return snapshot().items.find(item => item.id === id); }
  function openDetail(id) {
    const item = findItem(id); if (!item) return report('Item tidak ditemukan.');
    const p = item.payload, link = safeUrl(p.source_url);
    const review = item.latest_review ? `<div class="detail-box"><strong>Review terakhir · versi ${esc(item.latest_review.revision)}</strong><p class="inline-note">${esc(actorLabel(item.latest_review.reviewer_id))} · ${esc(dateLabel(item.latest_review.created_at))} · ${item.latest_review.decision === 'approve' ? 'Disetujui' : 'Perlu revisi'}</p><p class="inline-note">${esc(checksSummary(item.latest_review.checks))}</p><p class="detail-text">${esc(item.latest_review.note)}</p></div>` : '';
    const quiz = p.kind === 'soal' ? `<div class="detail-heading">Opsi, kunci dan pembahasan</div><p class="detail-text">${esc((p.options || []).map((x,i)=>`${'ABCDE'[i]}. ${x}`).join('\n'))}\nKunci: ${esc(p.answer || 'Belum diisi')}\nPembahasan: ${esc(p.explanation || 'Belum diisi')}</p>` : '';
    const actions = [`<button type="button" class="button secondary" data-action="history" data-id="${esc(id)}">Riwayat versi</button>`];
    if (hasRole('editor') && item.status !== 'review') actions.push(`<button type="button" class="button secondary" data-action="edit" data-id="${esc(id)}">Sunting draf</button>`);
    if (hasRole('editor') && ['draft','changes'].includes(item.status)) actions.push(`<button type="button" class="button" data-action="submit-review" data-id="${esc(id)}">Kirim untuk review</button>`);
    if (hasRole('reviewer') && item.status === 'review') actions.push(`<button type="button" class="button" data-action="open-review" data-id="${esc(id)}">Tinjau draf</button>`);
    if (hasRole('publisher') && item.status === 'approved') actions.push(`<button type="button" class="button" data-action="publish" data-id="${esc(id)}">Putuskan penerbitan</button>`);
    if (hasRole('publisher') && item.published) actions.push(`<button type="button" class="button danger" data-action="open-withdraw" data-id="${esc(id)}">Tarik versi aktif</button>`);
    const published = item.published ? `Versi ${esc(item.published_revision)} aktif · review berikutnya ${esc(dateLabel(item.next_review))}.` : 'Tidak ada versi aktif.';
    openDialog(dialogHead(p.title, `${p.subject} · ${p.level}`) + `<div class="detail-meta">${badge(item.status)}<span class="pill gray">Versi ${esc(item.revision)}</span><span class="pill gray">${p.origin === 'ai' ? 'Draf AI' : 'Disusun manual'}</span></div><p class="inline-note">Penulis revisi: ${esc(actorLabel(item.author_id))} · ${published}</p><div class="detail-heading">${p.kind === 'soal' ? 'Pertanyaan' : 'Isi materi'}</div><p class="detail-text">${esc(p.body)}</p>${quiz}<div class="detail-box"><strong>Sumber &amp; hak pakai</strong><p class="detail-text">${esc(p.source_kind === 'licensed' ? 'Sumber berlisensi' : 'Dibuat internal / draf')}: ${esc(p.source_name || 'Belum diisi')}\n${esc(p.rights || 'Keterangan hak pakai belum diisi.')}\nInterval review: ${esc(p.review_days)} hari.</p>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">Lihat sumber ↗</a>` : ''}</div>${review}<p class="inline-note">Mengubah draf yang disetujui membatalkan persetujuan. Versi lama yang aktif tetap terbit sampai ditarik atau diganti.</p><div class="form-actions">${actions.length ? actions.join('') : '<span class="inline-note">Tidak ada tindakan untuk peran dan status ini.</span>'}</div><p class="form-status" id="modalError" role="alert"></p>`);
  }
  async function historyDialog(item) {
    if (!item) return;
    const history = await api('history', {id:item.id});
    const versions = history.revisions.map(v => `<details class="detail-box"><summary>Versi ${esc(v.revision)} · ${esc(actorLabel(v.author_id))} · ${esc(dateLabel(v.created_at))}</summary><p class="detail-text">${esc(v.payload.title)}\n${esc(v.payload.body)}</p><p class="inline-note">Sumber: ${esc(v.payload.source_name || 'Belum diisi')} · ${esc(v.payload.rights || 'Hak pakai belum diisi')}</p>${v.payload.kind === 'soal' ? `<p class="detail-text">${esc((v.payload.options || []).map((x,i)=>`${'ABCDE'[i]}. ${x}`).join('\n'))}\nKunci: ${esc(v.payload.answer)}\n${esc(v.payload.explanation)}</p>` : ''}</details>`).join('');
    const reviews = history.reviews.length ? history.reviews.map(r => `<div class="detail-box"><strong>Versi ${esc(r.revision)} · ${r.decision === 'approve' ? 'Disetujui' : 'Perlu revisi'}</strong><p class="inline-note">${esc(actorLabel(r.reviewer_id))} · ${esc(dateLabel(r.created_at))}</p><p class="inline-note">${esc(checksSummary(r.checks))}</p><p class="detail-text">${esc(r.note)}</p></div>`).join('') : '<p class="inline-note">Belum ada review.</p>';
    openDialog(dialogHead('Riwayat versi & review', `${item.payload.title} · maksimal 50 versi dan 50 review terakhir`) + `<h3 class="detail-heading">Versi tersimpan</h3>${versions || '<p class="inline-note">Belum ada riwayat.</p>'}<h3 class="detail-heading">Keputusan peninjau</h3>${reviews}<div class="form-actions"><button type="button" class="button secondary" data-action="detail" data-id="${esc(item.id)}">Kembali ke detail</button></div><p class="form-status" id="modalError" role="alert"></p>`);
  }
  function editorDialog(item = null, prefill = null) {
    if (!hasRole('editor')) return report('Peran editor diperlukan.');
    const p = item?.payload || prefill || {kind:'materi',title:'',subject:'',level:'SMA X–XII',body:'',source_kind:'original',source_name:'',source_url:'',rights:'',review_days:90,options:[],answer:'',explanation:'',origin:'manual'};
    const optionFields = ['A','B','C','D','E'].map((letter,i)=>`<div class="field"><label for="opt${letter}">Opsi ${letter}${letter === 'E' ? ' (opsional)' : ''}</label><input id="opt${letter}" name="option${letter}" maxlength="400" value="${esc(p.options?.[i] || '')}"></div>`).join('');
    openDialog(dialogHead(item ? 'Sunting revisi' : 'Buat draf baru', 'Simpan terlebih dahulu. Draf tidak akan diterbitkan secara otomatis.') +
      `<form id="editorForm" data-id="${esc(item?.id || '')}" data-revision="${esc(item?.revision || '')}" data-origin="${esc(p.origin || 'manual')}"><div class="form-grid"><div class="field"><label for="draftKind">Jenis konten</label><select id="draftKind" name="kind"><option value="materi" ${p.kind === 'materi' ? 'selected' : ''}>Materi</option><option value="soal" ${p.kind === 'soal' ? 'selected' : ''}>Soal</option></select></div><div class="field"><label for="draftLevel">Jenjang</label><input id="draftLevel" name="level" required maxlength="80" value="${esc(p.level)}"></div>
      <div class="field full"><label for="draftTitle">Judul</label><input id="draftTitle" name="title" required minlength="3" maxlength="180" value="${esc(p.title)}" placeholder="Contoh: Mengenal peluang"></div><div class="field full"><label for="draftSubject">Mata pelajaran</label><input id="draftSubject" name="subject" required minlength="2" maxlength="80" value="${esc(p.subject)}" placeholder="Contoh: Matematika"></div>
      <div class="field full"><label for="draftBody">Isi materi / pertanyaan</label><textarea id="draftBody" name="body" required minlength="10" maxlength="8000" placeholder="Tuliskan isi draf di sini">${esc(p.body)}</textarea><small>Jangan masukkan data siswa atau informasi rahasia. Jika AI menulis soal, pisahkan opsi, kunci dan pembahasan di bawah.</small></div>
      <fieldset class="fieldset field full" id="questionFields" ${p.kind === 'soal' ? '' : 'hidden'}><legend>Detail soal</legend><div class="form-grid">${optionFields}<div class="field"><label for="draftAnswer">Kunci jawaban</label><select id="draftAnswer" name="answer"><option value="">Belum diisi</option>${'ABCDE'.split('').map(x=>`<option value="${x}" ${p.answer === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div><div class="field full"><label for="draftExplanation">Pembahasan</label><textarea id="draftExplanation" name="explanation" maxlength="3000">${esc(p.explanation || '')}</textarea></div></div><small class="inline-note">Sebelum review: minimal 4 opsi berbeda, satu kunci yang cocok, dan pembahasan minimal 10 karakter.</small></fieldset>
      <div class="field"><label for="draftSourceKind">Jenis sumber</label><select id="draftSourceKind" name="source_kind"><option value="original" ${p.source_kind === 'original' ? 'selected' : ''}>Dibuat internal / draf</option><option value="licensed" ${p.source_kind === 'licensed' ? 'selected' : ''}>Sumber berlisensi</option></select></div><div class="field"><label for="draftSourceName">Nama sumber / pencipta</label><input id="draftSourceName" name="source_name" maxlength="200" value="${esc(p.source_name)}" placeholder="Isi sebelum review"></div>
      <div class="field full"><label for="draftSourceUrl">URL sumber HTTPS</label><input id="draftSourceUrl" name="source_url" type="url" maxlength="500" value="${esc(p.source_url)}" placeholder="Wajib untuk sumber berlisensi"><small>Tautan tidak diperiksa otomatis dan bukan bukti hak pakai.</small></div>
      <div class="field full"><label for="draftRights">Keterangan hak pakai</label><textarea id="draftRights" name="rights" maxlength="500" placeholder="Jelaskan lisensi dan dasar izin sebelum review">${esc(p.rights)}</textarea><small>Untuk materi terbit, keterangan ini tampil publik. Jangan masukkan data pribadi, rahasia, atau isi kontrak.</small></div>
      <div class="field"><label for="draftReviewDays">Review ulang (hari)</label><input id="draftReviewDays" name="review_days" type="number" min="7" max="365" required value="${esc(p.review_days)}"></div></div>
      ${item?.published ? '<div class="notice">Versi lama tetap aktif sampai ditarik atau diganti oleh penerbit.</div>' : ''}<div class="form-actions"><button class="button" type="submit">Simpan draf</button><button class="button secondary" type="button" data-action="close-dialog">Batal</button></div><p class="form-status" id="modalError" role="alert"></p></form>`);
  }
  function reviewDialog(item) {
    if (!item || !hasRole('reviewer')) return report('Peran peninjau diperlukan.');
    openDialog(dialogHead('Tinjau draf', `${item.payload.title} · versi ${item.revision}`) + `<form id="reviewForm" data-id="${esc(item.id)}" data-revision="${esc(item.revision)}"><p class="inline-note">Buka detail dan periksa seluruh isi serta bukti hak pakai. Persetujuan tidak menerbitkan konten; peninjau tidak boleh menjadi penulis.</p><fieldset class="fieldset"><legend>Pemeriksaan peninjau</legend><label class="check"><input type="checkbox" name="accuracy"><span>Akurasi materi; untuk soal: satu jawaban terbaik, kunci dan pembahasan benar.</span></label><label class="check"><input type="checkbox" name="curriculum"><span>Sesuai kurikulum, jenjang, dan tujuan belajar.</span></label><label class="check"><input type="checkbox" name="source_rights"><span>Sumber, lisensi dan hak penggunaan telah diperiksa manusia.</span></label><label class="check"><input type="checkbox" name="child_safety"><span>Bahasa, aksesibilitas, bias dan keselamatan anak telah diperiksa.</span></label></fieldset><div class="field section-spaced"><label for="reviewNote">Catatan peninjau</label><textarea id="reviewNote" name="note" minlength="10" maxlength="1000" required placeholder="Jelaskan hasil pemeriksaan atau perubahan yang diperlukan"></textarea><small>Jangan masukkan data siswa atau informasi rahasia.</small></div><div class="form-actions"><button class="button" type="submit" name="decision" value="approve">Setujui revisi</button><button class="button secondary" type="submit" name="decision" value="changes">Minta revisi</button><button class="button secondary" type="button" data-action="detail" data-id="${esc(item.id)}">Kembali ke detail</button></div><p class="form-status" id="modalError" role="alert"></p></form>`);
  }
  function withdrawDialog(item) {
    if (!item || !hasRole('publisher')) return report('Peran penerbit diperlukan.');
    openDialog(dialogHead('Tarik versi aktif', item.payload.title) + `<form id="withdrawForm" data-id="${esc(item.id)}"><div class="notice">${mode === 'simulation' ? 'Ini hanya mengubah contoh di browser.' : 'Materi yang ditarik tidak lagi ditampilkan dalam feed Baca web pada server ini. Salinan atau cache pihak lain tidak otomatis terhapus.'}</div><div class="field"><label for="withdrawReason">Alasan penarikan</label><textarea id="withdrawReason" name="reason" minlength="10" maxlength="500" required placeholder="Jelaskan alasan penarikan untuk audit editorial"></textarea><small>Jangan masukkan data pribadi atau rahasia.</small></div><div class="form-actions"><button class="button danger" type="submit">Tarik versi aktif</button><button class="button secondary" type="button" data-action="close-dialog">Batal</button></div><p class="form-status" id="modalError" role="alert"></p></form>`);
  }
  function accountDialog() {
    if (!serverStatus.configured) {
      openDialog(dialogHead('Server pilot belum dikonfigurasi', 'Simulasi tetap dapat digunakan tanpa akun.') + `<div class="notice">Untuk mengaktifkan alur server, operator harus mengonfigurasi Supabase Auth, lokasi database privat, origin, serta memberikan peran ke akun uji secara terpisah. Lihat admin-dashboard/README.md. Jangan gunakan data siswa nyata.</div><button class="button secondary" type="button" data-action="close-dialog">Kembali ke simulasi</button>`); return;
    }
    openDialog(dialogHead('Masuk ke server pilot', 'Gunakan akun staf uji yang perannya telah diberikan oleh operator.') + `<div class="notice">Ini prototipe satu server, belum aman untuk data siswa nyata. Token disimpan hanya di memori tab dan hilang saat halaman ditutup; sesi dapat kedaluwarsa.</div><form id="loginForm"><div class="form-grid"><div class="field full"><label for="staffEmail">Email akun staf uji</label><input id="staffEmail" name="email" type="email" autocomplete="username" required maxlength="254"></div><div class="field full"><label for="staffPassword">Kata sandi</label><div class="staff-password"><input id="staffPassword" name="password" type="password" autocomplete="current-password" required maxlength="128"><button type="button" class="button secondary" data-action="toggle-password" aria-label="Tampilkan kata sandi" aria-pressed="false">Tampilkan</button></div><small>Lupa kata sandi? Buka ruang belajar, lalu pilih Akun → Lupa kata sandi.</small></div></div><div class="form-actions"><button type="submit" class="button">Masuk server</button><button type="button" class="button secondary" data-action="close-dialog">Batal</button></div><p class="form-status" id="modalError" role="alert"></p></form>`);
  }
  function supabaseConfig() {
    const cfg = window.CerdasKuSupabaseConfig || {};
    try {
      const url = new URL(cfg.url);
      if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash || !/^sb_publishable_[A-Za-z0-9_-]{1,256}$/.test(cfg.publishableKey || '')) return null;
      return {url:url.origin,key:cfg.publishableKey};
    } catch (_) { return null; }
  }
  async function revokeToken(value) {
    const cfg = supabaseConfig(); if (!cfg || !value) return false;
    try { const response = await fetch(`${cfg.url}/auth/v1/logout`, {method:'POST', redirect:'error', credentials:'omit', cache:'no-store', headers:{apikey:cfg.key,Authorization:`Bearer ${value}`}}); return response.ok; } catch (_) { return false; }
  }
  async function login(form) {
    const cfg = supabaseConfig(); if (!cfg) fail('Konfigurasi Supabase browser tidak valid.');
    if (!serverStatus.configured) fail('Server pilot belum dikonfigurasi.');
    const fields = new FormData(form), password = String(fields.get('password') || '');
    let response;
    try { response = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {method:'POST',redirect:'error',credentials:'omit',cache:'no-store',headers:{apikey:cfg.key,'Content-Type':'application/json'},body:JSON.stringify({email:String(fields.get('email') || '').trim(),password})}); }
    catch (_) { fail('Layanan autentikasi tidak dapat dihubungi.'); }
    let data = {}; try { data = await response.json(); } catch (_) { /* generic failure */ }
    if (!response.ok || typeof data.access_token !== 'string' || !data.access_token || data.access_token.length > 8192) fail('Masuk gagal. Periksa akun uji dan konfigurasi Auth.');
    token = data.access_token; mode = 'server';
    try { await refresh(); }
    catch (error) { const rejected = token; token = null; mode = 'simulation'; liveState = null; await revokeToken(rejected); throw error; }
    assistantResult = null; assistantDraft = null; closeDialog(); render(); report('Masuk server pilot berhasil.');
  }
  async function mutate(action, data, message) {
    let committed = false;
    try {
      const result = await api(action, data); committed = true;
      try { await refresh(); } catch (_) { closeDialog(); render(); report('Tindakan diterima, tetapi daftar gagal dimuat ulang. Periksa server sebelum mengulang.'); return; }
      closeDialog(); render(); report(typeof message === 'function' ? message(result) : message);
    } catch (error) { if (!committed) showError(error); }
  }
  document.addEventListener('click', async event => {
    const target = event.target.closest('button'); if (!target) return;
    if (target.dataset.page) {
      page = target.dataset.page in names ? target.dataset.page : 'overview'; query = ''; filter = 'all'; render();
      const heading = $('#pageContent h1'); if (heading) { heading.tabIndex = -1; heading.focus({preventScroll:true}); }
      window.scrollTo({top:0,behavior:'auto'}); return;
    }
    if (target.dataset.filter) { filter = target.dataset.filter; render(); return; }
    const action = target.dataset.action, id = target.dataset.id, item = id && findItem(id);
    if (!action) return;
    if (action === 'toggle-password') {
      const input = $('#staffPassword'); if (!input) return;
      const showing = input.type === 'password'; input.type = showing ? 'text' : 'password';
      target.textContent = showing ? 'Sembunyikan' : 'Tampilkan';
      target.setAttribute('aria-label', showing ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
      target.setAttribute('aria-pressed', String(showing)); return;
    }
    if (action === 'close-dialog') { closeDialog(); return; }
    if (action === 'detail') { openDetail(id); return; }
    if (action === 'create') { editorDialog(); return; }
    if (action === 'edit') { if (item) editorDialog(item); return; }
    if (action === 'open-review') { reviewDialog(item); return; }
    if (action === 'open-withdraw') { withdrawDialog(item); return; }
    if (action === 'history') {
      if (busy) return;
      busy = true; try { await historyDialog(item); } catch (error) { showError(error); } finally { busy = false; } return;
    }
    if (action === 'account') {
      if (mode === 'simulation') accountDialog();
      else {
        const previous = token; token = null; liveState = null; mode = 'simulation'; assistantResult = null; assistantDraft = null; render();
        report(await revokeToken(previous) ? 'Sesi server dicabut dan token lokal dihapus.' : 'Token lokal dihapus; pencabutan sesi server gagal atau belum terhubung.');
      }
      return;
    }
    if (action === 'reset-simulation') {
      if (mode === 'simulation' && window.confirm('Reset seluruh draf dan aktivitas simulasi di browser ini? Data server tidak berubah.')) {
        simulation = sampleData(); const saved = persist(); assistantResult = null; assistantDraft = null; render();
        report(saved ? 'Contoh simulasi direset di browser ini.' : 'Contoh direset di tab, tetapi data lama mungkin masih tersimpan; hapus data situs di browser.');
      }
      return;
    }
    if (action === 'use-assistant') { if (assistantDraft) editorDialog(null, assistantDraft); return; }
    if (action === 'print-certificate') { document.body.classList.add('printing-certificate'); window.print(); return; }
    if (busy) return;
    if (action === 'scan') {
      busy = true; try { await mutate('scan-due', {}, result => `${result.created} tugas jatuh tempo dibuat${mode === 'simulation' ? ' dalam simulasi' : ''}.`); } finally { busy = false; } return;
    }
    if (!item) return;
    if (action === 'submit-review') {
      busy = true; try { await mutate('submit',{id:item.id,revision:item.revision},'Draf dikirim ke antrean review.'); } finally { busy = false; } return;
    }
    if (action === 'publish') {
      const destination = mode === 'simulation' ? 'Ini hanya simulasi di browser dan tidak sampai ke siswa.' : item.payload.kind === 'materi' ? 'Materi akan tampil pada feed Baca web server pilot ini.' : 'Status soal tercatat di Studio, tetapi soal belum terhubung ke siswa.';
      if (!window.confirm(`Terbitkan versi ${item.revision} “${item.payload.title}”? ${destination} Pastikan Anda berbeda dari penulis dan peninjau.`)) return;
      busy = true; try { await mutate('publish',{id:item.id,revision:item.revision},result=>`Keputusan penerbitan dicatat. Review berikutnya: ${dateLabel(result.next_review)}.`); } finally { busy = false; }
    }
  });
  document.addEventListener('change', event => {
    if (event.target.id === 'persona' && mode === 'simulation') {
      persona = event.target.value in personas ? event.target.value : 'editor'; assistantResult = null; assistantDraft = null; render();
    }
    if (event.target.id === 'draftKind') $('#questionFields').hidden = event.target.value !== 'soal';
  });
  document.addEventListener('input', event => {
    if (event.target.id === 'contentSearch') {
      query = event.target.value; const items = filteredItems(); $('#itemsBody').innerHTML = itemRows(items);
      const label = $('.table-card .card-head .pill'); if (label) label.textContent = `${items.length} ditampilkan`;
    }
    if (event.target.id === 'certificateName') $('#certificateRecipient').textContent = event.target.value.trim() || 'Nama contoh';
    if (event.target.id === 'certificateProgram') $('#certificateCourse').textContent = event.target.value.trim() || 'Program contoh';
  });
  document.addEventListener('submit', async event => {
    const form = event.target; if (!['editorForm','reviewForm','withdrawForm','loginForm','assistantForm'].includes(form.id)) return;
    event.preventDefault(); if (busy) return; busy = true;
    const button = event.submitter; if (button) button.disabled = true;
    try {
      const data = new FormData(form);
      if (form.id === 'loginForm') { try { await login(form); } finally { if (form.elements.password) form.elements.password.value = ''; } }
      else if (form.id === 'editorForm') {
        const options = 'ABCDE'.split('').map(letter=>String(data.get(`option${letter}`) || '').trim());
        while (options.length && !options[options.length - 1]) options.pop();
        const content = {kind:data.get('kind'),title:String(data.get('title') || '').trim(),subject:String(data.get('subject') || '').trim(),level:String(data.get('level') || '').trim(),body:String(data.get('body') || '').trim(),
          source_kind:data.get('source_kind'),source_name:String(data.get('source_name') || '').trim(),source_url:String(data.get('source_url') || '').trim(),rights:String(data.get('rights') || '').trim(),review_days:Number(data.get('review_days')),
          options: data.get('kind') === 'soal' ? options : [], answer:data.get('kind') === 'soal' ? String(data.get('answer') || '') : '', explanation:data.get('kind') === 'soal' ? String(data.get('explanation') || '').trim() : '',origin:form.dataset.origin || 'manual'};
        const editing = !!form.dataset.id; const payload = editing ? {id:form.dataset.id,revision:Number(form.dataset.revision),content} : {content};
        await mutate(editing ? 'edit' : 'create',payload,'Draf tersimpan; belum diterbitkan.');
      } else if (form.id === 'reviewForm') {
        const decision = event.submitter?.value; if (!['approve','changes'].includes(decision)) fail('Pilih keputusan review.');
        const checks = Object.fromEntries(checksKeys.map(k=>[k,data.has(k)]));
        await mutate('review',{id:form.dataset.id,revision:Number(form.dataset.revision),decision,checks,note:String(data.get('note') || '').trim()},decision === 'approve' ? 'Review disetujui; masih menunggu keputusan penerbit.' : 'Draf dikembalikan untuk revisi.');
      } else if (form.id === 'withdrawForm') {
        await mutate('withdraw',{id:form.dataset.id,reason:String(data.get('reason') || '').trim()},'Versi aktif ditarik.');
      } else if (form.id === 'assistantForm') {
        assistantInputs = {kind:String(data.get('kind')), subject:String(data.get('subject') || '').trim(), topic:String(data.get('topic') || '').trim(), level:String(data.get('level') || '').trim()};
        if (assistantInputs.subject.length < 2 || assistantInputs.topic.length < 3 || !assistantInputs.level) fail('Isi mata pelajaran, topik, dan jenjang terlebih dahulu.');
        let text, isAI = false, note;
        if (mode === 'simulation') {
          text = `Tujuan belajar: jelaskan konsep ${assistantInputs.topic}.\n\nKonsep utama: [isi dan verifikasi bersama sumber yang layak].\n\nContoh: [tulis contoh orisinal dan periksa ketepatannya].\n\nHal yang perlu diperiksa: kesesuaian jenjang, hak pakai, bias dan keselamatan.`;
          note = 'Template statis ini bukan hasil AI. Lengkapi dan verifikasi secara manual.';
        } else {
          const result = await api('assist',{...assistantInputs,consent:data.has('consent')});
          text = result.draft; isAI = true;
          note = `Agen yang menjawab: ${(result.agents || []).join(', ')}. Cuplikan lokal: ${(result.source_titles || []).join('; ') || 'tidak ada'}. Semua masih draf, bukan bukti kebenaran atau izin.`;
        }
        assistantResult = {text,ai:isAI,note};
        assistantDraft = {kind:assistantInputs.kind,title:`${assistantInputs.subject}: ${assistantInputs.topic}`.slice(0,180),subject:assistantInputs.subject,level:assistantInputs.level,body:text.slice(0,8000),source_kind:'original',source_name:'',source_url:'',rights:'',review_days:90,options:[],answer:'',explanation:'',origin:isAI ? 'ai' : 'manual'};
        render(); report(isAI ? 'Draf AI siap diperiksa; belum disimpan atau diterbitkan.' : 'Template manual siap dipindahkan ke editor.');
      }
    } catch (error) { showError(error); }
    finally { busy = false; if (button?.isConnected) button.disabled = false; }
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('printing-certificate'));
  render();
  // This flag is only a configuration hint, not a health or security check.
  fetch('../studio-status',{cache:'no-store',credentials:'omit',redirect:'error'}).then(response=>response.ok ? response.json() : null)
    .then(result=>{ if (result && typeof result.configured === 'boolean') serverStatus = result; }).catch(()=>{});
})();
