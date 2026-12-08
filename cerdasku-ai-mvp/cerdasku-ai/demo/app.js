const questions=[
 {id:'math-quadratic',subject:'MATEMATIKA',topic:'Aljabar · Level 2',question:'Akar-akar persamaan x² − 5x + 6 = 0 adalah …',options:['1 dan 6','2 dan 3','−2 dan −3','5 dan 1'],answer:1,explanation:'Jumlah akar = 5 dan hasil kali akar = 6. Pasangan yang cocok adalah 2 dan 3.',trick:'Cari dua faktor dari 6 yang jumlahnya 5. Jadi, (x − 2)(x − 3) = 0.'},
 {id:'physics-fall',subject:'FISIKA',topic:'Gerak jatuh bebas · Level 2',question:'Benda dijatuhkan dari keadaan diam pada ketinggian 45 m. Jika g = 10 m/s² dan hambatan udara diabaikan, waktu untuk mencapai tanah adalah …',options:['2 sekon','3 sekon','4 sekon','4,5 sekon'],answer:1,explanation:'t = √(2h/g) = √(90/10) = √9 = 3 sekon.',trick:'Untuk benda mulai dari diam, t = √(2h/g) = √(2 × 45/10) = 3 s. Periksa satuan tinggi dalam meter.'},
 {id:'biology-genetics',subject:'BIOLOGI',topic:'Genetika · Level 1',question:'Pada persilangan Aa × Aa dengan dominansi penuh, rasio fenotip dominan : resesif adalah …',options:['1 : 1','2 : 1','3 : 1','9 : 3 : 3 : 1'],answer:2,explanation:'Kemungkinan genotipe AA, Aa, Aa, aa menghasilkan tiga fenotip dominan dan satu resesif.',trick:'Buat kotak Punnett 2 × 2, lalu hitung fenotip. Rasio 3 : 1 berlaku untuk asumsi dominansi penuh.'},
 {id:'literacy-evidence',subject:'LITERASI',topic:'Membaca kritis · Level 1',question:'Sebuah artikel menyebut, “Siswa yang tidur cukup memiliki nilai lebih tinggi.” Apa yang perlu diperiksa sebelum menyimpulkan tidur menyebabkan nilai meningkat?',options:['Warna halaman artikel','Apakah ada bukti dan faktor lain yang dikendalikan','Jumlah komentar pembaca','Panjang judulnya'],answer:1,explanation:'Hubungan dua hal belum otomatis membuktikan sebab-akibat. Periksa desain penelitian, bukti, dan faktor lain.',trick:'Pisahkan klaim, bukti, dan opini. Tanyakan: siapa penulisnya, datanya dari mana, dan apa penjelasan alternatifnya?'}
];
const navItems=[['home','home','Beranda'],['practice','pencil','Latihan'],['sma','books','Kelas'],['ptn','campus','PTN / SNBT'],['osn','award','OSN'],['tricks','spark','Trik'],['literacy','read','Baca'],['tutor','chat','Tutor'],['progress','chart','Progres'],['account','user','Akun']];
const progress = window.CerdasKuProgress;
const practiceIds = questions.map(q => q.id);
const catalogQuestions = window.CerdasKuExamBank.questions;
const questionIds = [...practiceIds, ...catalogQuestions.map(q => q.id)];
function getStorage() {
  try { return window.localStorage; } catch (_) { return null; }
}
const storage = getStorage();
const GUIDE_KEY = 'cerdasku-guide-dismissed-v1';
function guideWasDismissed() {
  try { return storage?.getItem(GUIDE_KEY) === '1'; } catch (_) { return false; }
}
const state = {
  view: 'home', index: 0, selected: -1, checked: false, reviewMode: false, reviewBankId: null,
  guideVisible: !guideWasDismissed(), accountMode: 'signin', accountEmail: '',
  xpEarned: 0, reviewDate: null, storageAvailable: !!storage,
  activeQuestion: null,
  progress: progress.load(storage, questionIds, practiceIds),
  catalogFilters: {sma:{subject:'all',grade:'all',year:'all',query:'',page:1,materialPage:1}, ptn:{subject:'all',track:'all',year:'all',query:'',page:1,materialPage:1}, osn:{subject:'all',year:'all',query:'',page:1,materialPage:1}, literacy:{subject:'all',year:'all',query:'',page:1,materialPage:1}},
  catalogLessons: {sma:null, ptn:null, osn:null, literacy:null},
  trickFilters: {collection:'all', query:'', page:1},
  catalogAnswers: Object.create(null),
};
// Keep the guest snapshot independently of the active account. If browser storage
// is blocked or full, it must survive login/logout for the lifetime of this tab.
let guestProgress = state.progress, guestStorageAvailable = state.storageAvailable;
let naraMemory = null, naraOnline = false, naraPending = false, naraEpoch = 0, naraAbort = null;
let accountView = null;
function accountChanged(info) {
  const hadAccount = accountView?.signedIn, previousUser = accountView?.userId;
  accountView = info;
  if (info.signedIn) {
    state.progress = info.progress;
    state.storageAvailable = info.durable;
  } else if (hadAccount) {
    state.progress = guestProgress;
    state.storageAvailable = guestStorageAvailable;
  }
  if (hadAccount !== undefined && (hadAccount !== info.signedIn || previousUser !== info.userId)) {
    naraSwitchScope(info.userId);
    // Choices belong to the previous view of progress, not the new identity.
    state.catalogAnswers = Object.create(null);
    state.selected = -1; state.checked = false; state.activeQuestion = null;
    state.reviewMode = false; state.reviewBankId = null;
    state.xpEarned = 0; state.reviewDate = null;
  }
  if (document.getElementById('view')?.children.length) {
    const identityChanged = hadAccount !== undefined && (hadAccount !== info.signedIn || previousUser !== info.userId);
    if (identityChanged || ['account','progress'].includes(state.view)) render({discardDetails:identityChanged}); else syncNav();
  }
}
let sessionStore;
try { sessionStore = window.sessionStorage; } catch (_) { sessionStore = null; }
const account = window.CerdasKuAccount.createClient({ progress, questionIds, storage, sessionStorage: sessionStore,
  config: window.CerdasKuSupabaseConfig, fetch: (...args) => window.fetch(...args), crypto: window.crypto,
  onChange: accountChanged });
accountView = account.view();
naraMemory = window.CerdasKuTutorMemory.create(storage);
naraMemory.setScope(accountView.userId);
if (accountView.signedIn) { state.progress = accountView.progress; state.storageAvailable = accountView.durable; }
let syncTimer;
function scheduleAccountSync() {
  if (!accountView.signedIn) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => account.sync(), 500);
}
function recordPracticeAttempt(id, correct) {
  if (!accountView.signedIn) return progress.recordAttempt(state.progress, id, correct, todayKey());
  const result = account.record(id, correct, todayKey());
  state.storageAvailable = result.saved;
  scheduleAccountSync();
  return result;
}
window.addEventListener('online', () => { if (accountView.signedIn) account.sync(); renderStatusOnly(); });
window.addEventListener('offline', renderStatusOnly);
function renderStatusOnly() {
  // Only the status span changes, so scroll position, focus and the extra text
  // or buttons that share the note stay untouched.
  for (const span of document.querySelectorAll('.storage-note')) span.textContent = storageMessage();
}
if (window.CerdasKuOffline) {
  window.CerdasKuOffline.start().then(result => { offlineCached = Boolean(result && result.saved); renderStatusOnly(); });
}
function todayKey() { return progress.dateKey(new Date()); }
function stats() { return progress.summary(state.progress, todayKey()); }
function queue() { return progress.reviewQueue(state.progress, questionIds, todayKey()); }
function saveProgress() {
  if (!accountView.signedIn) {
    guestProgress = state.progress;
    guestStorageAvailable = progress.save(storage, guestProgress);
    state.storageAvailable = guestStorageAvailable;
  }
  return state.storageAvailable;
}
let offlineCached = false;
function offlineMessage() {
  const api = window.CerdasKuOffline;
  return api ? api.offlineNotice(offlineCached) : '';
}
function storageMessage() {
  const offline = offlineMessage();
  if (offline) return offline;
  if (accountView.signedIn) return accountView.durable
    ? `Progres contoh tersimpan untuk akun ini; ${accountView.pending} perubahan menunggu sinkronisasi.`
    : 'Penyimpanan browser tidak tersedia; progres hanya di memori sampai tersinkron.';
  return state.storageAvailable
    ? 'Progres tamu tersimpan hanya di browser perangkat ini; bukan data Supabase.'
    : 'Penyimpanan browser tidak tersedia. Progres hanya bertahan selama halaman terbuka.';
}
function formatDate(key) {
  return progress.parseDate(key).toLocaleDateString('id-ID', {day:'numeric', month:'short', year:'numeric'});
}
// Strict CSP forbids both inline <style> and style attributes, so bar widths are
// expressed as a small set of quantised utility classes instead.
function fillClass(percent) {
  const step = Math.min(100, Math.max(0, Math.round((Number(percent) || 0) / 5) * 5));
  return `fill-${step}`;
}
function barClass(percent) {
  const step = Math.min(80, Math.max(0, Math.round((Number(percent) || 0) / 10) * 10));
  return `bar-${step}`;
}
function shortDay(key) {
  return progress.parseDate(key).toLocaleDateString('id-ID', {weekday:'short'}).replace('.', '');
}
function questionAccuracy(id) {
  const item = state.progress.questions[id];
  return item && item.attempts ? Math.round(item.correct / item.attempts * 100) : null;
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function toast(message){const el=document.getElementById('toast');el.textContent=message;el.classList.add('show');clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>el.classList.remove('show'),2400)}
function setView(name){
  if (!navItems.some(([id]) => id === name)) return;
  closeMobileMenu();
  if (state.view === 'tutor' && name !== 'tutor') window.CerdasKuTutorSpeech.stop();
  if ((state.reviewMode || state.reviewBankId) && !['practice','tricks','tutor'].includes(name)) {
    state.reviewBankId = null; state.reviewMode = false; state.selected = -1; state.checked = false;
  }
  if (['sma','ptn','osn','literacy'].includes(name) && state.view !== name) state.activeQuestion = null;
  if (name === 'practice') activatePracticeQuestion();
  state.view=name;render();document.getElementById('view').focus({preventScroll:true});window.scrollTo({top:0,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
}
function navIcon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
}
function syncNav() {
  document.querySelectorAll('#sideNav button').forEach(button => {
    const active = button.dataset.view === state.view;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  const labels = {home:'Beranda', practice:'Latihan singkat', sma:'Kelas X–XII', ptn:'PTN / SNBT', osn:'Olimpiade OSN', tricks:'Trik cepat', literacy:'Literasi', tutor:'AI Tutor', progress:'Progresku', account:'Akun & sinkronisasi'};
  const totals = stats();
  document.getElementById('crumbName').textContent = labels[state.view] || 'Beranda';
  document.getElementById('xpCount').textContent = totals.xp;
  document.getElementById('streakCount').textContent = totals.streak;
  document.getElementById('profileName').textContent = accountView.signedIn ? (accountView.email || 'Akun CerdasKu') : 'Pelajar CerdasKu';
  document.getElementById('profileStatus').textContent = accountView.signedIn ? 'Akun · progres contoh' : 'Mode tamu · perangkat ini';
  const primary = ['home','practice','sma','tutor'];
  const more = navItems.filter(([id]) => !primary.includes(id));
  const makeButton = ([id, icon, label], cls = '') => `<button type="button" data-view="${id}" class="${cls}" data-action="view" data-arg="${id}">${navIcon(icon)}<span>${label}</span></button>`;
  const menu = document.getElementById('mobileMenu');
  const mobileNav = document.getElementById('mobileNav');
  document.querySelector('.admin-nav-link').setAttribute('href', window.CerdasKuCatalogUI.studioHref());
  // Build once: account/sync updates may refresh navigation while the menu is
  // open, and replacing its DOM would close it and lose the user's focus.
  if (!mobileNav.firstElementChild) {
    menu.innerHTML = `<div class="mobile-menu-title">JELAJAHI CERDASKU</div>${more.map(item => makeButton(item, 'mobile-menu-item')).join('')}<a class="mobile-menu-item admin-mobile-link" href="${window.CerdasKuCatalogUI.studioHref()}">Studio admin <span aria-hidden="true">↗</span></a>`;
    mobileNav.innerHTML = primary.map(id => makeButton(navItems.find(item => item[0] === id))).join('') +
      `<button type="button" id="mobileMore" aria-expanded="false" aria-controls="mobileMenu" data-action="mobile-menu">${navIcon('menu')}<span>Lainnya</span></button>`;
  }
  document.querySelectorAll('#mobileNav [data-view], #mobileMenu [data-view]').forEach(button => {
    const active = button.dataset.view === state.view;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  document.getElementById('mobileMore').classList.toggle('active', more.some(([id]) => id === state.view));
}
function closeMobileMenu(restoreFocus = false) {
  const menu = document.getElementById('mobileMenu');
  const trigger = document.getElementById('mobileMore');
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  trigger?.setAttribute('aria-expanded', 'false');
  if (restoreFocus) trigger?.focus();
}
function toggleMobileMenu() {
  const menu = document.getElementById('mobileMenu');
  const trigger = document.getElementById('mobileMore');
  if (!menu.hidden) { closeMobileMenu(); return; }
  menu.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  menu.querySelector('button')?.focus();
}
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMobileMenu(true); });
document.addEventListener('click', event => {
  if (!event.target.closest('#mobileMenu, #mobileMore')) closeMobileMenu();
});
window.addEventListener('resize', () => { if (window.innerWidth > 800) closeMobileMenu(); });
function dismissGuide() {
  state.guideVisible = false;
  try { storage?.setItem(GUIDE_KEY, '1'); } catch (_) { /* remains dismissed for this page session */ }
  render();
  document.getElementById('guideToggle')?.focus({preventScroll:true});
  toast('Panduan bisa dibuka lagi melalui tombol Panduan.');
}
function showGuide() {
  state.guideVisible = true;
  setView('home');
  document.getElementById('welcomeGuide')?.scrollIntoView?.({block:'start', behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
}
function renderGuide() {
  if (!state.guideVisible) return '';
  return `<section class="welcome-guide" id="welcomeGuide" aria-labelledby="guideTitle">
    <div class="guide-heading"><div><span class="guide-kicker">MULAI DI SINI</span><h2 id="guideTitle">Tiga langkah kecil untuk mulai</h2><p>Tidak perlu akun untuk mencoba demo lokal ini.</p></div><button type="button" class="guide-close" data-action="dismiss-guide" aria-label="Tutup panduan">×</button></div>
    <ol class="guide-steps"><li><span>01</span><div><strong>Pilih jalur</strong><small>Jelajahi kelas, PTN/SNBT, atau OSN.</small></div></li><li><span>02</span><div><strong>Coba soal</strong><small>Jawab dulu, lalu periksa hasilnya.</small></div></li><li><span>03</span><div><strong>Pahami &amp; ulangi</strong><small>Bandingkan dua cara dan dengarkan penjelasannya.</small></div></li></ol>
    <div class="guide-actions"><button class="guide-action-primary" type="button" data-action="view" data-arg="sma">Pilih jalur belajar <span aria-hidden="true">→</span></button><button class="guide-action-secondary" type="button" data-action="dismiss-guide">Saya mengerti</button></div>
  </section>`;
}
function renderHome(){
  const totals = stats();
  const target = Math.min(totals.weekAttempts, 5);
  const targetPercent = target * 20;
  const due = queue().filter(item => item.due);
  const counts = collection => catalogQuestions.filter(question => question.collection === collection).length;
  const subjects = [
    {name:'Matematika', detail:'Aljabar & persamaan', symbol:'x²', cover:'math', index:0},
    {name:'Fisika', detail:'Gerak dan gaya', symbol:'↗', cover:'physics', index:1},
    {name:'Biologi', detail:'Genetika', symbol:'✿', cover:'biology', index:2},
    {name:'Literasi', detail:'Membaca kritis', symbol:'“”', cover:'literacy', index:3}
  ];
  return `<div class="page-head home-heading"><div><div class="eyebrow"><span class="eyebrow-dot"></span> RUANG BELAJAR CERDASKU</div><h1>Halo, siap belajar hari ini?</h1><p>Selangkah demi selangkah, temukan cara belajarmu.</p></div><span class="demo-badge">DEMO LOKAL</span></div>
  <section class="hero" aria-labelledby="heroTitle"><div class="hero-copy"><span class="hero-kicker"><span>✦</span> MISI BELAJAR</span><h2 id="heroTitle">Mulai dari satu soal,<br>tumbuh lebih jauh.</h2><p>Latihan, pahami asal triknya, dan rayakan setiap langkah kecilmu.</p><div class="hero-actions"><button class="btn-white" data-action="practice">Mulai latihan <span aria-hidden="true">→</span></button><button class="text-action" data-action="view" data-arg="sma">Jelajahi soal <span aria-hidden="true">↗</span></button></div></div><div class="hero-art" aria-hidden="true"></div></section>
  <div class="stats-row" aria-label="Ringkasan latihan"><div class="stat"><span class="stat-icon stat-sun">✦</span><div><b>${totals.xp}</b><small>XP terkumpul</small></div></div><div class="stat"><span class="stat-icon stat-violet">◷</span><div><b>${totals.streak}</b><small>Hari beruntun</small></div></div><div class="stat"><span class="stat-icon stat-mint">◎</span><div><b>${totals.accuracy === null ? '—' : totals.accuracy + '%'}</b><small>Akurasi latihan</small></div></div><div class="stat"><span class="stat-icon stat-coral">✓</span><div><b>${totals.attempts}</b><small>Jawaban dicoba</small></div></div></div>
  ${renderGuide()}
  <section class="path-section" aria-labelledby="pathTitle"><div class="section-head"><div><span class="section-kicker">PILIH LANGKAHMU</span><h2 id="pathTitle">Jelajahi jalur belajar</h2></div><span class="section-caption">Contoh soal lokal</span></div><div class="path-grid">
    <button class="path-card" data-action="view" data-arg="sma"><span class="path-icon path-school">${navIcon('books')}</span><span><strong>Kelas X–XII</strong><small>${counts('sma')} soal contoh</small></span><span class="path-arrow" aria-hidden="true">↗</span></button>
    <button class="path-card" data-action="view" data-arg="ptn"><span class="path-icon path-ptn">${navIcon('campus')}</span><span><strong>PTN &amp; SNBT</strong><small>${counts('ptn')} soal contoh</small></span><span class="path-arrow" aria-hidden="true">↗</span></button>
    <button class="path-card" data-action="view" data-arg="osn"><span class="path-icon path-osn">${navIcon('award')}</span><span><strong>Olimpiade OSN</strong><small>${counts('osn')} soal · ${window.CerdasKuExamBank.materials.filter(material => material.collection === 'osn').length} materi</small></span><span class="path-arrow" aria-hidden="true">↗</span></button>
  </div></section>
  <div class="home-grid"><section aria-labelledby="subjectsTitle"><div class="section-head"><div><span class="section-kicker">LATIHAN SINGKAT</span><h2 id="subjectsTitle">Lanjutkan belajar</h2></div><button data-action="view" data-arg="sma">Semua mapel <span aria-hidden="true">→</span></button></div><p class="section-description">Pilih soal contoh untuk mulai. Angka menunjukkan akurasi pada soal tersebut.</p><div class="subject-grid">${subjects.map(item => {
    const accuracy = questionAccuracy(questions[item.index].id);
    const label = accuracy === null ? 'Belum dicoba' : `${accuracy}% akurat`;
    return `<button class="soft-card subject" data-action="practice" data-arg="${item.index}"><span class="subject-cover cover-${item.cover}" aria-hidden="true"><span>${item.symbol}</span></span><span class="subject-body"><span class="subject-topic">SOAL CONTOH</span><strong>${item.name}</strong><small>${item.detail}</small><span class="subject-progress"><span class="mini-bar" aria-hidden="true"><i class="${fillClass(accuracy || 0)}"></i></span><b>${label}</b></span></span><span class="subject-arrow" aria-hidden="true">→</span></button>`;
  }).join('')}</div></section>
  <aside class="right-stack" aria-label="Ringkasan dan bantuan"><div class="section-head"><div><span class="section-kicker">SEDIKIT DEMI SEDIKIT</span><h2>Langkah minggu ini</h2></div></div><div class="soft-card goal-card"><div class="goal-top"><strong>Target 7 hari terakhir</strong><span>${target} / 5</span></div><p>Jawaban yang sudah dicoba</p><div class="goal-meter" role="progressbar" aria-label="Target tujuh hari terakhir" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${target}"><i class="${fillClass(targetPercent)}"></i></div><div class="goal-note"><span>Setiap usaha berarti</span><span>${targetPercent}%</span></div><button class="inline-link" data-action="view" data-arg="progress">Lihat progres <span aria-hidden="true">→</span></button></div>
  <div class="soft-card review-card"><div class="card-label">PENGULANGAN</div><h3>Waktunya mengulang</h3><p>${due.length ? `${due.length} soal siap diulang.` : 'Belum ada soal yang perlu diulang hari ini.'}</p>${due.length ? `<button class="btn-outline" data-action="review">Mulai pengulangan →</button>` : `<button class="inline-link" data-action="view" data-arg="progress">Lihat jadwal <span aria-hidden="true">→</span></button>`}</div>
  <button class="quick-card tutor-promo" data-action="view" data-arg="tutor"><img class="tutor-avatar" src="assets/nara-tutor.jpg" width="41" height="41" alt=""><span><small>TEMAN BELAJAR · DEMO</small><strong>Belajar bareng Nara</strong><span>Tanya tentang soal yang sedang kamu pelajari.</span></span><b aria-hidden="true">↗</b></button>
  <div class="soft-card streak-card"><div class="section-head flush"><h2>7 hari terakhir</h2><span class="streak-mark">✦</span></div><div class="streak-days">${totals.days.map(day=>`<div class="streak-day ${day.attempts ? 'done' : ''}" title="${formatDate(day.date)}: ${day.attempts} jawaban"><i>${day.attempts ? '✓' : '·'}</i>${shortDay(day.date)}</div>`).join('')}</div></div></aside></div><div class="demo-note">Prototype CerdasKu AI · <span class="storage-note">${storageMessage()}</span></div>`;
}
function reviewedCatalogQuestion() {
  return state.reviewBankId ? catalogQuestions.find(q => q.id === state.reviewBankId) : null;
}
function currentPracticeQuestion() {
  const q = reviewedCatalogQuestion();
  return q ? { ...q, question: q.prompt, answer: q.answer.charCodeAt(0) - 65 } : questions[state.index];
}
function activePracticeQuestion() {
  const bank = reviewedCatalogQuestion();
  if (bank) {
    const correctIndex = bank.answer.charCodeAt(0) - 65;
    return { id:bank.id, subject:bank.subject, topic:bank.topic, prompt:bank.prompt, general:bank.general,
      quick:bank.quick, quickCondition:bank.quickCondition, conditionSpeech:bank.conditionSpeech, comparison:bank.comparison, comparisonDepth:bank.comparisonDepth,
      answerText:`${bank.answer}. ${bank.options[correctIndex]}`, answerSpeech:bank.answerSpeech, origin:'practice' };
  }
  const q = questions[state.index];
  const conditions = {
    'math-quadratic':'Cara pasangan faktor ini berlaku untuk persamaan kuadrat berkoefisien utama 1 dan pasangan faktor yang sesuai.',
    'physics-fall':'Benda mulai dari diam, gravitasi dianggap konstan, dan hambatan udara diabaikan.',
    'biology-genetics':'Berlaku untuk persilangan Aa × Aa dengan dominansi penuh dan peluang gamet seimbang.',
    'literacy-evidence':'Hubungan dua variabel saja tidak membuktikan sebab-akibat; periksa desain dan faktor lain.',
  };
  const explanations = {
    'math-quadratic': {
      general: ['Faktorkan x² − 5x + 6 menjadi (x − 2)(x − 3) = 0.', 'Setiap faktor sama dengan nol; akar-akarnya 2 dan 3.'],
      how: 'Cara cepat mencari pasangan faktor yang diperlukan untuk faktorisasi di sisi umum.',
      why: 'Mengalikan (x − 2)(x − 3) menghasilkan x² − (2 + 3)x + 2 × 3; jumlah dan hasil kali pasangan menentukan koefisiennya.',
      links: [
        { general:[0], quick:[0], how:'Kembangkan faktor yang sama seperti pada cara umum.', why:'(x − 2)(x − 3) = x² − 3x − 2x + 6 = x² − (2 + 3)x + 2 × 3 = x² − 5x + 6.', speech:'Mulai dari faktor x dikurangi dua, dikali x dikurangi tiga. Kalikan setiap suku. Hasilnya x kuadrat dikurangi tiga x dikurangi dua x ditambah enam, atau x kuadrat dikurangi lima x ditambah enam. Angka lima berasal dari jumlah dua dan tiga, sedangkan enam berasal dari hasil kalinya.' },
        { general:[0], quick:[0], how:'Generalisasi pengembangan untuk ax² + bx + c dengan a ≠ 0 dan akar x₁, x₂.', why:'a(x − x₁)(x − x₂) = ax² − a(x₁ + x₂)x + ax₁x₂. Pencocokan koefisien memberi −a(x₁ + x₂) = b dan ax₁x₂ = c, jadi jumlah akar −b/a dan hasil kalinya c/a.', speech:'Untuk koefisien utama a tidak nol, bentuk faktor umumnya adalah a kali x dikurangi x satu, kali x dikurangi x dua. Jika dikembangkan, diperoleh a x kuadrat, dikurangi a kali jumlah kedua akar kali x, ditambah a kali hasil kali kedua akar. Samakan dengan a x kuadrat ditambah b x ditambah c. Karena a tidak nol, jumlah akar adalah negatif b dibagi a dan hasil kali akar adalah c dibagi a.' },
        { general:[1], quick:[0], how:'Gunakan jumlah dan hasil kali itu untuk memilih pasangan dan kembali ke faktor.', why:'Di soal ini a = 1, b = −5, c = 6, maka jumlah = 5 dan hasil kali = 6. Pasangan 2 dan 3 memenuhi keduanya; faktor bernilai nol memberi akar 2 dan 3.', speech:'Di soal ini a sama dengan satu, b negatif lima, dan c enam. Jadi jumlah akar lima dan hasil kali akar enam. Pasangan dua dan tiga memenuhi keduanya. Karena x dikurangi dua atau x dikurangi tiga sama dengan nol, akar-akarnya adalah dua dan tiga.' },
      ],
    },
    'physics-fall': {
      general: ['Dari keadaan diam gunakan h = ½gt².', '45 = 5t², sehingga t² = 9 dan waktu positif t = 3 s.'],
      how: 'Cara cepat langsung memakai bentuk t = √(2h/g) dari persamaan gerak di sisi umum.',
      why: 'Menyusun ulang h = ½gt² memberi t² = 2h/g; pilih akar positif karena yang dicari adalah waktu.',
    },
    'biology-genetics': {
      general: ['Masing-masing induk menghasilkan gamet A dan a dengan peluang yang sama.', 'Kotak Punnett memberi AA, Aa, Aa, aa: tiga fenotip dominan dan satu resesif.'],
      how: 'Cara cepat merangkum pencacahan empat kombinasi ke dalam kotak Punnett.',
      why: 'Dengan dominansi penuh, AA dan Aa berfenotip dominan, sedangkan aa resesif; peluang keempat kombinasi sama.',
    },
    'literacy-evidence': {
      general: ['Identifikasi klaim tentang hubungan tidur dan nilai serta bukti yang mendukungnya.', 'Periksa desain penelitian dan faktor lain sebelum menyimpulkan sebab-akibat.'],
      how: 'Cara cepat mengubah pemeriksaan umum menjadi daftar klaim, bukti, sumber, dan alternatif.',
      why: 'Hubungan dalam data dapat dipengaruhi faktor lain atau arah hubungan yang berbeda; korelasi saja tidak membuktikan penyebab.',
    },
  };
  const explanation = explanations[q.id];
  return { id:q.id, subject:q.subject, topic:q.topic, prompt:q.question, general:explanation.general,
    quick:[q.trick], quickCondition:conditions[q.id], answerText:q.options[q.answer],
    comparison:explanation.links || [{general:[0,1],quick:[0],how:explanation.how,why:explanation.why}],
    comparisonDepth:explanation.links ? 'detailed' : 'summary', origin:'practice' };
}
function activatePracticeQuestion() { state.activeQuestion = activePracticeQuestion(); }
function openPracticeTrick() { activatePracticeQuestion(); setView('tricks'); }
function openPracticeTutor() { activatePracticeQuestion(); setView('tutor'); }
function clearActiveQuestion() { state.activeQuestion = null; render(); }
function returnToActiveQuestion() {
  const origin = state.activeQuestion?.origin;
  setView(['practice','sma','ptn','osn','literacy'].includes(origin) ? origin : 'practice');
}
function startPractice(index = state.index, reviewMode = false) {
  if (!Number.isInteger(index) || index < 0 || index >= questions.length) return;
  state.index = index;
  state.reviewBankId = null;
  activatePracticeQuestion();
  state.selected = -1;
  state.checked = false;
  state.reviewMode = reviewMode;
  state.xpEarned = 0;
  state.reviewDate = null;
  setView('practice');
}
function openReviewItem(id) {
  const shortIndex = practiceIds.indexOf(id);
  if (shortIndex >= 0) { startPractice(shortIndex, true); return; }
  const bank = catalogQuestions.find(q => q.id === id);
  if (!bank) return;
  state.reviewBankId = bank.id;
  state.selected = -1;
  state.checked = false;
  state.reviewMode = true;
  state.xpEarned = 0;
  state.reviewDate = null;
  activatePracticeQuestion();
  setView('practice');
}
function startReview() {
  const due = queue().filter(item => item.due);
  if (!due.length) { toast('Belum ada soal yang perlu diulang hari ini.'); return; }
  openReviewItem(due[0].id);
}
function renderPractice() {
  const q = currentPracticeQuestion();
  const bank = reviewedCatalogQuestion();
  const remainingReviews = queue().filter(item => item.due).length;
  const feedback = state.selected === q.answer
    ? (state.xpEarned ? `Tepat sekali! Kamu dapat +${state.xpEarned} XP 🎉` : 'Tepat sekali! Jawaban benar pertama untuk soal ini sudah mendapat XP.')
    : 'Belum tepat — kita pahami bareng, ya.';
  return `<div class="page-head"><div><div class="eyebrow">BELAJAR DENGAN LATIHAN</div><h1>${state.reviewMode ? 'Ulangi latihan' : 'Latihan soal'}</h1><p>Coba dulu sendiri. Pembahasan akan muncul setelah kamu menjawab.</p></div></div>
  <div class="practice-bank-links"><span>Latihan lebih banyak:</span> <button class="btn-outline" data-action="view" data-arg="sma">Kelas X–XII</button> <button class="btn-outline" data-action="view" data-arg="ptn">PTN / SNBT</button> <button class="btn-outline" data-action="view" data-arg="osn">OSN</button> <button class="btn-outline" data-action="view" data-arg="literacy">Baca &amp; latihan</button></div>
  <div class="practice-layout"><section class="soft-card quiz-card"><div class="quiz-meta"><span class="tag">${esc(q.subject)} · ${state.reviewMode ? 'PENGULANGAN' : 'LATIHAN LOKAL'}</span><span class="timer">${bank ? 'Soal bank' : `${questions.length} soal contoh`}</span></div>
  ${bank ? `<div class="quiz-meta-line">BANK ${esc(bank.collection.toUpperCase())} &nbsp;·&nbsp; ${esc(q.topic)}</div><p class="bank-source">${esc(window.CerdasKuCatalogUI.sourceInfo(bank.source))}</p>` : `<div class="quiz-progress"><i class="${fillClass((state.index+1)/questions.length*100)}"></i></div><div class="quiz-meta-line">SOAL ${state.index+1} DARI ${questions.length} &nbsp;·&nbsp; ${esc(q.topic)}</div>`}
  <h2 class="question-text">${esc(q.question)}</h2><div>${q.options.map((option,i) => {
    let cls = 'option';
    if (state.selected === i) cls += ' selected';
    if (state.checked && i === q.answer) cls += ' correct';
    if (state.checked && state.selected === i && i !== q.answer) cls += ' wrong';
    return `<button class="${cls}" aria-pressed="${state.selected === i}" ${state.checked?'disabled':''} data-action="answer" data-arg="${i}"><span class="letter">${String.fromCharCode(65+i)}</span><span>${esc(option)}</span></button>`;
  }).join('')}</div>
  ${state.checked ? `<div class="explanation ${state.selected===q.answer?'good':'try'}" role="status"><strong>${feedback}</strong><b>🔁 Jadwal ulang:</b> ${formatDate(state.reviewDate)}</div>${window.CerdasKuComparison.render(activePracticeQuestion())}` : ''}
  <div class="quiz-actions"><button class="btn-outline" data-action="practice-trick">Lihat trik terkait</button>${state.checked ? `<button class="btn-primary" data-action="next-question">${state.reviewMode && !remainingReviews ? 'Selesai pengulangan' : 'Soal berikutnya →'}</button>` : `<button class="btn-primary" ${state.selected<0?'disabled':''} data-action="check-answer">Periksa jawaban</button>`}</div></section>
  <aside class="quiz-side"><div class="soft-card side-info"><h3>🧭 Progres sesi</h3><p>Satu jawaban jadi satu langkah lebih dekat ke paham. Kamu bisa mengulang sesuka hati.</p>${bank ? '<p>Ini soal bank yang waktunya diulang.</p>' : `<div class="mini-question-map">${questions.map((_,i)=>`<span class="${i===state.index?'current':''}">${i+1}</span>`).join('')}</div>`}</div>
  <div class="soft-card side-info tip"><h3>🌱 Ingat</h3><p>Jawaban salah bukan kegagalan—itu petunjuk topik mana yang perlu dilatih. Baca pembahasannya, lalu coba lagi.</p></div><div class="soft-card side-info"><h3>Butuh bantuan?</h3><p>Buka tutor dengan konteks soal ini.</p><button class="btn-outline spaced" data-action="practice-tutor">Tanya AI Tutor</button></div><div class="soft-card side-info"><h3>Latihan lebih banyak</h3><p>Jelajahi soal kelas X, XI, dan XII, atau menu PTN/SNBT dan OSN.</p><button class="btn-outline spaced" data-action="view" data-arg="sma">Buka bank kelas X–XII</button></div></aside></div>
  <div class="demo-note">Soal dan penilaian ini merupakan contoh lokal, bukan hasil AI langsung. <span class="storage-note">${storageMessage()}</span></div>`;
}
function selectAnswer(index) {
  if (state.checked || !Number.isInteger(index) || index < 0 || index >= currentPracticeQuestion().options.length) return;
  state.selected = index;
  render();
  document.querySelectorAll('.quiz-card .option')[index]?.focus({preventScroll:true});
}
function checkAnswer() {
  const q = currentPracticeQuestion();
  if (state.checked || state.selected < 0 || state.selected >= q.options.length) return;
  let result;
  try { result = recordPracticeAttempt(q.id, state.selected === q.answer); }
  catch (error) { toast(error.message); return; }
  state.progress = result.progress;
  state.xpEarned = result.xpEarned;
  state.reviewDate = result.nextReview;
  state.checked = true;
  if (state.reviewBankId) state.catalogAnswers[q.id] = { selected: state.selected, checked: true, xpEarned: result.xpEarned, reviewDate: result.nextReview };
  const saved = saveProgress();
  render();
  document.querySelector('.quiz-actions .btn-primary')?.focus({preventScroll:true});
  if (!saved) toast('Progres tidak dapat disimpan; latihan masih bisa dilanjutkan.');
}
function nextQuestion() {
  if (!state.checked) return;
  if (state.reviewMode) {
    const due = queue().filter(item => item.due);
    if (!due.length) {
      state.reviewMode = false;
      state.reviewBankId = null;
      state.selected = -1;
      state.checked = false;
      state.xpEarned = 0;
      state.reviewDate = null;
      setView('progress');
      toast('Pengulangan hari ini selesai. Kamu bisa beristirahat.');
      return;
    }
    openReviewItem(due[0].id);
    return;
  } else {
    state.index = (state.index + 1) % questions.length;
  }
  state.selected = -1;
  state.checked = false;
  state.xpEarned = 0;
  state.reviewDate = null;
  activatePracticeQuestion();
  render();
}
function renderTricks(){
  const q = state.activeQuestion;
  if (q) return `<div class="page-head"><div><div class="eyebrow">TRIK UNTUK SOAL AKTIF</div><h1>Trik cepat terkait</h1><p>Trik berikut berasal dari soal yang sedang kamu pelajari, bukan contoh dari topik lain.</p></div></div><section class="soft-card bank-card"><div class="bank-meta"><span class="tag">${esc(q.subject)}</span><span>${esc(q.topic)}</span></div><h3>${esc(q.prompt)}</h3><div class="bank-actions"><button class="btn-outline" data-action="return-question">Kembali ke soal</button> <button class="btn-outline" data-action="clear-question">Jelajahi trik umum</button></div>${window.CerdasKuComparison.render(q)}</section><div class="demo-note">Ini pembahasan lokal untuk soal yang ditampilkan. Periksa kondisi dan satuannya.</div>`;
  return `<div class="page-head"><div><div class="eyebrow">PINTAR STRATEGI, KUASAI KONSEP</div><h1>Trik cepat</h1><p>Bukan jalan pintas ajaib—tapi cara ringkas yang tetap masuk akal.</p></div><button class="btn-outline" data-action="focus-tricks">☷ Filter topik</button></div><div class="bank-notice"><strong>Belum ada soal aktif</strong><p>Contoh umum di bawah bukan jawaban untuk soal tertentu. Pilih soal dari latihan untuk melihat trik yang sesuai.</p><button class="btn-outline" data-action="view" data-arg="sma">Pilih soal latihan</button></div><div class="trick-grid"><div class="soft-card trick-main"><div><span class="tag">🔢 MATEMATIKA · ALJABAR</span><h2>Jumlah & hasil kali akar</h2><p>Gunakan hubungan koefisien untuk memeriksa akar tanpa mengembangkan langkah panjang. Cocok untuk persamaan kuadrat bentuk umum.</p><div class="trick-action-row"><button class="btn-primary" data-action="practice" data-arg="0">Coba soal serupa →</button><span class="trick-hint">Pembahasan memiliki TTS jika suara tersedia.</span></div></div><div class="formula-board"><div class="formula">x₁ + x₂ = −b/a<br>x₁ × x₂ = c/a<small>untuk ax² + bx + c = 0</small></div><div class="example">Contoh: x² − 5x + 6 → akar 2 dan 3</div></div></div><div class="soft-card trick-card"><div class="emoji">⚛️</div><h3>Gerak jatuh bebas</h3><p>Mulai dari benda diam: t = √(2h/g). Periksa satuan sebelum menghitung, dan jangan gunakan bila ada kecepatan awal.</p><button class="tiny-link" data-action="practice" data-arg="1">Latihan topik ini →</button></div><div class="soft-card trick-card"><div class="emoji">🧬</div><h3>Kotak Punnett 2 × 2</h3><p>Tulis gamet kedua induk di sisi tabel, lalu gabungkan alel. Pisahkan rasio genotipe dan fenotipe.</p><button class="tiny-link" data-action="practice" data-arg="2">Latihan topik ini →</button></div><div class="soft-card trick-card"><div class="emoji">📊</div><h3>Median data tunggal</h3><p>Urutkan data dulu. Banyak data ganjil: ambil yang di tengah. Genap: rata-ratakan dua data tengah.</p><button class="tiny-link" data-action="open-material" data-arg="bacaan-materi-mean-median">Lihat langkah →</button></div><div class="soft-card trick-card"><div class="emoji">🧠</div><h3>Literasi: klaim vs bukti</h3><p>Tandai klaim utama, cari bukti, lalu cek sumber. Korelasi tidak otomatis berarti sebab-akibat.</p><button class="tiny-link" data-action="view" data-arg="literacy">Baca ringkasan →</button></div></div><div class="demo-note">Setiap trik perlu disesuaikan dengan kondisi soal. Periksa asumsi dan satuan.</div>${renderTrickLibrary()}`}
function renderTrickLibrary() {
  const {collection, query} = state.trickFilters;
  const items = window.CerdasKuExamBank.materials.filter(item => (collection === 'all' || item.collection === collection)
    && (!query || [item.subject, item.title, item.summary, ...item.quick, item.quickCondition].join(' ').toLocaleLowerCase('id-ID').includes(query.toLocaleLowerCase('id-ID'))));
  const size = 8, pages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.max(1, Math.min(pages, state.trickFilters.page));
  const labels = {sma:'Kelas', ptn:'PTN / SNBT', osn:'OSN', literacy:'Baca'};
  return `<section id="trickLibrary" class="trick-library" aria-labelledby="trickLibraryTitle"><div class="section-head"><div><h2 id="trickLibraryTitle" tabindex="-1">Pustaka strategi &amp; trik</h2><p class="lesson-hint">Strategi tiap materi terhubung ke soal, dengan asumsi yang harus diperiksa. Pembahasan memiliki TTS jika suara tersedia.</p></div><span aria-live="polite">${items.length} strategi</span></div><form class="soft-card trick-filter"><label>Jalur<select aria-label="Jalur trik" data-trick-collection>${[['all','Semua jalur'],...Object.entries(labels)].map(([value,label])=>`<option value="${esc(value)}" ${collection===value?'selected':''}>${esc(label)}</option>`).join('')}</select></label><label>Topik<input name="query" maxlength="120" value="${esc(query)}" placeholder="Cari konsep atau strategi…"></label><button type="submit" class="btn-primary">Cari trik</button></form><div class="bank-list material-grid">${items.slice((page-1)*size,page*size).map(item=>`<article class="soft-card bank-card trick-library-card"><div class="bank-meta"><span class="tag">${esc(labels[item.collection])}</span><span>${esc(item.subject)}</span></div><h3>${esc(item.title)}</h3><p>${esc(item.quick.join(' '))}</p><p class="trick-limit"><strong>Batas:</strong> ${esc(item.quickCondition)}</p><small>Contoh ${item.source.review === 'verified' ? 'ditinjau' : 'draf · belum ditinjau guru'}</small><button class="btn-outline" data-action="open-material" data-arg="${esc(item.id)}">Buka materi &amp; latihan →</button></article>`).join('') || '<p class="bank-empty">Tidak ada strategi yang cocok. Coba kata lain.</p>'}</div>${pages>1?`<nav class="bank-pagination" aria-label="Halaman trik"><button class="btn-outline" data-action="trick-page" data-arg="${page-1}" ${page===1?'disabled':''}>← Sebelumnya</button><span>Halaman ${page} dari ${pages}</span><button class="btn-outline" data-action="trick-page" data-arg="${page+1}" ${page===pages?'disabled':''}>Berikutnya →</button></nav>`:''}</section>`;
}
function focusTrickLibrary() {
  document.getElementById('trickLibrary')?.scrollIntoView?.({block:'start'});
  document.getElementById('trickLibraryTitle')?.focus({preventScroll:true});
}
function setTrickQuery(query) { state.trickFilters.query = String(query).trim().slice(0,120); state.trickFilters.page = 1; render(); document.querySelector('.trick-filter input')?.focus({preventScroll:true}); }
function setTrickCollection(collection) { if (!['all','sma','ptn','osn','literacy'].includes(collection)) return; state.trickFilters.collection = collection; state.trickFilters.page = 1; render(); document.querySelector('.trick-filter select')?.focus({preventScroll:true}); }
function setTrickPage(page) { if (!Number.isInteger(page)) return; state.trickFilters.page = Math.max(1,page); render(); focusTrickLibrary(); }
function openLibraryMaterial(id) {
  const item = window.CerdasKuExamBank.materials.find(material => material.id === id);
  if (!item || !state.catalogFilters[item.collection]) return;
  // Clear unrelated filters so the return-to-list button always finds the card.
  Object.assign(state.catalogFilters[item.collection], {subject:'all',year:'all',status:'all',query:'',page:1,materialPage:1}, item.collection === 'sma' ? {grade:'all'} : {}, item.collection === 'ptn' ? {track:'all'} : {});
  const siblings = window.CerdasKuCatalogUI.filterMaterials(item.collection, state.catalogFilters[item.collection]);
  state.catalogFilters[item.collection].materialPage = Math.floor(siblings.findIndex(material => material.id === id) / window.CerdasKuCatalogUI.pageSize) + 1;
  state.catalogLessons[item.collection] = item.id; state.activeQuestion = null;
  setView(item.collection);
  document.getElementById('lessonHeading')?.focus({preventScroll:true});
}
function renderLiteracy() { return window.CerdasKuCatalogUI.render('literacy', state.catalogFilters.literacy, state.catalogAnswers, state.progress, state.catalogLessons.literacy); }
function renderTutor() {
  return window.CerdasKuTutorUI.render({ memory:naraMemory.view(), context:state.activeQuestion, signedIn:accountView.signedIn, aiEnabled:naraOnline,
    aiPending:naraPending, voices:window.CerdasKuTutorSpeech.voices(), speechSupported:window.CerdasKuTutorSpeech.supported(),
    due:queue().filter(item => item.due).length });
}
function suggestAsk(text) {
  const input = document.getElementById('chatInput');
  if (!input || input.disabled) return;
  input.value = text;
  document.getElementById('chatForm').requestSubmit();
}
function naraRefresh() {
  if (state.view === 'tutor') {
    render();
    const box = document.getElementById('chatMessages');
    if (box) box.scrollTop = box.scrollHeight;
  }
}
function naraCancelRequest() {
  naraEpoch += 1;
  naraAbort?.abort(); naraAbort = null; naraPending = false;
}
function naraSwitchScope(userId) {
  naraCancelRequest(); naraOnline = false;
  window.CerdasKuTutorSpeech.stop();
  if (naraMemory) naraMemory.setScope(userId);
}
function naraAnswer(text, source = 'lokal', metadata = {}) {
  const focused = document.activeElement;
  const returnFocus = state.view === 'tutor' && (focused === document.body || focused?.closest?.('#chatForm, .chat-suggestions'));
  naraMemory.append('ai', text, source, metadata);
  naraRefresh();
  if (returnFocus) document.getElementById('chatInput')?.focus({preventScroll:true});
  if (state.view === 'tutor' && !document.hidden && naraMemory.view().voiceEnabled) {
    window.CerdasKuComparison.stopAll();
    window.CerdasKuTutorSpeech.speak(text, naraMemory.view().voiceId);
  }
}
async function sendTutorMessage(text) {
  const value = String(text).trim().slice(0, 2000);
  if (!value || naraPending) return;
  const previous = naraMemory.view().messages.slice(-8)
    .map(item => ({ role:item.role === 'ai' ? 'assistant' : 'user', content:item.text.slice(0, 1200) }));
  naraMemory.append('user', value);
  if (!naraOnline) { naraAnswer(tutorReply(value)); return; }
  const epoch = naraEpoch, controller = new AbortController();
  naraAbort = controller; naraPending = true; naraRefresh();
  const selected = state.activeQuestion;
  const totals = stats();
  const body = {
    question:value, history:previous, preference:naraMemory.view().preference,
    active_question:selected ? { subject:String(selected.subject).slice(0,80), topic:String(selected.topic).slice(0,120),
      prompt:String(selected.prompt).slice(0,1500), general:(selected.general || []).slice(0,8).map(step => String(step).slice(0,500)),
      quick:(selected.quick || []).slice(0,8).map(step => String(step).slice(0,500)), condition:String(selected.quickCondition || '').slice(0,500) } : null,
    practice:{ attempts:Math.min(totals.attempts,100000), correct:Math.min(totals.correct,100000) },
  };
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const token = await Promise.race([account.tutorToken(), new Promise((_, reject) =>
      controller.signal.addEventListener('abort', () => reject(new Error('cancelled')), { once:true }))]);
    // An account change while refreshing a token must not send the old context.
    if (epoch !== naraEpoch || controller.signal.aborted) return;
    const response = await fetch('/api/tutor', { method:'POST', redirect:'error', credentials:'omit', cache:'no-store', headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`},
      body:JSON.stringify(body), signal:controller.signal });
    if (!response.ok) throw new Error('service unavailable');
    const result = await response.json();
    if (epoch !== naraEpoch) return;
    if (typeof result.answer !== 'string' || !result.answer.trim()) throw new Error('invalid response');
    naraPending = false; naraAbort = null;
    if (result.model_used === true) naraAnswer(result.answer.slice(0, 2000), 'ai', result);
    else naraAnswer('AI generatif belum tersedia; aku memakai respons lokal.\n\n' + tutorReply(value));
  } catch (_) {
    if (epoch !== naraEpoch) return;
    naraPending = false; naraAbort = null;
    naraAnswer('AI daring belum tersedia. Aku kembali ke respons lokal; coba lagi setelah backend dan model dikonfigurasi.\n\n' + tutorReply(value));
  } finally { clearTimeout(timeout); }
}
function resetChat() {
  if (!window.confirm('Mulai obrolan baru? Pesan sebelumnya di browser akan dihapus, tetapi pilihan belajarmu tetap ada.')) return;
  naraCancelRequest(); window.CerdasKuTutorSpeech.stop(); state.activeQuestion = null;
  const result = naraMemory.newChat(); naraRefresh();
  if (!result.durable) toast('Obrolan dibersihkan di tab ini, tetapi penyimpanan lama tidak dapat diperbarui.');
}
function refreshTutorVoices() {
  if (state.view !== 'tutor') return;
  const select = document.getElementById('naraVoice'), preview = document.getElementById('naraVoicePreview');
  if (!select) return;
  const voices = window.CerdasKuTutorSpeech.voices(), selected = naraMemory.view().voiceId;
  select.replaceChildren(new Option('Otomatis (utamakan perangkat)', ''));
  if (selected && !voices.some(voice => voice.id === selected)) select.add(new Option('Suara pilihan tidak tersedia', selected));
  for (const voice of voices) select.add(new Option(`${voice.name} · ${voice.lang}${voice.local ? ' · perangkat' : ''}`, voice.id));
  select.value = selected;
  select.disabled = !voices.length; if (preview) preview.disabled = !voices.length;
  const message = !window.CerdasKuTutorSpeech.supported() ? 'Browser belum mendukung suara; teks tetap tersedia.'
    : !voices.length ? 'Belum ada suara Indonesia. Aktifkan atau pasang suara di perangkat.'
      : selected && !voices.some(voice => voice.id === selected) ? 'Suara yang dipilih tidak lagi tersedia. Pilih suara lain atau otomatis.'
        : naraMemory.view().voiceEnabled ? 'Aktif: Nara akan membacakan jawaban baru.' : 'Nonaktif: teks tetap dapat dibaca.';
  window.CerdasKuTutorSpeech.status(message);
}

function tutorReply(text) {
  const normalized = text.toLocaleLowerCase('id-ID').replace(/trick/g, 'trik').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  // Only an unqualified request for the selected exercise may use its stored solution.
  // A free-form problem might be different, even when it mentions the same subject.
  const contextRequest = /^(?:(?:saya|ingin|mau|tolong|mohon|minta|tampilkan|tunjukkan|kasih|ada|berikan|beri|apa|bagaimana|bisa) )*(?:(?:jawaban |cara |penyelesaian )?trik (?:jawab(?:an)? |penyelesaian )?cepat|cara cepat|trik)(?: (?:dong|ini|soal ini|untuk soal ini|dari soal ini|soal tersebut|untuk soal tersebut))*$/.test(normalized);
  const explainContext = /^(?:(?:tolong|mohon|bisa) )?jelaskan (?:langkah )?soal (?:ini|tersebut)$/.test(normalized);
  if (contextRequest || explainContext) {
    const q = state.activeQuestion;
    if (!q) return 'Belum ada soal aktif. Buka latihan, pilih soal, lalu gunakan tombol Tanya AI Tutor agar aku dapat membahas soal itu.';
    const style = naraMemory.view().preference;
    const steps = q.general.map((step, index) => `${index + 1}. ${step}`).join('\n');
    const quick = `Trik cepat: ${q.quick.join(' ')}${q.quickCondition ? `\nBatas berlaku: ${q.quickCondition}` : ''}`;
    const header = `Untuk soal ${q.subject} · ${q.topic}:\n${q.prompt}\n\n`;
    if (contextRequest) {
      const framing = style === 'latihan' ? 'Coba ingat pendekatanmu dulu, lalu periksa:\n' : style === 'bertahap' ? `${steps}\n\n` : style === 'analogi' ? 'Anggap langkah umum sebagai peta dan trik sebagai jalan pintasnya.\n' : '';
      return header + framing + quick + '\n\nApa alasan langkah ini berlaku?';
    }
    if (style === 'latihan') return header + `Sebelum melihat seluruh jawaban, apa langkah awalmu? Petunjuk: ${q.general[0]}\nLalu bandingkan dengan langkah visual pada halaman Trik.`;
    if (style === 'analogi') return header + `Bayangkan langkah-langkah ini seperti peta menuju jawaban:\n${steps}\n\nBandingkan dengan jalur singkat pada halaman Trik. Apa hubungan keduanya?`;
    if (style === 'bertahap') return header + `${steps}\n\nCoba jelaskan kembali satu langkah dengan bahasamu sendiri.`;
    return header + `${steps}\n\n${quick}\n\nLangkah mana yang ingin kamu periksa lagi?`;
  }
  if (normalized === 'jelaskan persamaan kuadrat dengan sederhana') return 'Contoh konsep, bukan jawaban soal aktif: x² − 5x + 6 = 0 dapat difaktorkan menjadi (x − 2)(x − 3) = 0. Akarnya 2 dan 3.';
  if (normalized === 'buatkan rencana belajar 10 menit') return 'Coba sesi 10 menit: (1) pilih satu topik, (2) jawab 3 soal tanpa melihat kunci, (3) baca pembahasan soal yang salah, (4) catat satu hal untuk diulang besok.';
  if (normalized === 'bantu aku melihat progres latihanku') {
    const total = stats(), due = queue().filter(item => item.due).length;
    return total.attempts ? `Di perangkat ini tercatat ${total.correct} jawaban benar dari ${total.attempts} percobaan dan ${due} soal siap ditinjau ulang. Angka ini bukan diagnosis atau ukuran penguasaan. Pilih satu soal yang menantang, coba ingat idenya, lalu periksa pembahasannya.`
      : 'Belum ada percobaan yang tercatat pada profil ini. Pilih satu soal untuk memulai, lalu lihat kembali pembahasannya.';
  }
  if (normalized === 'bantu aku memeriksa klaim dan bukti') return 'Tuliskan klaim atau bacaan yang ingin diperiksa. Mulailah dengan memisahkan klaim, bukti, sumber, dan kemungkinan penjelasan lain. Mode lokal belum dapat melakukan riset internet atau memverifikasi klaim bebas.';
  if (normalized === 'ajak aku mengingat tanpa melihat jawaban') return state.activeQuestion
    ? `Tanpa melihat pembahasan, apa ide awal yang akan kamu pakai untuk soal ${state.activeQuestion.topic}? Jelaskan dengan kata-katamu sendiri, lalu bandingkan dengan langkah visualnya.`
    : 'Pilih satu topik atau soal, tutup pembahasan, lalu coba jelaskan ide utamanya dengan kata-katamu sendiri. Setelah itu buka pembahasan untuk memeriksa.';
  if (window.CerdasKuTutorMemory.detectPreference(text)) {
    const names = { campuran:'campuran', bertahap:'langkah kecil', analogi:'analogi dan visual', latihan:'latihan mengingat' };
    const picked = naraMemory.view().personalization ? names[naraMemory.view().preference] : 'pilihan yang kamu atur';
    return `Aku mendengar permintaanmu. Cara saat ini: ${picked}. Pilih soal yang ingin dibahas, lalu kita coba langkah atau pertanyaan kecil bersama. Kamu bisa mengganti pilihan itu kapan saja.`;
  }
  return 'Mode demo lokal belum dapat menyelesaikan soal bebas atau memastikan maksud pertanyaan. Untuk trik soal yang sedang dibuka, gunakan tombol Trik cepat dong; jika soalnya berbeda, pilih soal itu terlebih dahulu. Periksa jawaban dengan guru.';
}
function renderProgress() {
  const totals = stats();
  const scheduled = queue();
  const due = scheduled.filter(item => item.due);
  const maxDay = Math.max(1, ...totals.days.map(day => day.attempts));
  const tracks = [
    {id:'practice', label:'Latihan singkat', items:questions},
    {id:'sma', label:'Kelas X–XII', items:catalogQuestions.filter(q => q.collection === 'sma')},
    {id:'ptn', label:'PTN / SNBT', items:catalogQuestions.filter(q => q.collection === 'ptn')},
    {id:'osn', label:'Olimpiade OSN', items:catalogQuestions.filter(q => q.collection === 'osn')},
  ];
  return `<div class="page-head"><div><div class="eyebrow">SETIAP USAHA ADA ARTINYA</div><h1>Progres belajarmu</h1><p>Lihat usahamu dan pilih langkah berikutnya.</p></div>${accountView.signedIn ? '' : `<button class="btn-outline" data-action="reset-progress">Hapus progres tamu</button>`}</div>
  <div class="progress-scope"><div><b>${accountView.signedIn ? 'Progres akun' : 'Progres tamu'}</b><span>${accountView.signedIn ? esc(accountView.status) : 'Tersimpan di browser ini; akun bersifat opsional.'}</span></div><button class="btn-outline" data-action="view" data-arg="account">${accountView.signedIn ? 'Kelola sinkronisasi' : 'Kenali akun'}</button></div>
  <div class="progress-top"><div class="soft-card progress-card"><span class="label">XP terkumpul</span><b>✦ ${totals.xp}</b><small>10 XP untuk jawaban benar pertama per soal</small></div><div class="soft-card progress-card"><span class="label">Hari aktif beruntun</span><b>🔥 ${totals.streak} hari</b><small>Istirahat juga bagian dari belajar</small></div><div class="soft-card progress-card"><span class="label">${accountView.signedIn ? 'Akurasi latihan akun' : 'Akurasi latihan lokal'}</span><b>${totals.accuracy === null ? '—' : totals.accuracy + '%'}</b><small>${totals.correct} benar dari ${totals.attempts} jawaban</small></div></div>
  <div class="progress-columns"><div class="soft-card chart-card"><h3>Aktivitas latihan</h3><p>Jumlah jawaban dalam 7 hari terakhir</p><div class="bars">${totals.days.map(day => `<div class="bar-wrap" title="${formatDate(day.date)}: ${day.attempts} jawaban" aria-label="${formatDate(day.date)}: ${day.attempts} jawaban"><span class="bar-count">${day.attempts}</span><div class="bar ${barClass(day.attempts ? Math.max(5, Math.round(day.attempts/maxDay*80)) : 0)} ${day.date===todayKey()?'active':''}"></div><span class="bar-day">${shortDay(day.date)}</span></div>`).join('')}</div></div>
  <div class="soft-card chart-card"><h3>Akurasi per soal latihan singkat</h3><p>${accountView.signedIn ? 'Berdasarkan latihan contoh pada akun ini' : 'Berdasarkan jawaban di browser ini'}, bukan pengukuran penguasaan.</p>${questions.map((q,i) => {
    const accuracy = questionAccuracy(q.id);
    return `<div class="mastery-row"><div class="mastery-head"><b>${q.subject}</b><span>${accuracy === null ? 'Belum dicoba' : accuracy+'%'}</span></div><div class="mastery-progress"><i class="${fillClass(accuracy || 0)}" data-tone="${i}"></i></div></div>`;
  }).join('')}</div></div>
  <section class="progress-tracks" aria-labelledby="trackHeading"><div class="section-head"><div><span class="section-kicker">LANGKAH SELANJUTNYA</span><h2 id="trackHeading">Jelajahi progres per jalur</h2></div></div><p>Jumlah soal unik yang pernah dicoba, bukan ukuran penguasaan.</p><div class="progress-track-grid">${tracks.map(track => {
    const count = track.items.filter(q => state.progress.questions[q.id]?.attempts > 0).length;
    const percent = track.items.length ? Math.round(count / track.items.length * 100) : 0;
    return `<button class="soft-card progress-track" data-action="view" data-arg="${track.id}"><span>${esc(track.label)}</span><b>${count} <small>/ ${track.items.length} soal</small></b><div class="progress-track-meter" role="progressbar" aria-label="${esc(track.label)}: ${count} dari ${track.items.length} soal dicoba" aria-valuemin="0" aria-valuemax="${track.items.length}" aria-valuenow="${count}"><i class="${fillClass(percent)}"></i></div><small>Buka jalur <span aria-hidden="true">→</span></small></button>`;
  }).join('')}</div></section>
  <section class="soft-card review-card review-section"><h3>🔁 Jadwal pengulangan</h3><p>Jawaban yang belum tepat diulang mulai besok; jawaban benar dijadwalkan 3 hari kemudian. Jadwal fleksibel dan tidak menghukum jika terlewat.</p>
  ${scheduled.length ? `<div class="review-list">${scheduled.map(item => {
    const q = questions.find(row => row.id === item.id) || catalogQuestions.find(row => row.id === item.id);
    const label = q?.collection ? ` · Bank ${q.collection.toUpperCase()}` : '';
    return `<div class="review-row"><div><b>${esc(q?.subject || 'Soal')}</b><small>${esc((q?.topic || '') + label)}</small></div><span>${item.due ? 'Siap sejak' : 'Terjadwal'} ${formatDate(item.date)}</span></div>`;
  }).join('')}</div>` : '<p class="review-empty">Jawab soal pertama untuk membuat jadwal pengulangan.</p>'}
  ${due.length ? `<button class="btn-primary" data-action="review">Ulangi ${due.length} soal →</button>` : ''}</section>
  ${state.progress.importedLegacy ? '<div class="demo-note">Progres lama diimpor: XP dari soal yang benar dipertahankan, tetapi tanggal dan riwayat yang dulu tidak tercatat tidak dapat dipulihkan. Angka contoh awal tidak dihitung.</div>' : ''}
  <div class="demo-note"><span class="storage-note">${storageMessage()}</span> Ini latihan contoh, bukan nilai resmi. <button class="tiny-link" data-action="view" data-arg="account">Akun &amp; sinkronisasi →</button></div>`;
}
function resetProgress() {
  if (accountView.signedIn) { toast('Keluar dulu untuk menghapus progres tamu. Progres akun tidak dihapus.'); return; }
  if (!window.confirm('Hapus progres latihan lokal di browser ini? Tindakan ini tidak bisa dibatalkan.')) return;
  const result = progress.reset(storage);
  state.progress = guestProgress = result.progress;
  state.storageAvailable = guestStorageAvailable = result.saved;
  state.index = 0;
  state.selected = -1;
  state.checked = false;
  state.reviewMode = false;
  state.reviewBankId = null;
  state.catalogAnswers = Object.create(null);
  state.activeQuestion = null;
  state.xpEarned = 0;
  state.reviewDate = null;
  render();
  toast(result.saved ? 'Progres demo dihapus.' : 'Progres sesi dihapus, tetapi penyimpanan browser tidak tersedia.');
}
function setCatalogFilter(collection, key, value) {
  const filters = state.catalogFilters[collection];
  if (!filters || !['subject','year','grade','status','track'].includes(key)) return;
  if (key === 'status' && !['all','new','tried','due'].includes(value)) return;
  if (key === 'grade' && (collection !== 'sma' || !['all','X','XI','XII'].includes(value))) return;
  if (key === 'track' && (collection !== 'ptn' || !['all','snbt','mapel'].includes(value))) return;
  filters[key] = String(value);
  if (key === 'grade' || key === 'track') filters.subject = 'all';
  state.activeQuestion = null;
  filters.page = 1; filters.materialPage = 1;
  render();
  document.querySelector(`[data-bank-filter="${key}"]`)?.focus({preventScroll:true});
}
function clearCatalogFilters(collection) {
  const filters = state.catalogFilters[collection];
  if (!filters) return;
  Object.assign(filters, {subject:'all', year:'all', status:'all', query:'', page:1, materialPage:1}, collection === 'sma' ? {grade:'all'} : {}, collection === 'ptn' ? {track:'all'} : {});
  state.activeQuestion = null; render();
  document.querySelector('.bank-search input')?.focus({preventScroll:true});
}
function setCatalogQuery(collection, value) {
  if (!state.catalogFilters[collection]) return;
  state.catalogFilters[collection].query = String(value).trim().slice(0, 120);
  state.activeQuestion = null;
  state.catalogFilters[collection].page = 1; state.catalogFilters[collection].materialPage = 1;
  render();
  document.querySelector('.bank-search input')?.focus({preventScroll:true});
}
function setCatalogPage(collection, page) {
  const filters = state.catalogFilters[collection];
  if (!filters || !Number.isInteger(page)) return;
  const count = window.CerdasKuCatalogUI.filterQuestions(collection, filters, state.progress).length;
  filters.page = Math.max(1, Math.min(Math.max(1, Math.ceil(count / window.CerdasKuCatalogUI.pageSize)), page));
  state.activeQuestion = null;
  render();
  document.getElementById('bankQuestions')?.scrollIntoView?.({block:'start'});
}
function setCatalogMaterialPage(collection, page) {
  const filters = state.catalogFilters[collection];
  if (!filters || !Number.isInteger(page)) return;
  const count = window.CerdasKuCatalogUI.filterMaterials(collection, filters).length;
  filters.materialPage = Math.max(1, Math.min(Math.max(1, Math.ceil(count / window.CerdasKuCatalogUI.pageSize)), page));
  state.activeQuestion = null;
  render();
  const heading = document.getElementById('bankMaterials');
  heading?.scrollIntoView?.({block:'start'}); heading?.focus({preventScroll:true});
}
function setActiveCatalogQuestion(q) {
  const correctIndex = q.answer.charCodeAt(0) - 65;
  state.activeQuestion = { id:q.id, subject:q.subject, topic:q.topic, prompt:q.prompt, general:q.general, quick:q.quick,
    quickCondition:q.quickCondition, conditionSpeech:q.conditionSpeech, answerSpeech:q.answerSpeech, comparison:q.comparison, comparisonDepth:q.comparisonDepth, answerText:`${q.answer}. ${q.options[correctIndex]}`, origin:q.collection };
}
function focusCatalogButton(id, action, option) {
  const button = [...document.querySelectorAll('button[data-bank-action]')].find(item =>
    item.dataset.questionId === id && item.dataset.bankAction === action && (option === undefined || Number(item.dataset.option) === option));
  button?.focus({preventScroll:true});
}
function handleCatalogAction(event) {
  const button = event.target.closest('button[data-bank-action]');
  if (!button || button.disabled) return;
  if (button.dataset.bankAction === 'material') {
    const material = window.CerdasKuExamBank.materials.find(item => item.id === button.dataset.materialId && item.collection === state.view);
    if (!material) return;
    state.catalogLessons[state.view] = material.id;
    state.activeQuestion = null;
    render();
    // Keep the return control visible below the sticky header, but announce the lesson heading.
    document.querySelector('.lesson-back')?.scrollIntoView?.({block:'start'});
    document.getElementById('lessonHeading')?.focus({preventScroll:true});
    return;
  }
  if (button.dataset.bankAction === 'materials' && state.catalogLessons[state.view]) {
    const materialId = state.catalogLessons[state.view];
    state.catalogLessons[state.view] = null;
    state.activeQuestion = null;
    render();
    const opener = [...document.querySelectorAll('[data-bank-action="material"]')].find(item => item.dataset.materialId === materialId);
    (opener || document.getElementById('bankMaterials'))?.focus({preventScroll:true});
    opener?.scrollIntoView?.({block:'nearest'});
    return;
  }
  const q = window.CerdasKuExamBank.questions.find(item => item.id === button.dataset.questionId && item.collection === state.view);
  if (!q) return;
  const current = state.catalogAnswers[q.id] || {selected:-1,checked:false};
  switch (button.dataset.bankAction) {
    case 'select': {
      const option = Number(button.dataset.option);
      if (current.checked || !Number.isInteger(option) || option < 0 || option >= q.options.length) return;
      state.catalogAnswers[q.id] = {selected:option,checked:false};
      setActiveCatalogQuestion(q);
      render();
      focusCatalogButton(q.id, 'select', option);
      break;
    }
    case 'check': {
      if (current.checked || current.selected < 0 || current.selected >= q.options.length) return;
      let result;
      try { result = recordPracticeAttempt(q.id, current.selected === q.answer.charCodeAt(0) - 65); }
      catch (error) { toast(error.message); return; }
      state.progress = result.progress;
      state.catalogAnswers[q.id] = {selected:current.selected,checked:true,xpEarned:result.xpEarned,reviewDate:result.nextReview};
      const saved = saveProgress();
      setActiveCatalogQuestion(q);
      render();
      focusCatalogButton(q.id, 'retry');
      if (!saved) toast('Progres tidak dapat disimpan; latihan masih bisa dilanjutkan.');
      break;
    }
    case 'retry':
      state.catalogAnswers[q.id] = {selected:-1,checked:false};
      setActiveCatalogQuestion(q);
      render({closeDetails:`question-${q.id}`});
      focusCatalogButton(q.id, 'select', 0);
      break;
    case 'trick': setActiveCatalogQuestion(q); setView('tricks'); break;
    case 'tutor': setActiveCatalogQuestion(q); setView('tutor'); break;
  }
}
function renderAccount() {
  const info = accountView;
  const guestTotals = progress.summary(guestProgress, todayKey());
  const status = `<p class="account-status" id="accountStatus" role="status">${esc(info.status)}</p>`;
  const intro = `<div class="page-head"><div><div class="eyebrow">AKUN OPSIONAL</div><h1>Akun &amp; sinkronisasi</h1><p>Belajar sebagai tamu tetap bisa. Akun menyelaraskan progres contoh, bukan nilai resmi.</p><p>Pengujian internal saja: gunakan akun uji tim, bukan akun atau data siswa sungguhan.</p></div></div>`;
  if (!info.signedIn) {
    const mode = state.accountMode, signup = mode === 'signup', emailOnly = mode === 'recover' || mode === 'resend';
    const heading = {signin:'Selamat datang kembali', signup:'Buat akun belajar', recover:'Lupa kata sandi?', resend:'Kirim ulang verifikasi'}[mode];
    const description = {signin:'Masuk dengan email dan kata sandi akun belajar.', signup:'Daftar dengan email; buka tautan verifikasi sebelum masuk.', recover:'Masukkan email akun. Jika terdaftar, tautan untuk membuat kata sandi baru akan dikirim.', resend:'Masukkan email yang dipakai saat mendaftar. Jika masih perlu verifikasi, kami akan mencoba mengirim tautan lagi.'}[mode];
    const submitLabel = {signin:'Masuk', signup:'Daftar dengan email', recover:'Kirim tautan pemulihan', resend:'Kirim ulang verifikasi'}[mode];
    const password = emailOnly ? '' : `<label for="accountPassword">Kata sandi</label><div class="password-field"><input id="accountPassword" name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" required minlength="${signup ? 8 : 1}" maxlength="128"><button type="button" class="password-toggle" aria-label="Tampilkan kata sandi" aria-pressed="false" data-action="toggle-password">Tampilkan</button></div>`;
    return `${intro}<div class="account-layout"><section class="soft-card account-card"><span class="account-icon" aria-hidden="true">✦</span><h2>${heading}</h2><p>${description}</p>
      <form id="accountForm"><label for="accountEmail">Email</label><input id="accountEmail" name="email" type="email" autocomplete="email" value="${esc(state.accountEmail)}" required maxlength="254">${password}<button type="submit" class="btn-primary">${submitLabel}</button></form>${status}
      <div class="account-links">${emailOnly ? `<button class="inline-link account-switch" type="button" data-action="account-mode" data-arg="signin">← Kembali ke masuk</button>` : `<button class="inline-link account-switch" type="button" data-action="switch-account-mode">${signup ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar'}</button><button class="inline-link account-switch" type="button" data-action="account-mode" data-arg="recover">Lupa kata sandi?</button><button class="inline-link account-switch" type="button" data-action="account-mode" data-arg="resend">Kirim ulang email verifikasi</button>`}</div>
      <p class="account-small">Periksa kotak masuk dan spam. Jika email tidak datang atau tautan menuju localhost, pengelola perlu menyiapkan alamat pemulihan dan layanan email. Tautan pemulihan dibuka di browser, lalu kembali ke aplikasi untuk masuk.</p></section>
      <aside class="soft-card account-benefits"><span class="eyebrow">KENDALI DI TANGANMU</span><h2>Belajar sesuai kebutuhan</h2><ul><li><b>Mode tamu tetap ada</b><span>${guestTotals.attempts} jawaban di perangkat ini, tidak otomatis dikirim ke akun.</span></li><li><b>Impor atas pilihanmu</b><span>Setelah masuk dan sinkronisasi awal, kamu dapat mengimpor progres tamu satu kali.</span></li><li><b>Privasi progres</b><span>Hanya ID soal, hasil benar/salah, tanggal dan ringkasan impor yang diselaraskan; bukan pilihan jawaban atau percakapan tutor.</span></li></ul><p class="account-small">Sesi login disimpan sampai tab ditutup. Jangan gunakan perangkat bersama tanpa keluar dari akun.</p></aside></div>`;
  }
  const guestInfo = guestTotals.attempts || guestTotals.xp
    ? `${guestTotals.attempts} jawaban · ${guestTotals.xp} XP tamu tersedia di browser ini.` : 'Belum ada progres tamu di browser ini.';
  return `${intro}<div class="account-layout"><section class="soft-card account-card"><span class="account-icon" aria-hidden="true">✓</span><h2>Akun terhubung</h2><p class="account-email">${esc(info.email || 'Akun CerdasKu')}</p>${status}<div class="sync-metrics"><div><b>${stats().attempts}</b><span>jawaban akun</span></div><div><b>${info.pending}</b><span>menunggu sinkron</span></div></div><div class="account-actions"><button type="button" class="btn-primary" data-action="sync-account" ${info.syncing ? 'disabled' : ''}>${info.syncing ? 'Menyelaraskan…' : 'Sinkronkan sekarang'}</button><button type="button" class="btn-outline" data-action="sign-out">Keluar akun</button><button type="button" class="btn-outline" data-action="sign-out-clear">Keluar &amp; hapus data lokal</button></div><p class="account-small">Keluar biasa menyimpan cache di browser untuk percobaan ulang. Pilihan hapus lokal juga menghapus percakapan Nara akun ini, bukan akun atau data cloud. Tab lain dapat menyimpan ulang datanya.</p></section>
  <aside class="soft-card account-benefits"><span class="eyebrow">PROGRES TAMU</span><h2>Gabungkan jika kamu mau</h2><p>${esc(guestInfo)}</p><p>Impor hanya sekali per akun. Data tamu tetap ada di browser; impor tidak menghapusnya. Sinkronisasi awal harus selesai sebelum impor.</p><button type="button" class="btn-outline" data-action="import-guest" ${!info.canImport || (!guestTotals.attempts && !guestTotals.xp) ? 'disabled' : ''}>${info.imported ? 'Progres tamu sudah diimpor' : 'Impor progres tamu'}</button><p class="account-small">Progres contoh dinilai pada perangkat dan dapat dimodifikasi; XP dan akurasi ini berbeda dari penilaian server. Data akun tidak dihapus dengan tombol hapus tamu.</p></aside></div>`;
}
function setAccountMode(mode) {
  if (!['signin','signup','recover','resend'].includes(mode)) return;
  if (document.querySelector('#accountForm button[type="submit"]')?.disabled) return;
  const emailInput = document.getElementById('accountEmail');
  if (emailInput) state.accountEmail = emailInput.value.trim();
  state.accountMode = mode; render(); document.getElementById('accountEmail')?.focus();
}
function switchAccountMode() { setAccountMode(state.accountMode === 'signup' ? 'signin' : 'signup'); }
function togglePassword(button) {
  const input = button.parentElement.querySelector('input');
  const showing = input.type === 'password';
  input.type = showing ? 'text' : 'password';
  button.textContent = showing ? 'Sembunyikan' : 'Tampilkan';
  button.setAttribute('aria-label', showing ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
  button.setAttribute('aria-pressed', String(showing));
}
async function submitAccount(event) {
  event.preventDefault();
  const form = event.currentTarget, email = form.elements.email.value.trim(), password = form.elements.password?.value || '';
  const mode = state.accountMode;
  state.accountEmail = email;
  const button = form.querySelector('button[type="submit"]'), status = document.getElementById('accountStatus');
  button.disabled = true; status.textContent = mode === 'signup' ? 'Mendaftarkan akun…' : mode === 'signin' ? 'Memeriksa akun…' : 'Meminta email…';
  try {
    if (mode === 'signup') {
      const result = await account.signUp(email, password);
      if (!result.signedIn) status.textContent = 'Jika pendaftaran diterima, periksa email dan spam untuk verifikasi, lalu kembali dan masuk.';
    } else if (mode === 'signin') await account.signIn(email, password);
    else if (mode === 'recover') {
      await account.recoverPassword(email);
      status.textContent = 'Jika email terdaftar, tautan pemulihan akan dikirim. Periksa kotak masuk dan spam.';
    } else if (mode === 'resend') {
      await account.resendConfirmation(email);
      status.textContent = 'Jika akun perlu verifikasi, tautan akan dikirim. Periksa kotak masuk dan spam.';
    }
  } catch (error) {
    status.textContent = error.message || 'Permintaan akun gagal.';
  } finally {
    if (form.elements.password) form.elements.password.value = '';
    button.disabled = false;
  }
}
async function syncAccount() { await account.sync(); }
async function importGuestProgress() {
  if (!window.confirm('Impor ringkasan progres tamu ke akun ini? Impor hanya dapat dilakukan sekali per akun; data tamu asli tetap ada.')) return;
  try { account.importGuest(guestProgress); await account.sync(); }
  catch (error) { toast(error.message); }
}
async function signOutAccount(clearLocal = false) {
  if (clearLocal) {
    if (!window.confirm(`Keluar dan hapus cache progres serta percakapan Nara untuk akun ini di browser ini? ${accountView.pending} perubahan menunggu sinkronisasi dan akan hilang jika belum terkirim. Data akun di cloud, profil tamu, perangkat lain, dan kemungkinan salinan penyedia tidak dihapus. Tutup tab CerdasKu lain agar tidak menyimpan ulang data.`)) return;
  } else {
    const cacheNote = accountView.durable
      ? 'Perubahan tetap tersimpan di browser untuk akun ini; masuk kembali untuk mencoba lagi.'
      : 'Perubahan mungkin hanya tersimpan di memori tab ini. Jangan tutup tab; masuk kembali untuk mencoba lagi.';
    if (accountView.pending && !window.confirm(`${accountView.pending} perubahan belum tersinkron. ${cacheNote} Lanjutkan?`)) return;
  }
  const memoryRemoved = !clearLocal || naraMemory.forget().removed;
  const result = await account.signOut({ clearCache: clearLocal });
  if (!memoryRemoved) {
    const status = document.getElementById('accountStatus');
    if (status) status.textContent += ' Memori Nara mungkin masih ada; hapus data situs di browser.';
  }
  const warning = !result.sessionRemoved || !result.cacheRemoved || !memoryRemoved;
  toast(warning ? 'Sebagian data lokal mungkin belum terhapus; periksa status akun.'
    : !result.serverRevoked ? 'Keluar lokal berhasil, tetapi sesi server belum berhasil dicabut.'
      : clearLocal ? 'Keluar dan hapus cache lokal selesai; data cloud tetap ada.' : 'Akun telah keluar di perangkat ini.');
}
function renderSma() { return window.CerdasKuCatalogUI.render('sma', state.catalogFilters.sma, state.catalogAnswers, state.progress, state.catalogLessons.sma); }
function renderPtn() { return window.CerdasKuCatalogUI.render('ptn', state.catalogFilters.ptn, state.catalogAnswers, state.progress, state.catalogLessons.ptn); }
function renderOsn() { return window.CerdasKuCatalogUI.render('osn', state.catalogFilters.osn, state.catalogAnswers, state.progress, state.catalogLessons.osn); }
function render(options = {}) {
  window.CerdasKuComparison.stopAll();
  syncNav();
  const view = document.getElementById('view');
  const scope = `${state.view}:${state.catalogLessons[state.view] || ''}`;
  // The public Studio feed is independent of filters/progress. Keep the same
  // node while the reading list re-renders so it is not refetched, collapsed,
  // or inserted above the catalogue after a user has begun navigating it.
  const existingStudio = state.view === 'literacy' && view.dataset.renderScope === scope
    ? view.querySelector('#studioMaterials') : null;
  const openDetails = !options.discardDetails && view.dataset.renderScope === scope
    ? new Set([...view.querySelectorAll('details[data-preserve-open][open]')].map(el => el.dataset.preserveOpen)) : new Set();
  if (options.closeDetails) openDetails.delete(options.closeDetails);
  const renderer = {home:renderHome,practice:renderPractice,sma:renderSma,ptn:renderPtn,osn:renderOsn,tricks:renderTricks,literacy:renderLiteracy,tutor:renderTutor,progress:renderProgress,account:renderAccount}[state.view] || renderHome;
  view.innerHTML = renderer();
  view.dataset.renderScope = scope;
  view.querySelectorAll('details[data-preserve-open]').forEach(el => { if (openDetails.has(el.dataset.preserveOpen)) el.open = true; });
  if (state.view === 'literacy') {
    const newStudio = view.querySelector('#studioMaterials');
    if (existingStudio && newStudio) newStudio.replaceWith(existingStudio);
    else if (newStudio) window.CerdasKuStudioFeed.load(newStudio);
  }
  if (state.view === 'tutor') document.getElementById('chatForm').addEventListener('submit', e => { e.preventDefault(); sendTutorMessage(document.getElementById('chatInput').value); });
  if (state.view === 'account') document.getElementById('accountForm')?.addEventListener('submit', submitAccount);
}
const viewElement = document.getElementById('view');
// Finite action dispatch avoids eval and keeps executable code out of markup.
// Values are validated again by the target handlers; submitted text is data.
document.addEventListener('click', event => {
  const button = event.target.closest?.('button');
  if (!button || button.disabled) return;
  const nav = button.closest('#sideNav');
  if (nav && button.dataset.view) { setView(button.dataset.view); return; }
  const action = button.dataset.action, arg = button.dataset.arg;
  switch (action) {
    case 'view': setView(arg); break;
    case 'show-guide': showGuide(); break;
    case 'dismiss-guide': dismissGuide(); break;
    case 'mobile-menu': toggleMobileMenu(); break;
    case 'practice': arg === undefined ? startPractice() : startPractice(Number(arg)); break;
    case 'review': startReview(); break;
    case 'answer': selectAnswer(Number(arg)); break;
    case 'practice-trick': openPracticeTrick(); break;
    case 'next-question': nextQuestion(); break;
    case 'check-answer': checkAnswer(); break;
    case 'practice-tutor': openPracticeTutor(); break;
    case 'return-question': returnToActiveQuestion(); break;
    case 'clear-question': clearActiveQuestion(); break;
    case 'focus-tricks': focusTrickLibrary(); break;
    case 'open-material': openLibraryMaterial(arg); break;
    case 'trick-page': setTrickPage(Number(arg)); break;
    case 'reset-progress': resetProgress(); break;
    case 'toggle-password': togglePassword(button); break;
    case 'account-mode': setAccountMode(arg); break;
    case 'switch-account-mode': switchAccountMode(); break;
    case 'sync-account': syncAccount(); break;
    case 'sign-out': signOutAccount(); break;
    case 'sign-out-clear': signOutAccount(true); break;
    case 'import-guest': importGuestProgress(); break;
    case 'catalog-clear': clearCatalogFilters(button.dataset.collection); break;
    case 'catalog-page': setCatalogPage(button.dataset.collection, Number(arg)); break;
    case 'catalog-material-page': setCatalogMaterialPage(button.dataset.collection, Number(arg)); break;
    case 'suggest': suggestAsk(button.dataset.prompt); break;
    case 'reset-chat': resetChat(); break;
  }
});
viewElement.addEventListener('change', event => {
  const input = event.target;
  if (input.matches('select[data-bank-filter]')) setCatalogFilter(state.view, input.dataset.bankFilter, input.value);
  else if (input.matches('select[data-trick-collection]')) setTrickCollection(input.value);
});
viewElement.addEventListener('submit', event => {
  const form = event.target;
  if (form.matches('.trick-filter')) {
    event.preventDefault(); setTrickQuery(form.elements.query.value);
  } else if (form.matches('.bank-search')) {
    event.preventDefault(); setCatalogQuery(state.view, form.elements.query.value);
  }
});
viewElement.addEventListener('click', event => {
  if (state.view !== 'tutor') return;
  const format = event.target.closest('[data-nara-format]');
  if (format) {
    const id = format.dataset.naraFormat;
    naraMemory.preference(id); naraRefresh();
    document.querySelector(`[data-nara-format="${id}"]`)?.focus({preventScroll:true});
  } else if (event.target.closest('#naraForget')) {
    if (!window.confirm('Hapus percakapan dan pilihan Nara untuk profil ini di browser? Progres latihan tidak ikut dihapus.')) return;
    naraCancelRequest(); naraOnline = false; window.CerdasKuTutorSpeech.stop(); state.activeQuestion = null;
    const result = naraMemory.forget(); naraRefresh();
    toast(result.removed ? 'Memori Nara untuk profil ini dihapus dari browser.' : 'Memori dibersihkan di tab, tetapi data lama di penyimpanan mungkin belum terhapus.');
    document.getElementById('naraForget')?.focus({preventScroll:true});
  } else if (event.target.closest('#naraVoicePreview')) {
    window.CerdasKuComparison.stopAll();
    window.CerdasKuTutorSpeech.speak('Halo, aku Nara. Yuk, kita pelajari satu langkah kecil, lalu coba ingat bersama.', naraMemory.view().voiceId);
  } else if (event.target.closest('#naraVoiceStop')) window.CerdasKuTutorSpeech.stop();
});
viewElement.addEventListener('change', event => {
  if (state.view !== 'tutor') return;
  const input = event.target;
  if (input.id === 'naraPersonalize') naraMemory.personalization(input.checked);
  else if (input.id === 'naraVoiceToggle') {
    naraMemory.voice(input.checked);
    if (!input.checked) window.CerdasKuTutorSpeech.stop();
  } else if (input.id === 'naraVoice') {
    window.CerdasKuTutorSpeech.stop(); naraMemory.voice(undefined, input.value);
  } else if (input.id === 'naraOnline') {
    if (input.checked && !accountView.signedIn) {
      input.checked = false; toast('Masuk akun terlebih dahulu untuk memakai AI daring.'); return;
    }
    if (input.checked && !window.confirm('Aktifkan AI daring? Pertanyaan, hingga 8 pesan terakhir, pilihan format, soal aktif, dan ringkasan jumlah latihan akan dikirim ke backend serta penyedia AI. Jangan kirim data pribadi.')) {
      input.checked = false; return;
    }
    naraOnline = input.checked;
    if (!naraOnline) { naraCancelRequest(); toast('AI daring dinonaktifkan.'); }
  } else return;
  naraRefresh();
  document.getElementById(input.id)?.focus({preventScroll:true});
});
window.speechSynthesis?.addEventListener?.('voiceschanged', refreshTutorVoices);
viewElement.addEventListener('click', handleCatalogAction);
viewElement.addEventListener('click', window.CerdasKuComparison.handleClick);
viewElement.addEventListener('change', window.CerdasKuComparison.handleChange);
viewElement.addEventListener('play', window.CerdasKuComparison.pauseOtherAudio, true);
viewElement.addEventListener('timeupdate', window.CerdasKuComparison.syncAudio, true);
viewElement.addEventListener('seeked', window.CerdasKuComparison.syncAudio, true);
viewElement.addEventListener('loadedmetadata', window.CerdasKuComparison.syncAudio, true);
viewElement.addEventListener('error', window.CerdasKuComparison.audioError, true);
viewElement.addEventListener('toggle', window.CerdasKuComparison.closeDetails, true);
render();
if (accountView.signedIn) account.sync();
