const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM, ResourceLoader, VirtualConsole } = require('jsdom');
const P = require('../progress.js');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const scripts = Object.fromEntries(['offline.js', 'progress.js', 'supabase-config.js', 'account-sync.js', 'tutor-memory.js', 'tutor-speech.js', 'tutor-ui.js', 'exam-bank.js', 'human-audio.js', 'comparison-ui.js', 'comparison.css', 'design.css', 'base.css', 'catalog-ui.js', 'studio-feed.js', 'app.js'].map(name => [
  name, fs.readFileSync(path.join(__dirname, '..', name)),
]));
const timestamp = (year, month, day) => new Date(year, month - 1, day, 12).getTime();

class DemoResources extends ResourceLoader {
  fetch(url) {
    for (const [name, code] of Object.entries(scripts)) {
      if (url === `https://cerdasku.test/demo/${name}`) return Promise.resolve(code);
    }
    throw new Error(`Unexpected network request in local demo: ${url}`);
  }
}

async function openDemo(t, { saved = {}, sessionSaved = {}, now = timestamp(2026, 12, 5), blockedStorage = false, reduceMotion = false, setupSpeech = null, setupFetch = null } = {}) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error));
  const dom = new JSDOM(html, {
    url: 'https://cerdasku.test/demo/index.html',
    resources: new DemoResources(),
    runScripts: 'dangerously',
    virtualConsole,
    beforeParse(window) {
      const NativeDate = window.Date;
      window.Date = class extends NativeDate {
        constructor(...args) { super(...(args.length ? args : [now])); }
        static now() { return now; }
      };
      window.scrollTo = () => {};
      window.confirm = () => true;
      window.matchMedia = query => ({ matches: reduceMotion && query.includes('prefers-reduced-motion'), media: query });
      for (const [key, value] of Object.entries(sessionSaved)) window.sessionStorage.setItem(key, value);
      if (setupSpeech) setupSpeech(window);
      if (setupFetch) window.fetch = setupFetch;
      if (blockedStorage) {
        Object.defineProperty(window, 'localStorage', {
          configurable: true,
          get() { throw new Error('storage blocked'); },
        });
      } else {
        for (const [key, value] of Object.entries(saved)) window.localStorage.setItem(key, value);
      }
    },
  });
  t.after(() => {
    dom.window.close();
    assert.deepEqual(errors.map(error => error.message), [], 'no uncaught DOM errors');
  });
  await new Promise(resolve => dom.window.addEventListener('load', resolve, { once: true }));
  // UI tests use explicit fixtures, independent of any future published recordings.
  dom.window.CerdasKuHumanAudio.recordings = [];
  return dom;
}

function click(dom, selector) {
  const element = dom.window.document.querySelector(selector);
  assert.ok(element, `expected element ${selector}`);
  element.click();
  return element;
}

function clickButton(dom, text) {
  const button = [...dom.window.document.querySelectorAll('button')].find(el => el.textContent.includes(text));
  assert.ok(button, `expected button containing: ${text}`);
  button.click();
}

function savedProgress(dom) {
  return JSON.parse(dom.window.localStorage.getItem(P.STORAGE_KEY));
}

test('student shell and rendered views do not depend on inline script or handler attributes', async t => {
  const dom = await openDemo(t), doc = dom.window.document;
  const csp = doc.querySelector('meta[http-equiv="Content-Security-Policy"]').content;
  const scriptPolicy = csp.split(';').map(value => value.trim()).find(value => value.startsWith('script-src '));
  assert.equal(scriptPolicy, "script-src 'self'");
  for (const script of doc.querySelectorAll('script')) {
    assert.ok(script.getAttribute('src'), 'all script tags use same-origin files');
    assert.equal(new URL(script.getAttribute('src'), doc.location.href).origin, doc.location.origin);
    assert.equal(script.textContent.trim(), '', 'no script body may rely on unsafe-inline');
  }
  const assertNoHandlers = () => {
    for (const element of doc.querySelectorAll('*')) {
      for (const attribute of element.attributes) {
        assert.doesNotMatch(attribute.name, /^on/i, `inline handler on ${element.tagName}`);
      }
    }
  };
  assertNoHandlers();
  for (const button of [...doc.querySelectorAll('#sideNav button[data-view]')]) {
    button.click();
    assertNoHandlers();
  }
});

test('prototype notice remains visible across navigation and account signup is labeled for testing', async t => {
  const dom = await openDemo(t), doc = dom.window.document;
  const notice = doc.querySelector('.prototype-notice');
  assert.equal(notice.getAttribute('role'), 'note');
  assert.match(notice.textContent, /Belum untuk siswa sungguhan/);
  click(dom, '#sideNav [data-view="account"]');
  assert.equal(doc.querySelector('.prototype-notice'), notice);
  assert.match(doc.querySelector('#view').textContent, /akun uji tim, bukan akun atau data siswa sungguhan/);
  click(dom, '[data-action="switch-account-mode"]');
  assert.match(doc.querySelector('#view').textContent, /akun uji tim/);
});

test('short-practice question IDs stay shared across web and Android', () => {
  const shortList = scripts['app.js'].toString('utf8').match(/const questions\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(shortList, 'web short-practice list exists');
  const webIds = [...shortList[1].matchAll(/\bid:'([a-z0-9-]+)'/g)].map(match => match[1]);
  const kotlin = fs.readFileSync(path.join(__dirname, '../../android/app/src/main/java/id/cerdasku/data/DemoQuestions.kt'), 'utf8');
  const androidIds = [...kotlin.matchAll(/^\s*"([a-z][a-z0-9]+(?:-[a-z0-9]+)+)",\s*$/gm)].map(match => match[1]);
  assert.ok(webIds.length > 0);
  assert.deepEqual(androidIds, webIds);
});

test('optional guide is dismissible, persists locally and can be reopened without an account', async t => {
  const first = await openDemo(t);
  const view = () => first.window.document.querySelector('#view');
  assert.match(view().querySelector('#welcomeGuide').textContent, /Tidak perlu akun/);
  assert.match(view().querySelector('#welcomeGuide').textContent, /Pilih jalur[\s\S]*Coba soal[\s\S]*Pahami & ulangi/);
  click(first, '[aria-label="Tutup panduan"]');
  assert.equal(view().querySelector('#welcomeGuide'), null);
  assert.equal(first.window.document.activeElement.id, 'guideToggle');
  assert.equal(first.window.localStorage.getItem('cerdasku-guide-dismissed-v1'), '1');
  const reloaded = await openDemo(t, { saved: { 'cerdasku-guide-dismissed-v1': '1' } });
  assert.equal(reloaded.window.document.querySelector('#welcomeGuide'), null);
  click(reloaded, '#guideToggle');
  assert.ok(reloaded.window.document.querySelector('#welcomeGuide'));
  click(reloaded, '.guide-action-primary');
  assert.match(reloaded.window.document.querySelector('#view h1').textContent, /kelas X, XI & XII/);
  assert.equal(reloaded.window.document.querySelector('input[type="password"]'), null);
  const blocked = await openDemo(t, { blockedStorage: true });
  click(blocked, '[aria-label="Tutup panduan"]');
  assert.equal(blocked.window.document.querySelector('#welcomeGuide'), null);
  click(blocked, '#guideToggle');
  assert.ok(blocked.window.document.querySelector('#welcomeGuide'));
});

test('mobile navigation exposes every view, handles escape and reflects the selected page', async t => {
  const dom = await openDemo(t);
  const doc = dom.window.document;
  const views = [...doc.querySelectorAll('#mobileNav [data-view], #mobileMenu [data-view]')].map(el => el.dataset.view).sort();
  assert.deepEqual(views, ['account','home','literacy','osn','practice','progress','ptn','sma','tricks','tutor']);
  assert.equal(doc.querySelector('#mobileMenu').hidden, true);
  click(dom, '#mobileMore');
  assert.equal(doc.querySelector('#mobileMore').getAttribute('aria-expanded'), 'true');
  assert.equal(doc.querySelector('#mobileMenu').hidden, false);
  assert.equal(doc.activeElement.dataset.view, 'ptn');
  const focused = doc.activeElement, trigger = doc.querySelector('#mobileMore');
  dom.window.syncNav(); // e.g. an account/sync status update while the menu is open
  assert.equal(doc.querySelector('#mobileMenu').hidden, false, 'background refresh must not dismiss the menu');
  assert.equal(doc.querySelector('#mobileMore'), trigger, 'background refresh must not replace the trigger');
  assert.equal(doc.activeElement, focused, 'background refresh keeps keyboard focus inside the menu');
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  doc.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key:'Escape', bubbles:true }));
  assert.equal(doc.querySelector('#mobileMenu').hidden, true);
  assert.equal(doc.activeElement.id, 'mobileMore');
  for (const [name, heading] of [['ptn', /PTN.*SNBT/], ['osn', /OSN/], ['tricks', /Trik/], ['literacy', /literasi/i], ['progress', /Progres/i], ['account', /Akun/i]]) {
    click(dom, '#mobileMore');
    click(dom, `#mobileMenu [data-view="${name}"]`);
    assert.match(doc.querySelector('#view h1').textContent, heading);
    assert.equal(doc.querySelector('#mobileMenu').hidden, true);
    assert.equal(doc.querySelector('#mobileMore').classList.contains('active'), true);
    assert.equal(doc.querySelector(`#sideNav [data-view="${name}"]`).getAttribute('aria-current'), 'page');
  }
  click(dom, '#mobileNav [data-view="tutor"]');
  assert.match(doc.querySelector('#view h1').textContent, /Nara/);
  assert.equal(doc.querySelector('#mobileNav [data-view="tutor"]').getAttribute('aria-current'), 'page');
});

test('learning path cards route to real catalogues and short-answer selection keeps keyboard focus', async t => {
  const dom = await openDemo(t);
  const doc = dom.window.document;
  const paths = [...doc.querySelectorAll('.path-card')];
  assert.equal(paths.length, 3);
  assert.match(paths[0].textContent, /270 soal/);
  assert.match(paths[1].textContent, /157 soal/);
  assert.match(paths[2].textContent, /150 soal · 50 materi/);
  paths[2].click();
  assert.match(doc.querySelector('#view h1').textContent, /OSN/);
  click(dom, '#sideNav [data-view="home"]');
  click(dom, '.subject:nth-child(2)');
  assert.match(doc.querySelector('.question-text').textContent, /ketinggian/);
  click(dom, '.option:nth-child(2)');
  assert.equal(doc.activeElement, doc.querySelector('.option:nth-child(2)'));
  assert.equal(doc.activeElement.getAttribute('aria-pressed'), 'true');
  click(dom, '.quiz-actions .btn-primary');
  assert.equal(doc.activeElement, doc.querySelector('.quiz-actions .btn-primary'));
  assert.equal(doc.querySelectorAll('.compare-grid .compare-panel').length, 2);
});

test('wrong answer persists; a due review earns XP and reschedules on the next day', async t => {
  const first = await openDemo(t);
  assert.equal(first.window.document.querySelector('#xpCount').textContent, '0');
  assert.equal(first.window.document.querySelector('#streakCount').textContent, '0');
  assert.match(first.window.document.querySelector('#view').textContent, /Belum dicoba/);

  click(first, '#sideNav [data-view="practice"]');
  assert.equal(first.window.document.querySelector('.quiz-actions .btn-primary').disabled, true);
  click(first, '.option:nth-child(1)');
  click(first, '.quiz-actions .btn-primary');
  assert.match(first.window.document.querySelector('.explanation').textContent, /Belum tepat/);
  assert.match(first.window.document.querySelector('.explanation').textContent, /6 Des 2026/);
  assert.equal(savedProgress(first).questions['math-quadratic'].attempts, 1);
  assert.equal(savedProgress(first).questions['math-quadratic'].correct, 0);
  first.window.checkAnswer(); // A repeated submit must not record a second attempt.
  assert.equal(savedProgress(first).questions['math-quadratic'].attempts, 1);

  const nextDay = await openDemo(t, {
    saved: { [P.STORAGE_KEY]: first.window.localStorage.getItem(P.STORAGE_KEY) },
    now: timestamp(2026, 12, 6),
  });
  assert.match(nextDay.window.document.querySelector('#view').textContent, /1 soal siap diulang/);
  clickButton(nextDay, 'Mulai pengulangan');
  assert.match(nextDay.window.document.querySelector('h1').textContent, /Ulangi latihan/);
  click(nextDay, '.option:nth-child(2)');
  click(nextDay, '.quiz-actions .btn-primary');
  assert.match(nextDay.window.document.querySelector('.explanation').textContent, /\+10 XP/);
  assert.match(nextDay.window.document.querySelector('.explanation').textContent, /9 Des 2026/);
  assert.equal(nextDay.window.document.querySelector('#xpCount').textContent, '10');
  clickButton(nextDay, 'Selesai pengulangan');
  assert.match(nextDay.window.document.querySelector('#view').textContent, /1 benar dari 2 jawaban/);
  assert.match(nextDay.window.document.querySelector('#view').textContent, /50%/);
  assert.equal(savedProgress(nextDay).questions['math-quadratic'].nextReview, '2026-12-09');
});

test('a repeated correct answer shows honest feedback and does not grant XP twice', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="practice"]');
  click(dom, '.option:nth-child(2)');
  click(dom, '.quiz-actions .btn-primary');
  assert.match(dom.window.document.querySelector('.explanation').textContent, /\+10 XP/);
  dom.window.startPractice(0);
  click(dom, '.option:nth-child(2)');
  click(dom, '.quiz-actions .btn-primary');
  const feedback = dom.window.document.querySelector('.explanation').textContent;
  assert.match(feedback, /sudah mendapat XP/);
  assert.doesNotMatch(feedback, /\+10 XP/);
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '10');
  assert.equal(savedProgress(dom).questions['math-quadratic'].attempts, 2);
});

test('review mode proceeds through all due questions and returns to the schedule', async t => {
  let state = P.empty();
  state = P.recordAttempt(state, 'physics-fall', false, '2026-12-05').progress;
  state = P.recordAttempt(state, 'math-quadratic', false, '2026-12-05').progress;
  const dom = await openDemo(t, {
    saved: { [P.STORAGE_KEY]: JSON.stringify(state) }, now: timestamp(2026, 12, 6),
  });
  assert.match(dom.window.document.querySelector('#view').textContent, /2 soal siap diulang/);
  clickButton(dom, 'Mulai pengulangan');
  assert.match(dom.window.document.querySelector('.question-text').textContent, /persamaan/);
  click(dom, '.option:nth-child(2)');
  click(dom, '.quiz-actions .btn-primary');
  clickButton(dom, 'Soal berikutnya');
  assert.match(dom.window.document.querySelector('.question-text').textContent, /ketinggian/);
  click(dom, '.option:nth-child(1)');
  click(dom, '.quiz-actions .btn-primary');
  clickButton(dom, 'Selesai pengulangan');
  assert.match(dom.window.document.querySelector('#view').textContent, /Jadwal pengulangan/);
  assert.equal(savedProgress(dom).questions['math-quadratic'].nextReview, '2026-12-09');
  assert.equal(savedProgress(dom).questions['physics-fall'].nextReview, '2026-12-07');
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '10');
});

test('legacy data is explained, and reset respects confirmation and preserves unrelated data', async t => {
  const dom = await openDemo(t, {
    saved: {
      [P.LEGACY_KEY]: JSON.stringify({ xp: 250, correctCount: 7, answered: { 0: true } }),
      unrelated: 'do-not-delete',
    },
  });
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '10');
  click(dom, '#sideNav [data-view="progress"]');
  assert.match(dom.window.document.querySelector('#view').textContent, /Progres lama diimpor/);
  assert.match(dom.window.document.querySelector('#view').textContent, /0 benar dari 0 jawaban/);
  dom.window.confirm = () => false;
  clickButton(dom, 'Hapus progres tamu');
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '10');
  dom.window.confirm = () => true;
  clickButton(dom, 'Hapus progres tamu');
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '0');
  assert.equal(dom.window.localStorage.getItem(P.LEGACY_KEY), null);
  assert.equal(dom.window.localStorage.getItem('unrelated'), 'do-not-delete');
  assert.deepEqual(savedProgress(dom), P.empty());
});

test('practice still works in memory when browser storage is blocked', async t => {
  const dom = await openDemo(t, { blockedStorage: true });
  assert.match(dom.window.document.querySelector('#view').textContent, /Penyimpanan browser tidak tersedia/);
  click(dom, '#sideNav [data-view="practice"]');
  click(dom, '.option:nth-child(2)');
  click(dom, '.quiz-actions .btn-primary');
  assert.match(dom.window.document.querySelector('#toast').textContent, /tidak dapat disimpan/);
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '10');
});

test('other demo views still work and tutor messages are escaped', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="tutor"]');
  dom.window.document.querySelector('#chatInput').value = '<img src=x onerror=alert(1)>';
  dom.window.document.querySelector('#chatForm').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(dom.window.document.querySelector('#chatMessages img'), null);
  assert.match(dom.window.document.querySelector('#chatMessages').textContent, /<img src=x onerror=alert\(1\)>/);
  click(dom, '#sideNav [data-view="tricks"]');
  clickButton(dom, 'Latihan topik ini');
  assert.match(dom.window.document.querySelector('.question-text').textContent, /ketinggian/);
  click(dom, '#sideNav [data-view="literacy"]');
  clickButton(dom, 'Uji pemahaman');
  assert.match(dom.window.document.querySelector('.question-text').textContent, /artikel/);
});

test('opening the HTML as a local file still loads the progress script and allows practice', async t => {
  const indexUrl = pathToFileURL(path.join(__dirname, '../index.html')).href;
  class FileResources extends ResourceLoader {
    fetch(url) {
      for (const [name, code] of Object.entries(scripts)) {
        if (url === new URL(name, indexUrl).href) return Promise.resolve(code);
      }
      throw new Error(`Unexpected resource: ${url}`);
    }
  }
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error));
  const dom = new JSDOM(html, {
    url: indexUrl, resources: new FileResources(), runScripts: 'dangerously', virtualConsole,
    beforeParse(window) { window.scrollTo = () => {}; },
  });
  t.after(() => {
    dom.window.close();
    assert.deepEqual(errors.map(error => error.message), []);
  });
  await new Promise(resolve => dom.window.addEventListener('load', resolve, { once: true }));
  click(dom, '#sideNav [data-view="practice"]');
  click(dom, '.option:nth-child(2)');
  click(dom, '.quiz-actions .btn-primary');
  assert.match(dom.window.document.querySelector('.explanation').textContent, /Tepat sekali/);
});

test('UMPTN catalogue shows original samples, two solutions, subject and search filters', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="ptn"]');
  let view = dom.window.document.querySelector('#view');
  assert.match(view.textContent, /UMPTN adalah ujian historis.*bukan nama atau format SNBT/);
  assert.match(view.textContent, /157 soal/);
  assert.match(view.textContent, /Contoh orisinal · bukan soal resmi/);
  assert.equal(dom.window.document.querySelectorAll('#mobileNav button').length, 5);
  assert.equal(dom.window.document.querySelectorAll('#mobileMenu button').length, 6);
  click(dom, '.bank-question summary');
  assert.match(view.querySelector('.bank-question').textContent, /Kunci: C\. 29/);
  assert.match(view.querySelector('.bank-question').textContent, /Penyelesaian teori umum/);
  assert.match(view.querySelector('.bank-question').textContent, /Trik penyelesaian cepat/);
  assert.match(view.querySelector('.bank-question').textContent, /Batas berlaku/);
  const subject = dom.window.document.querySelector('select[aria-label="Mata pelajaran"]');
  subject.value = 'Matematika';
  subject.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  view = dom.window.document.querySelector('#view');
  assert.match(view.textContent, /36 soal/);
  const form = view.querySelector('.bank-search');
  form.querySelector('input').value = 'kantong';
  form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  view = dom.window.document.querySelector('#view');
  assert.match(view.textContent, /1 soal/);
  assert.match(view.textContent, /bola merah/);
  assert.doesNotMatch(view.textContent, /akar-akar/);
});

test('OSN provides materials and questions with theory and quick methods, filtered by subject', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="osn"]');
  let view = dom.window.document.querySelector('#view');
  assert.match(view.textContent, /50 materi/);
  assert.match(view.textContent, /150 soal/);
  const subject = view.querySelector('select[aria-label="Mata pelajaran"]');
  subject.value = 'Biologi';
  subject.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  view = dom.window.document.querySelector('#view');
  assert.match(view.textContent, /5 materi/);
  assert.match(view.textContent, /20 soal/);
  assert.match(view.textContent, /Peluang pada persilangan genetika/);
  click(dom, '[data-material-id="osn-materi-genetika"]');
  view = dom.window.document.querySelector('#view');
  assert.match(view.textContent, /Alel dan gamet/);
  assert.match(view.textContent, /3\/16/);
  assert.equal(view.querySelectorAll('.bank-question').length, 2);
  click(dom, '.lesson-strategy summary');
  assert.match(view.textContent, /Landasan teori/);
  assert.match(view.textContent, /Strategi ringkas/);
  assert.match(view.textContent, /Penyelesaian teori umum/);
  assert.match(view.textContent, /Trik penyelesaian cepat/);
});

test('year filter handles permitted archive records without presenting examples as official', async t => {
  const dom = await openDemo(t);
  const bank = dom.window.CerdasKuExamBank;
  const sample = JSON.parse(JSON.stringify(bank.questions[0]));
  sample.id = 'fixture-licensed';
  sample.source = { kind: 'licensed', exam: 'UMPTN', year: 1997, name: 'Sumber tes', url: 'https://example.test/archive', license: 'Izin tes', rights: 'Tes saja', review: 'verified', reviewer: 'Guru Tes', reviewedAt: '2026-12-05' };
  bank.questions.push(sample);
  click(dom, '#sideNav [data-view="ptn"]');
  const year = dom.window.document.querySelector('select[aria-label="Tahun soal"]');
  assert.ok([...year.options].some(option => option.value === '1997'));
  year.value = '1997';
  year.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  const view = dom.window.document.querySelector('#view');
  assert.match(view.textContent, /1 soal/);
  assert.match(view.textContent, /UMPTN 1997/);
  assert.match(view.textContent, /Ditinjau Guru Tes · 2026-12-05/);
  assert.doesNotMatch(view.textContent, /Contoh orisinal · bukan soal resmi/);
  assert.equal(view.querySelector('.bank-source a').getAttribute('href'), 'https://example.test/archive');
});

test('catalogue escapes content and search input instead of treating them as HTML', async t => {
  const dom = await openDemo(t);
  const bank = dom.window.CerdasKuExamBank;
  bank.questions[0].prompt = '<img src=x onerror=alert(1)>';
  bank.questions[0].id = '\"><img src=x onerror=alert(9)>';
  bank.questions[0].source = { kind: 'licensed', exam: 'Tes', year: 1997, name: 'Tes', url: 'javascript:alert(1)', license: 'Tes', rights: 'Tes', review: 'draft' };
  click(dom, '#sideNav [data-view="ptn"]');
  let view = dom.window.document.querySelector('#view');
  assert.equal(view.querySelector('.bank-question img'), null);
  assert.equal(view.querySelector('.bank-question [data-bank-action="select"]').dataset.questionId, '\"><img src=x onerror=alert(9)>');
  assert.equal(view.querySelector('.bank-question .bank-source a'), null, 'non-HTTPS source links are not rendered');
  assert.match(view.querySelector('.bank-question').textContent, /<img src=x onerror=alert\(1\)>/);
  const form = view.querySelector('.bank-search');
  form.querySelector('input').value = '"><img src=x onerror=alert(2)>';
  form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  view = dom.window.document.querySelector('#view');
  assert.equal(view.querySelector('.bank-filters img'), null);
  assert.match(view.textContent, /Belum ada soal/);
});

test('physics practice opens the trick for the current question rather than an algebra example', async t => {
  const dom = await openDemo(t);
  click(dom, '.subject:nth-child(2)');
  assert.match(dom.window.document.querySelector('.question-text').textContent, /ketinggian 45 m/);
  clickButton(dom, 'Lihat trik terkait');
  const view = dom.window.document.querySelector('#view').textContent;
  assert.match(view, /FISIKA/i);
  assert.match(view, /√\(2h\/g\)/);
  assert.match(view, /= 3 s/);
  assert.doesNotMatch(view, /Jumlah & hasil kali akar|MATEMATIKA · ALJABAR/i);
});

test('local tutor uses only an explicitly active question for an unqualified trick request', async t => {
  const dom = await openDemo(t);
  click(dom, '.subject:nth-child(2)');
  clickButton(dom, 'Tanya AI Tutor');
  clickButton(dom, 'Trik cepat dong');
  let reply = [...dom.window.document.querySelectorAll('#chatMessages .msg.ai')].at(-1).textContent;
  assert.match(reply, /FISIKA/i);
  assert.match(reply, /√\(2h\/g\)/);
  assert.match(reply, /= 3 s/);
  assert.doesNotMatch(reply, /persamaan kuadrat|−b\/a/i);
  dom.window.document.querySelector('#chatInput').value = 'Saya ingin jawaban trick cepat soal ini';
  dom.window.document.querySelector('#chatForm').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  reply = [...dom.window.document.querySelectorAll('#chatMessages .msg.ai')].at(-1).textContent;
  assert.match(reply, /= 3 s/);
  dom.window.document.querySelector('#chatInput').value = 'Trik cepat untuk soal kimia pH 0,01 M HCl?';
  dom.window.document.querySelector('#chatForm').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  reply = [...dom.window.document.querySelectorAll('#chatMessages .msg.ai')].at(-1).textContent;
  assert.doesNotMatch(reply, /√\(2h\/g\)|−b\/a|persamaan kuadrat/i, 'a different free-form problem must not inherit the active trick');
});

test('local tutor asks for context instead of guessing algebra when no question is active', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="tutor"]');
  clickButton(dom, 'Trik cepat dong');
  const reply = [...dom.window.document.querySelectorAll('#chatMessages .msg.ai')].at(-1).textContent;
  assert.match(reply, /soal|konteks/i);
  assert.doesNotMatch(reply, /−b\/a|persamaan kuadrat/i);
});

test('class X, XI, XII catalogue supports grade/subject filters, pagination, and checking answers', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="sma"]');
  const view = () => dom.window.document.querySelector('#view');
  assert.match(view().textContent, /270 soal/);
  assert.equal(view().querySelectorAll('.bank-question').length, 12);
  const change = (selector, value) => {
    const control = view().querySelector(selector);
    control.value = value;
    control.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  };
  change('select[aria-label="Kelas"]', 'X');
  assert.match(view().textContent, /90 soal/);
  assert.match(view().querySelector('.bank-question').textContent, /Kelas X/);
  const firstId = view().querySelector('[data-bank-action="select"]').dataset.questionId;
  click(dom, '.bank-pagination button:last-child');
  assert.match(view().textContent, /Halaman 2 dari 8/);
  assert.notEqual(view().querySelector('[data-bank-action="select"]').dataset.questionId, firstId);
  click(dom, '.bank-pagination button:first-child');
  assert.equal(view().querySelector('[data-bank-action="select"]').dataset.questionId, firstId);
  change('select[aria-label="Kelas"]', 'XI');
  assert.match(view().textContent, /90 soal/);
  assert.match(view().querySelector('.bank-question').textContent, /Kelas XI/);
  change('select[aria-label="Kelas"]', 'XII');
  change('select[aria-label="Mata pelajaran"]', 'Fisika');
  assert.match(view().textContent, /18 soal/);
  const question = dom.window.CerdasKuExamBank.questions.find(q => q.id === 'latihan-sma-xii-xii-ohm-1');
  assert.ok(question);
  const correct = question.answer.charCodeAt(0) - 65;
  const wrong = (correct + 1) % question.options.length;
  click(dom, `[data-bank-action="select"][data-question-id="${question.id}"][data-option="${wrong}"]`);
  assert.equal(dom.window.document.activeElement.dataset.bankAction, 'select');
  assert.equal(Number(dom.window.document.activeElement.dataset.option), wrong);
  click(dom, `[data-bank-action="check"][data-question-id="${question.id}"]`);
  assert.equal(dom.window.document.activeElement.dataset.bankAction, 'retry');
  let card = view().querySelector(`[data-question-id="${question.id}"]`).closest('.bank-question');
  assert.match(card.querySelector('[role="status"]').textContent, /Belum tepat/);
  assert.equal(card.querySelector('details').open, true);
  assert.match(card.textContent, /Hukum Ohm|V = IR/);
  assert.match(card.textContent, /Batas berlaku/);
  click(dom, `[data-bank-action="retry"][data-question-id="${question.id}"]`);
  click(dom, `[data-bank-action="select"][data-question-id="${question.id}"][data-option="${correct}"]`);
  click(dom, `[data-bank-action="check"][data-question-id="${question.id}"]`);
  card = view().querySelector(`[data-question-id="${question.id}"]`).closest('.bank-question');
  assert.match(card.querySelector('[role="status"]').textContent, /Tepat!/);
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '10', 'first correct bank answer earns XP');
  assert.equal(savedProgress(dom).questions[question.id].attempts, 2);
  assert.equal(savedProgress(dom).questions[question.id].correct, 1);
  assert.equal(savedProgress(dom).questions[question.id].nextReview, '2026-12-08');
  click(dom, `[data-bank-action="trick"][data-question-id="${question.id}"]`);
  assert.match(view().textContent, /Fisika/i);
  assert.ok(view().textContent.includes(question.quick[0]));
  assert.doesNotMatch(view().textContent, /persamaan kuadrat/i);
  clickButton(dom, 'Kembali ke soal');
  assert.equal(view().querySelector('select[aria-label="Kelas"]').value, 'XII');
  assert.equal(view().querySelector('select[aria-label="Mata pelajaran"]').value, 'Fisika');
});

test('catalogue tutor and global trick always use the selected question and clear stale filter context', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="ptn"]');
  const view = () => dom.window.document.querySelector('#view');
  const subject = view().querySelector('select[aria-label="Mata pelajaran"]');
  subject.value = 'Fisika';
  subject.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  const id = 'ptn-jatuh';
  const q = dom.window.CerdasKuExamBank.questions.find(item => item.id === id);
  click(dom, `[data-bank-action="tutor"][data-question-id="${id}"]`);
  assert.match(view().querySelector('.chat-context').textContent, /Fisika · Gerak jatuh bebas/);
  clickButton(dom, 'Trik cepat dong');
  const reply = [...view().querySelectorAll('#chatMessages .msg.ai')].at(-1).textContent;
  assert.ok(reply.includes(q.quick[0]));
  assert.match(reply, /80 m/);
  assert.doesNotMatch(reply, /persamaan kuadrat/);
  click(dom, '#sideNav [data-view="ptn"]');
  const after = view().querySelector('select[aria-label="Mata pelajaran"]');
  after.value = 'Kimia';
  after.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  click(dom, '#sideNav [data-view="tricks"]');
  assert.doesNotMatch(view().textContent, /80 m/, 'filtering must discard the old active question');
});

test('individually written language and OSN astronomy questions are discoverable and answerable', async t => {
  const dom = await openDemo(t);
  const view = () => dom.window.document.querySelector('#view');
  const select = (label, value) => {
    const element = view().querySelector(`select[aria-label="${label}"]`);
    element.value = value;
    element.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  };
  click(dom, '#sideNav [data-view="sma"]');
  select('Kelas', 'X');
  select('Mata pelajaran', 'Bahasa Inggris');
  assert.match(view().textContent, /3 soal/);
  const englishId = 'kurasi-x-present';
  click(dom, `[data-bank-action="select"][data-question-id="${englishId}"][data-option="1"]`);
  click(dom, `[data-bank-action="check"][data-question-id="${englishId}"]`);
  assert.match(view().querySelector(`[data-question-id="${englishId}"]`).closest('.bank-question').textContent, /Tepat!/);

  click(dom, '#sideNav [data-view="osn"]');
  select('Mata pelajaran', 'Astronomi');
  assert.match(view().textContent, /12 soal/);
  const astronomyId = 'kurasi-osn-kepler';
  click(dom, `[data-bank-action="select"][data-question-id="${astronomyId}"][data-option="2"]`);
  click(dom, `[data-bank-action="check"][data-question-id="${astronomyId}"]`);
  const card = view().querySelector(`[data-question-id="${astronomyId}"]`).closest('.bank-question');
  assert.match(card.textContent, /Tepat!/);
  assert.match(card.textContent, /8 : 1/);
  click(dom, `[data-bank-action="trick"][data-question-id="${astronomyId}"]`);
  assert.match(view().textContent, /Astronomi.*Hukum Kepler/s);
  assert.match(view().textContent, /4\^\(3\/2\) = 8/);
  assert.doesNotMatch(view().textContent, /persamaan kuadrat/i);
});

test('physics comparison animates actual steps, then highlights authored links on both sides', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="ptn"]');
  const select = dom.window.document.querySelector('select[aria-label="Mata pelajaran"]');
  select.value = 'Fisika';
  select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  const card = dom.window.document.querySelector('[data-question-id="ptn-jatuh"]').closest('.bank-question');
  card.querySelector('summary').click();
  const comparison = card.querySelector('.comparison');
  assert.equal(comparison.querySelectorAll('.compare-panel').length, 2);
  assert.match(comparison.querySelector('.compare-general').textContent, /h = ½gt²/);
  assert.match(comparison.querySelector('.compare-quick').textContent, /h = 5t²/);
  assert.equal(comparison.querySelectorAll('.compare-step-active').length, 0);
  const next = comparison.querySelector('[data-compare-action="next"]');
  next.click();
  assert.match(comparison.querySelector('.compare-stage-title').textContent, /Cara umum · langkah 1/);
  assert.equal(comparison.querySelectorAll('.compare-general .compare-step-active').length, 1);
  assert.equal(comparison.querySelectorAll('.compare-quick .compare-step-active').length, 0);
  for (let i = 0; i < 4; i++) next.click();
  assert.match(comparison.querySelector('.compare-stage-title').textContent, /Hubungan kedua cara · 1\/2/);
  assert.match(comparison.querySelector('.compare-stage-body').textContent, /Bagaimana:.*Mengapa:.*½gt².*5t²/);
  assert.ok(comparison.querySelector('.compare-general .compare-step:first-child').classList.contains('compare-step-active'));
  assert.ok(comparison.querySelector('.compare-quick .compare-step:first-child').classList.contains('compare-step-active'));
  assert.ok(comparison.querySelector('.compare-link').classList.contains('compare-link-active'));
  next.click();
  assert.ok(comparison.querySelector('.compare-general .compare-step:nth-child(2)').classList.contains('compare-step-active'));
  assert.ok(comparison.querySelector('.compare-quick .compare-step:nth-child(2)').classList.contains('compare-step-active'));
  next.click();
  assert.match(comparison.querySelector('.compare-stage-body').textContent, /Kunci untuk diperiksa: C\. 4 s/);
  assert.equal(next.disabled, true);
  comparison.querySelector('[data-compare-action="previous"]').click();
  assert.match(comparison.querySelector('.compare-stage-title').textContent, /2\/2/);
});

test('practice and trick comparisons stay tied to the active question and explain the derivation', async t => {
  const dom = await openDemo(t);
  dom.window.startPractice(1);
  click(dom, '.option:nth-child(2)');
  click(dom, '.quiz-actions .btn-primary');
  let comparison = dom.window.document.querySelector('.comparison');
  assert.match(comparison.textContent, /45 = 5t²/);
  for (let i = 0; i < 4; i++) comparison.querySelector('[data-compare-action="next"]').click();
  assert.match(comparison.querySelector('.compare-stage-body').textContent, /Menyusun ulang h = ½gt²/);
  assert.equal(comparison.querySelectorAll('.compare-panel-active').length, 2);
  clickButton(dom, 'Lihat trik terkait');
  comparison = dom.window.document.querySelector('.comparison');
  assert.equal(comparison.dataset.compareId, 'physics-fall');
  assert.match(comparison.textContent, /= 3 s/);
  assert.doesNotMatch(comparison.textContent, /faktorisasi|persamaan kuadrat/i);
  dom.window.startPractice(0);
  clickButton(dom, 'Lihat trik terkait');
  assert.equal(dom.window.document.querySelector('.comparison').dataset.compareId, 'math-quadratic');
  assert.doesNotMatch(dom.window.document.querySelector('.comparison').textContent, /45 = 5t²/);
});

test('missing or malformed relationship metadata never invents a correspondence', async t => {
  const dom = await openDemo(t);
  dom.window.CerdasKuExamBank.questions[0].comparison = [{ general: [999], quick: [0], how: 'salah', why: 'salah' }];
  click(dom, '#sideNav [data-view="ptn"]');
  const comparison = dom.window.document.querySelector('.bank-question .comparison');
  const next = comparison.querySelector('[data-compare-action="next"]');
  for (let i = 0; i < 5; i++) next.click();
  assert.match(comparison.querySelector('.compare-stage-title').textContent, /belum tersedia/i);
  assert.equal(comparison.querySelectorAll('.compare-step-active').length, 0);
  assert.equal(comparison.querySelector('.compare-link-active'), null);
  assert.doesNotMatch(comparison.querySelector('.compare-stage-body').textContent, /salah/);
});

test('authored explanation text is escaped even inside step-link metadata', async t => {
  const dom = await openDemo(t);
  const q = dom.window.CerdasKuExamBank.questions[0];
  q.comparison[0].how = '<img src=x onerror=alert(1)>';
  q.comparison[0].why = '"><svg onload=alert(2)>';
  click(dom, '#sideNav [data-view="ptn"]');
  const comparison = dom.window.document.querySelector('.bank-question .comparison');
  const next = comparison.querySelector('[data-compare-action="next"]');
  for (let i = 0; i < 5; i++) next.click();
  assert.equal(comparison.querySelector('img'), null);
  assert.equal(comparison.querySelector('svg[onload]'), null);
  assert.match(comparison.querySelector('.compare-stage-body').textContent, /<img src=x/);
  assert.match(comparison.querySelector('.compare-stage-body').textContent, /<svg onload/);
});

test('reduced motion uses manual steps and does not automatically start animation', async t => {
  const dom = await openDemo(t, { reduceMotion: true });
  click(dom, '#sideNav [data-view="ptn"]');
  const comparison = dom.window.document.querySelector('.bank-question .comparison');
  assert.equal(comparison.querySelector('[data-compare-action="play"]').disabled, true);
  assert.match(comparison.querySelector('.compare-motion-note').textContent, /Gerak dikurangi/);
  comparison.querySelector('[data-compare-action="next"]').click();
  assert.match(comparison.querySelector('.compare-stage-title').textContent, /Cara umum · langkah 1/);
});

test('animation is opt-in, can be paused, and stops on navigation', async t => {
  const dom = await openDemo(t);
  let callback;
  let clears = 0;
  dom.window.setInterval = fn => { callback = fn; return 123; };
  dom.window.clearInterval = () => { clears++; };
  click(dom, '#sideNav [data-view="ptn"]');
  const comparison = dom.window.document.querySelector('.bank-question .comparison');
  const play = comparison.querySelector('[data-compare-action="play"]');
  assert.equal(callback, undefined);
  play.click();
  assert.match(play.textContent, /Jeda/);
  callback();
  assert.equal(comparison.dataset.stage, '1');
  play.click();
  assert.equal(clears, 1);
  assert.match(play.textContent, /Putar/);
  play.click();
  click(dom, '#sideNav [data-view="home"]');
  assert.equal(clears, 2);
});

test('comparison keeps TTS but no longer shows extra recording controls', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="ptn"]');
  const comparison = dom.window.document.querySelector('.bank-question .comparison');
  assert.ok(comparison.querySelector('.compare-tts'));
  assert.equal(comparison.querySelector('input[type="file"]'), null);
  assert.doesNotMatch(comparison.textContent, /Rekaman tambahan/);
  for (const view of ['tricks', 'literacy']) {
    click(dom, `#sideNav [data-view="${view}"]`);
    assert.doesNotMatch(dom.window.document.querySelector('#view').textContent, /Rekaman manusia belum tersedia/);
    assert.match(dom.window.document.querySelector('#view').textContent, /TTS jika suara tersedia/);
  }
});

test('OSN material relationships highlight the authored theory and strategy together', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="osn"]');
  click(dom, '[data-material-id="osn-materi-modulo"]');
  click(dom, '.lesson-strategy summary');
  const comparison = dom.window.document.querySelector('.comparison[data-compare-id="osn-materi-modulo"]');
  assert.ok(comparison);
  const next = comparison.querySelector('[data-compare-action="next"]');
  for (let i = 0; i < 5; i++) next.click();
  assert.match(comparison.querySelector('.compare-stage-title').textContent, /Hubungan kedua cara/);
  assert.match(comparison.querySelector('.compare-stage-body').textContent, /2³.*1/);
  next.click();
  assert.match(comparison.querySelector('.compare-stage-body').textContent, /100.*33.*2/);
  assert.equal(comparison.querySelectorAll('.compare-panel-active').length, 2);
  assert.ok(comparison.querySelector('.compare-general .compare-step:nth-child(3)').classList.contains('compare-step-active'));
  assert.ok(comparison.querySelector('.compare-quick .compare-step:first-child').classList.contains('compare-step-active'));
});

test('catalogue attempts persist, enter the review queue and reschedule the exact question', async t => {
  const first = await openDemo(t);
  click(first, '#sideNav [data-view="ptn"]');
  const id = 'ptn-kuadrat';
  const q = first.window.CerdasKuExamBank.questions.find(row => row.id === id);
  const correct = q.answer.charCodeAt(0) - 65;
  const wrong = (correct + 1) % q.options.length;
  click(first, `[data-question-id="${id}"][data-bank-action="select"][data-option="${wrong}"]`);
  const check = first.window.document.querySelector(`[data-question-id="${id}"][data-bank-action="check"]`);
  check.click();
  check.click(); // detached stale submit cannot count twice
  assert.equal(savedProgress(first).questions[id].attempts, 1);
  assert.equal(savedProgress(first).questions[id].nextReview, '2026-12-06');
  assert.equal(first.window.document.querySelector('#xpCount').textContent, '0');
  assert.match(first.window.document.querySelector(`[data-question-id="${id}"]`).closest('.bank-question').textContent, /Jadwal ulang: 6 Des 2026/);

  const nextDay = await openDemo(t, { saved: { [P.STORAGE_KEY]: first.window.localStorage.getItem(P.STORAGE_KEY) }, now: timestamp(2026, 12, 6) });
  assert.match(nextDay.window.document.querySelector('#view').textContent, /1 soal siap diulang/);
  clickButton(nextDay, 'Mulai pengulangan');
  assert.equal(nextDay.window.document.querySelector('.question-text').textContent, q.prompt);
  assert.match(nextDay.window.document.querySelector('.bank-source').textContent, /Draf|belum ditinjau guru/);
  click(nextDay, `.option:nth-child(${correct + 1})`);
  click(nextDay, '.quiz-actions .btn-primary');
  assert.match(nextDay.window.document.querySelector('.explanation').textContent, /\+10 XP/);
  assert.equal(savedProgress(nextDay).questions[id].attempts, 2);
  assert.equal(savedProgress(nextDay).questions[id].nextReview, '2026-12-09');
  clickButton(nextDay, 'Selesai pengulangan');
  assert.match(nextDay.window.document.querySelector('#view').textContent, /Bank PTN/);
  assert.equal(nextDay.window.document.querySelector('#xpCount').textContent, '10');
});

test('mixed short and catalogue reviews advance through both sources without changing context', async t => {
  let state = P.empty();
  state = P.recordAttempt(state, 'math-quadratic', false, '2026-12-05').progress;
  state = P.recordAttempt(state, 'ptn-jatuh', false, '2026-12-05').progress;
  const dom = await openDemo(t, { saved: { [P.STORAGE_KEY]: JSON.stringify(state) }, now: timestamp(2026, 12, 6) });
  assert.match(dom.window.document.querySelector('#view').textContent, /2 soal siap diulang/);
  clickButton(dom, 'Mulai pengulangan');
  assert.match(dom.window.document.querySelector('.question-text').textContent, /persamaan/);
  click(dom, '.option:nth-child(2)');
  click(dom, '.quiz-actions .btn-primary');
  clickButton(dom, 'Soal berikutnya');
  assert.match(dom.window.document.querySelector('.question-text').textContent, /80 m/);
  clickButton(dom, 'Lihat trik terkait');
  assert.equal(dom.window.document.querySelector('.comparison').dataset.compareId, 'ptn-jatuh');
  clickButton(dom, 'Kembali ke soal');
  assert.match(dom.window.document.querySelector('.question-text').textContent, /80 m/);
  const bank = dom.window.CerdasKuExamBank.questions.find(q => q.id === 'ptn-jatuh');
  click(dom, `.option:nth-child(${bank.answer.charCodeAt(0) - 64})`);
  click(dom, '.quiz-actions .btn-primary');
  clickButton(dom, 'Selesai pengulangan');
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '20');
  assert.equal(savedProgress(dom).questions['ptn-jatuh'].nextReview, '2026-12-09');
  click(dom, '#sideNav [data-view="practice"]');
  assert.doesNotMatch(dom.window.document.querySelector('.question-text').textContent, /80 m/, 'finished review does not leave a stale bank item active');
});

test('repeated correct bank answers do not award XP twice and reset clears card state', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="ptn"]');
  const id = 'ptn-kuadrat';
  const q = dom.window.CerdasKuExamBank.questions.find(row => row.id === id);
  const correct = q.answer.charCodeAt(0) - 65;
  const submit = () => {
    click(dom, `[data-question-id="${id}"][data-bank-action="select"][data-option="${correct}"]`);
    click(dom, `[data-question-id="${id}"][data-bank-action="check"]`);
  };
  submit();
  assert.match(dom.window.document.querySelector(`[data-question-id="${id}"]`).closest('.bank-question').textContent, /\+10 XP/);
  click(dom, `[data-question-id="${id}"][data-bank-action="retry"]`);
  submit();
  assert.match(dom.window.document.querySelector(`[data-question-id="${id}"]`).closest('.bank-question').textContent, /XP.*sudah diperoleh/);
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '10');
  assert.equal(savedProgress(dom).questions[id].attempts, 2);
  click(dom, '#sideNav [data-view="progress"]');
  clickButton(dom, 'Hapus progres tamu');
  click(dom, '#sideNav [data-view="ptn"]');
  assert.equal(dom.window.document.querySelector(`[data-question-id="${id}"][data-bank-action="check"]`).disabled, true);
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '0');
  assert.deepEqual(savedProgress(dom), P.empty());
});

test('reviewing bank content escapes text; bank progress also works when storage is blocked', async t => {
  let state = P.recordAttempt(P.empty(), 'ptn-kuadrat', false, '2026-12-05').progress;
  const review = await openDemo(t, { saved: { [P.STORAGE_KEY]: JSON.stringify(state) }, now: timestamp(2026, 12, 6) });
  const q = review.window.CerdasKuExamBank.questions.find(row => row.id === 'ptn-kuadrat');
  q.prompt = '<img src=x onerror=alert(1)>';
  q.options[0] = '<img src=x onerror=alert(2)>';
  clickButton(review, 'Mulai pengulangan');
  assert.equal(review.window.document.querySelector('.quiz-card img'), null);
  assert.match(review.window.document.querySelector('.question-text').textContent, /<img src=x/);
  assert.match(review.window.document.querySelector('.option').textContent, /<img src=x/);

  const blocked = await openDemo(t, { blockedStorage: true });
  click(blocked, '#sideNav [data-view="ptn"]');
  const correct = blocked.window.CerdasKuExamBank.questions.find(row => row.id === 'ptn-kuadrat').answer.charCodeAt(0) - 65;
  click(blocked, `[data-question-id="ptn-kuadrat"][data-bank-action="select"][data-option="${correct}"]`);
  click(blocked, '[data-question-id="ptn-kuadrat"][data-bank-action="check"]');
  assert.equal(blocked.window.document.querySelector('#xpCount').textContent, '10');
  assert.match(blocked.window.document.querySelector('#toast').textContent, /tidak dapat disimpan/);
});

test('earlier bank reviews can lead into later short reviews, and first-correct XP survives reload', async t => {
  let progress = P.empty();
  progress = P.recordAttempt(progress, 'osn-modulo', false, '2026-12-04').progress;
  progress = P.recordAttempt(progress, 'physics-fall', false, '2026-12-05').progress;
  const dom = await openDemo(t, { saved: { [P.STORAGE_KEY]: JSON.stringify(progress) }, now: timestamp(2026, 12, 6) });
  clickButton(dom, 'Mulai pengulangan');
  const bank = dom.window.CerdasKuExamBank.questions.find(row => row.id === 'osn-modulo');
  assert.equal(dom.window.document.querySelector('.question-text').textContent, bank.prompt);
  click(dom, `.option:nth-child(${bank.answer.charCodeAt(0) - 64})`);
  click(dom, '.quiz-actions .btn-primary');
  clickButton(dom, 'Soal berikutnya');
  assert.match(dom.window.document.querySelector('.question-text').textContent, /ketinggian 45 m/);
  click(dom, '.option:nth-child(2)');
  click(dom, '.quiz-actions .btn-primary');
  clickButton(dom, 'Selesai pengulangan');
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '20');
  click(dom, '#sideNav [data-view="practice"]');
  assert.equal(dom.window.document.querySelector('.explanation'), null, 'finished short review leaves a fresh practice state');
  assert.equal(dom.window.document.querySelector('.quiz-actions .btn-primary').disabled, true);

  const again = await openDemo(t, { saved: { [P.STORAGE_KEY]: dom.window.localStorage.getItem(P.STORAGE_KEY) }, now: timestamp(2026, 12, 6) });
  click(again, '#sideNav [data-view="osn"]');
  const option = bank.answer.charCodeAt(0) - 65;
  click(again, `[data-question-id="osn-modulo"][data-bank-action="select"][data-option="${option}"]`);
  click(again, '[data-question-id="osn-modulo"][data-bank-action="check"]');
  assert.equal(again.window.document.querySelector('#xpCount').textContent, '20');
  assert.match(again.window.document.querySelector('[data-question-id="osn-modulo"]').closest('.bank-question').textContent, /XP.*sudah diperoleh/);
});

// Platform callbacks are simulated; this verifies the contract, not the sound of a real voice.
function fakeSpeech(voices = [{ lang: 'id-ID', name: 'Suara uji', localService: true }]) {
  const listeners = {};
  const synth = {
    voices, utterances: [], pauses: 0, resumes: 0, cancels: 0, throwOnSpeak: false,
    getVoices() { return this.voices; },
    speak(utterance) {
      if (this.throwOnSpeak) throw new Error('test engine failure');
      this.utterances.push(utterance);
    },
    pause() { this.pauses++; },
    resume() { this.resumes++; },
    cancel() { this.cancels++; },
    addEventListener(name, handler) { (listeners[name] ||= []).push(handler); },
    voicesChanged() { for (const handler of listeners.voiceschanged || []) handler(); },
    install(window) {
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    },
  };
  return synth;
}

function comparisonFor(dom, id = 'ptn-kuadrat') {
  const el = dom.window.document.querySelector(`.comparison[data-compare-id="${id}"]`);
  assert.ok(el, `comparison ${id}`);
  const details = el.closest('details.bank-detail');
  if (details) details.open = true;
  return el;
}
const speechButton = (el, action) => el.querySelector(`[data-tts-action="${action}"]`);

test('quadratic TTS speaks the authored derivation in order, follows callbacks and supports pause/resume/stop', async t => {
  const synth = fakeSpeech();
  const dom = await openDemo(t, { setupSpeech: window => synth.install(window) });
  click(dom, '#sideNav [data-view="ptn"]');
  const el = comparisonFor(dom);
  assert.equal(el.querySelectorAll('.compare-grid > .compare-panel').length, 2);
  const derivation = el.querySelector('.compare-derivation');
  assert.equal(derivation.querySelectorAll('li').length, 5);
  assert.match(derivation.textContent, /\(x − 2\)\(x − 5\).*x² − 7x \+ 10/);
  assert.match(derivation.textContent, /−b\/a.*c\/a/);
  assert.match(derivation.textContent, /7² − 2 × 10 = 49 − 20 = 29/);
  assert.match(el.querySelector('.compare-tts-transcript').textContent, /jumlah akar adalah negatif b dibagi a/i);

  speechButton(el, 'play').click();
  assert.equal(synth.utterances.length, 1);
  assert.equal(synth.utterances[0].lang, 'id-ID');
  assert.match(synth.utterances[0].text, /dikurangi 2.*dikurangi 5/);
  assert.equal(el.dataset.stage, '0', 'highlight changes only on the voice start callback');
  synth.utterances[0].onstart();
  assert.equal(el.dataset.stage, '5');
  assert.equal(el.querySelectorAll('.compare-panel-active').length, 2);
  assert.ok(derivation.querySelector('li').classList.contains('compare-derivation-active'));
  synth.utterances[0].onend();
  assert.equal(synth.utterances.length, 2);
  synth.utterances[0].onend();
  assert.equal(synth.utterances.length, 2, 'a stale completion cannot queue a duplicate');
  synth.utterances[1].onstart();
  assert.equal(el.dataset.stage, '6');
  assert.match(synth.utterances[1].text, /koefisien utama a tidak nol/);
  speechButton(el, 'pause').click();
  assert.equal(synth.pauses, 1);
  assert.match(el.querySelector('.compare-tts-status').textContent, /dijeda/);
  speechButton(el, 'play').click();
  assert.equal(synth.resumes, 1);
  assert.match(el.querySelector('.compare-tts-status').textContent, /bagian 2 dari 6/);
  synth.utterances[1].onend();
  for (let i = 2; i < 6; i++) {
    assert.ok(synth.utterances[i], `segment ${i}`);
    synth.utterances[i].onstart();
    if (i === 5) {
      assert.match(synth.utterances[i].text, /Batas berlaku/);
      assert.match(synth.utterances[i].text, /C\. 29/);
      assert.match(el.querySelector('.compare-stage-title').textContent, /batas berlaku/i);
    }
    synth.utterances[i].onend();
  }
  assert.match(el.querySelector('.compare-tts-status').textContent, /selesai/);
  assert.equal(speechButton(el, 'stop').disabled, true);

  speechButton(el, 'play').click();
  const old = synth.utterances.at(-1);
  old.onstart();
  speechButton(el, 'stop').click();
  const stageAfterStop = el.dataset.stage;
  const count = synth.utterances.length;
  old.onend(); old.onerror(); old.onstart();
  assert.equal(synth.utterances.length, count);
  assert.equal(el.dataset.stage, stageAfterStop);
  assert.match(el.querySelector('.compare-tts-status').textContent, /dihentikan/);
});

test('TTS is honest about unavailable voices, asynchronous installation, errors and summary-only content', async t => {
  const unsupported = await openDemo(t);
  click(unsupported, '#sideNav [data-view="ptn"]');
  const withoutApi = comparisonFor(unsupported);
  assert.match(withoutApi.querySelector('.compare-tts-status').textContent, /belum mendukung/);
  assert.equal(speechButton(withoutApi, 'play').disabled, true);
  assert.match(withoutApi.querySelector('.compare-derivation').textContent, /−b\/a/);

  const synth = fakeSpeech([{ lang: 'en-US', localService: true }]);
  const dom = await openDemo(t, { setupSpeech: window => synth.install(window) });
  click(dom, '#sideNav [data-view="ptn"]');
  const el = comparisonFor(dom);
  assert.match(el.querySelector('.compare-tts-status').textContent, /Bahasa Indonesia belum tersedia/);
  speechButton(el, 'play').click();
  assert.equal(synth.utterances.length, 0, 'never use an unrelated language voice');
  synth.voices.push({ lang: 'id-ID', name: 'Terpasang', localService: true });
  synth.voicesChanged();
  assert.match(el.querySelector('.compare-tts-status').textContent, /Siap dibacakan/);
  synth.throwOnSpeak = true;
  speechButton(el, 'play').click();
  assert.match(el.querySelector('.compare-tts-status').textContent, /gagal diputar/);
  synth.throwOnSpeak = false;
  speechButton(el, 'play').click();
  synth.utterances.at(-1).onerror();
  assert.match(el.querySelector('.compare-tts-status').textContent, /gagal diputar/);

  const summary = dom.window.document.querySelectorAll('.bank-question .comparison')[1];
  assert.match(summary.querySelector('.compare-derivation').textContent, /uraian mendalam.*belum ditulis/i);
  assert.match(summary.querySelector('.compare-tts').textContent, /bukan penurunan lengkap/);
  speechButton(summary, 'play').click();
  assert.match(synth.utterances.at(-1).text, /cara cepat/i);
  assert.doesNotMatch(synth.utterances.at(-1).text, /x kuadrat dikurangi 7/);
});

test('TTS stops on manual navigation, another card and hidden page; stale callbacks are ignored', async t => {
  const synth = fakeSpeech();
  const dom = await openDemo(t, { setupSpeech: window => synth.install(window) });
  click(dom, '#sideNav [data-view="ptn"]');
  let el = comparisonFor(dom);
  speechButton(el, 'play').click();
  const first = synth.utterances.at(-1); first.onstart();
  const second = dom.window.document.querySelectorAll('.bank-question .comparison')[1];
  speechButton(second, 'play').click();
  const secondUtterance = synth.utterances.at(-1); secondUtterance.onstart();
  const afterSwitch = synth.utterances.length;
  first.onend(); first.onerror();
  assert.equal(synth.utterances.length, afterSwitch);
  assert.match(second.querySelector('.compare-tts-status').textContent, /Sedang/);
  second.querySelector('[data-compare-action="next"]').click();
  assert.match(second.querySelector('.compare-tts-status').textContent, /dihentikan/);
  secondUtterance.onend();
  assert.equal(synth.utterances.length, afterSwitch);

  speechButton(el, 'play').click();
  const beforeHidden = synth.cancels;
  Object.defineProperty(dom.window.document, 'hidden', { value: true, configurable: true });
  dom.window.document.dispatchEvent(new dom.window.Event('visibilitychange'));
  assert.equal(synth.cancels, beforeHidden + 1);

  Object.defineProperty(dom.window.document, 'hidden', { value: false, configurable: true });
  speechButton(el, 'play').click();
  const beforeNavigation = synth.cancels;
  click(dom, '#sideNav [data-view="home"]');
  assert.equal(synth.cancels, beforeNavigation + 1);
});

test('reduced motion keeps TTS audible but does not automatically change highlighted stages', async t => {
  const synth = fakeSpeech();
  const dom = await openDemo(t, { reduceMotion: true, setupSpeech: window => synth.install(window) });
  click(dom, '#sideNav [data-view="ptn"]');
  const el = comparisonFor(dom);
  speechButton(el, 'play').click();
  synth.utterances[0].onstart(); synth.utterances[0].onend(); synth.utterances[1].onstart();
  assert.equal(el.dataset.stage, '0');
  assert.equal(el.querySelectorAll('.compare-step-active').length, 0);
  el.querySelector('[data-compare-action="next"]').click();
  assert.equal(el.dataset.stage, '1');
  assert.match(el.querySelector('.compare-tts-status').textContent, /dihentikan/);
});

test('a missing relationship has no generated narrative; detailed speech text is escaped', async t => {
  const synth = fakeSpeech();
  const dom = await openDemo(t, { setupSpeech: window => synth.install(window) });
  const [first, second] = dom.window.CerdasKuExamBank.questions;
  first.comparison[0].speech = '<img src=x onerror=alert(1)> & teks';
  first.answerSpeech = '<img src=x onerror=alert(1)> & kunci';
  second.comparison = [{ general: [999], quick: [0], how: 'salah', why: 'salah' }];
  click(dom, '#sideNav [data-view="ptn"]');
  const a = comparisonFor(dom);
  assert.equal(a.querySelector('.compare-tts-transcript img'), null);
  assert.match(a.querySelector('.compare-tts-transcript').textContent, /<img src=x/);
  assert.equal(a.dataset.speechAnswer, '<img src=x onerror=alert(1)> & kunci');
  assert.equal(a.querySelector('.compare-tts-transcript').querySelectorAll('img').length, 0);
  speechButton(a, 'play').click();
  assert.equal(synth.utterances[0].text, '<img src=x onerror=alert(1)> & teks');
  const b = dom.window.document.querySelectorAll('.bank-question .comparison')[1];
  assert.match(b.querySelector('.compare-derivation').textContent, /belum tersedia/);
  assert.equal(speechButton(b, 'play').disabled, true);
});

test('the exact detailed script survives bank trick and scheduled review contexts', async t => {
  const synth = fakeSpeech();
  const dom = await openDemo(t, { setupSpeech: window => synth.install(window) });
  click(dom, '#sideNav [data-view="ptn"]');
  click(dom, '[data-bank-action="trick"][data-question-id="ptn-kuadrat"]');
  let el = comparisonFor(dom);
  assert.match(el.querySelector('.compare-derivation h4').textContent, /langkah demi langkah/);
  assert.match(el.querySelector('.compare-tts-transcript').textContent, /koefisien utama a harus tidak nol/);
  speechButton(el, 'play').click();
  assert.match(synth.utterances.at(-1).text, /dikurangi 2.*dikurangi 5/);

  const progress = P.recordAttempt(P.empty(), 'ptn-kuadrat', false, '2026-12-05').progress;
  const review = await openDemo(t, {
    setupSpeech: window => fakeSpeech().install(window),
    saved: { [P.STORAGE_KEY]: JSON.stringify(progress) }, now: timestamp(2026, 12, 6),
  });
  clickButton(review, 'Mulai pengulangan');
  click(review, '.option:nth-child(3)');
  click(review, '.quiz-actions .btn-primary');
  el = comparisonFor(review);
  assert.match(el.querySelector('.compare-derivation h4').textContent, /langkah demi langkah/);
  assert.match(el.querySelector('.compare-tts-transcript').textContent, /koefisien utama a harus tidak nol/);
  assert.match(el.querySelector('.compare-derivation').textContent, /49 − 20 = 29/);
});

test('catalogue status filters, reset, material jump and progress tracks reflect real attempts', async t => {
  const dom = await openDemo(t);
  const doc = dom.window.document;
  click(dom, '#sideNav [data-view="sma"]');
  const status = doc.querySelector('[data-bank-filter="status"]');
  status.value = 'new'; status.dispatchEvent(new dom.window.Event('change', {bubbles:true}));
  assert.match(doc.querySelector('#bankQuestions').textContent, /270 soal · 0 sudah dicoba/);
  assert.equal(doc.activeElement.dataset.bankFilter, 'status');
  const card = doc.querySelector('.bank-question');
  card.querySelector('[data-bank-action="select"]').click();
  doc.querySelector('.bank-question [data-bank-action="check"]').click();
  assert.match(doc.querySelector('#bankQuestions').textContent, /269 soal/);
  const tried = doc.querySelector('[data-bank-filter="status"]');
  tried.value = 'tried'; tried.dispatchEvent(new dom.window.Event('change', {bubbles:true}));
  assert.match(doc.querySelector('#bankQuestions').textContent, /1 soal · 1 sudah dicoba/);
  assert.match(doc.querySelector('.bank-history').textContent, /1 kali dicoba/);
  click(dom, '.bank-clear');
  assert.equal(doc.activeElement.getAttribute('name'), 'query');
  assert.match(doc.querySelector('#bankQuestions').textContent, /270 soal/);
  click(dom, '#sideNav [data-view="progress"]');
  assert.match([...doc.querySelectorAll('.progress-track')].find(el => el.textContent.includes('Kelas X–XII')).textContent, /1\s*\/\s*270 soal/);
  click(dom, '#sideNav [data-view="osn"]');
  const opener = doc.querySelector('[data-material-id="osn-materi-modulo"]');
  opener.click();
  assert.equal(doc.activeElement.id, 'lessonHeading');
  assert.match(doc.querySelector('.lesson-content').textContent, /Apa itu kongruensi/);
  assert.equal(doc.querySelectorAll('#lessonPractice ~ .bank-list .bank-question').length, 2);
  click(dom, '[data-bank-action="materials"]');
  assert.equal(doc.activeElement.dataset.materialId, 'osn-materi-modulo');
});

test('account UI uses real auth calls, keeps guest separate, and imports only on explicit confirmation', async t => {
  const id='a1000000-0000-4000-8000-000000000001', rows=new Map(), requests=[];
  const res = (status,data) => ({ok:status>=200&&status<300,status,text:async()=>data == null ? '' : JSON.stringify(data)});
  const fetch = async (url, options={}) => {
    const path=new URL(url); const body=options.body && JSON.parse(options.body);
    requests.push({path:path.pathname,method:options.method,body});
    if (path.pathname.endsWith('/token')) return res(200,{access_token:'test-token',refresh_token:'test-refresh',expires_in:3600,user:{id,email:'learner@example.test'}});
    if (path.pathname.endsWith('/logout')) return res(204,null);
    if (options.method==='POST') { for (const row of body) if (!rows.has(row.event_id)) rows.set(row.event_id,row); return res(201,null); }
    return res(200,[...rows.values()].sort((a,b)=>a.event_id.localeCompare(b.event_id)));
  };
  const dom=await openDemo(t,{setupFetch:fetch}); const doc=dom.window.document;
  click(dom,'#sideNav [data-view="practice"]'); click(dom,'.option:nth-child(2)'); click(dom,'.quiz-actions .btn-primary');
  assert.equal(savedProgress(dom).questions['math-quadratic'].correct,1);
  click(dom,'#sideNav [data-view="account"]');
  assert.match(doc.querySelector('.account-benefits').textContent,/1 jawaban/);
  doc.querySelector('#accountEmail').value='learner@example.test'; doc.querySelector('#accountPassword').value='test-password';
  doc.querySelector('#accountForm').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
  for(let i=0;i<20 && !doc.querySelector('.sync-metrics');i++) await new Promise(r=>setTimeout(r,5));
  for(let i=0;i<20 && !doc.querySelector('.account-benefits button:not([disabled])');i++) await new Promise(r=>setTimeout(r,5));
  assert.match(doc.querySelector('.sync-metrics').textContent,/0.*jawaban akun/);
  assert.equal(rows.size,0,'no implicit import');
  click(dom,'.account-benefits button');
  for(let i=0;i<20 && rows.size===0;i++) await new Promise(r=>setTimeout(r,5));
  assert.equal(rows.size,1); assert.equal([...rows.values()][0].kind,'import');
  assert.equal(savedProgress(dom).questions['math-quadratic'].correct,1,'guest remains unchanged');
  assert.ok(requests.some(r=>r.path.endsWith('/token') && r.body.email==='learner@example.test'));
  assert.doesNotMatch(Object.values(dom.window.localStorage).join(' '), /test-password|test-refresh|test-token/);
  click(dom,'.account-actions .btn-outline');
  for(let i=0;i<20 && !doc.querySelector('#accountForm');i++) await new Promise(r=>setTimeout(r,5));
  assert.ok(doc.querySelector('#accountForm')); assert.equal(doc.querySelector('#xpCount').textContent,'10');
  await new Promise(r=>setTimeout(r,20)); // allow the logout request and its feedback to settle
});

test('guest practice held only in memory survives sign-in, explicit import, and sign-out in the same tab', async t => {
  const id = 'a1000000-0000-4000-8000-000000000002', rows = new Map();
  const res = (status, data) => ({ ok:status >= 200 && status < 300, status, text:async () => data == null ? '' : JSON.stringify(data) });
  const fetch = async (url, options = {}) => {
    const path = new URL(url);
    if (path.pathname.endsWith('/token')) return res(200, { access_token:'test-token', refresh_token:'test-refresh', expires_in:3600, user:{ id, email:'learner@example.test' } });
    if (path.pathname.endsWith('/logout')) return res(204, null);
    if (options.method === 'POST') { for (const row of JSON.parse(options.body)) if (!rows.has(row.event_id)) rows.set(row.event_id, row); return res(201, null); }
    return res(200, [...rows.values()].sort((a,b) => a.event_id.localeCompare(b.event_id)));
  };
  const dom = await openDemo(t, { blockedStorage:true, setupFetch:fetch });
  const doc = dom.window.document;
  click(dom, '#sideNav [data-view="practice"]'); click(dom, '.option:nth-child(2)'); click(dom, '.quiz-actions .btn-primary');
  assert.equal(doc.querySelector('#xpCount').textContent, '10');
  click(dom, '#sideNav [data-view="account"]');
  assert.match(doc.querySelector('.account-benefits').textContent, /1 jawaban/);
  doc.querySelector('#accountEmail').value = 'learner@example.test'; doc.querySelector('#accountPassword').value = 'test-password';
  doc.querySelector('#accountForm').dispatchEvent(new dom.window.Event('submit', { bubbles:true, cancelable:true }));
  for (let i = 0; i < 30 && !doc.querySelector('.account-benefits button:not([disabled])'); i++) await new Promise(r => setTimeout(r, 5));
  assert.match(doc.querySelector('.account-benefits').textContent, /1 jawaban/);
  assert.equal(rows.size, 0, 'guest history is not silently imported');
  click(dom, '#sideNav [data-view="practice"]');
  assert.equal(doc.querySelector('.quiz-card .option:nth-child(2)').disabled, false, 'a guest answer is not shown as the account answer');
  click(dom, '#sideNav [data-view="account"]'); click(dom, '.account-benefits button');
  for (let i = 0; i < 30 && rows.size === 0; i++) await new Promise(r => setTimeout(r, 5));
  assert.equal(rows.size, 1);
  assert.equal([...rows.values()][0].payload.questions['math-quadratic'].correct, 1);
  click(dom, '.account-actions .btn-outline');
  for (let i = 0; i < 30 && !doc.querySelector('#accountForm'); i++) await new Promise(r => setTimeout(r, 5));
  assert.equal(doc.querySelector('#xpCount').textContent, '10', 'guest progress returns after logout');
  await new Promise(r => setTimeout(r, 20));
});

test('new detailed linear derivation uses its authored Indonesian TTS and keeps both methods visible', async t => {
  const synth=fakeSpeech(); const dom=await openDemo(t,{setupSpeech:window=>synth.install(window)});
  click(dom,'#sideNav [data-view="sma"]');
  const form=dom.window.document.querySelector('.bank-search'); form.elements.query.value='Jika 2x + 2 = 8';
  form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
  const card=dom.window.document.querySelector('.bank-question'); assert.ok(card);
  card.querySelector('summary').click();
  const comparison=card.querySelector('.comparison'); assert.equal(comparison.querySelectorAll('.compare-panel').length,2);
  assert.match(comparison.querySelector('.compare-derivation').textContent,/langkah demi langkah/i);
  speechButton(comparison,'play').click();
  assert.match(synth.utterances[0].text,/Kurangi b dari kedua ruas/i);
  synth.utterances[0].onstart(); synth.utterances[0].onend();
  assert.match(synth.utterances[1].text,/Bagi kedua ruas dengan a yang tidak nol/i);
});

function sendNara(dom, text) {
  const input = dom.window.document.querySelector('#chatInput');
  input.value = text;
  input.focus();
  dom.window.document.querySelector('#chatForm').dispatchEvent(new dom.window.Event('submit', { bubbles:true, cancelable:true }));
}
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('brand and Nara portraits render with the selected owl and accessible labels', async t => {
  const dom = await openDemo(t), doc = dom.window.document;
  for (const cls of ['brandmark', 'topbar-mark']) {
    const image = doc.querySelector(`.${cls}`);
    assert.equal(image.getAttribute('src'), 'assets/icons/icon-96.png');
    assert.equal(image.alt, '', 'adjacent CerdasKu AI text names the brand');
  }
  for (const cls of ['coach-avatar', 'tutor-avatar']) {
    const image = doc.querySelector(`.${cls}`);
    assert.equal(image.getAttribute('src'), 'assets/nara-tutor.jpg');
    assert.equal(image.alt, '', 'adjacent Nara text names the avatar');
  }
  click(dom, '#sideNav [data-view="tutor"]');
  const portrait = doc.querySelector('.nara-hero-image');
  assert.equal(portrait.getAttribute('src'), 'assets/nara-tutor.jpg');
  assert.equal(portrait.alt, 'Nara, burung hantu tutor dengan buku');
  assert.equal(portrait.width, portrait.height);
  assert.equal(dom.window.getComputedStyle(portrait).borderRadius, '50%');
  assert.equal(dom.window.getComputedStyle(doc.querySelector('.nara-avatar')).borderRadius, '50%');
});

test('Nara adapts local explanations to a reversible preference and remembers only on this device', async t => {
  const dom = await openDemo(t);
  click(dom, '.subject:nth-child(2)');
  clickButton(dom, 'Tanya AI Tutor');
  assert.ok(dom.window.document.querySelector('.nara-hero-image'));
  click(dom, '[data-nara-format="bertahap"]');
  clickButton(dom, 'Jelaskan soal ini');
  let answer = [...dom.window.document.querySelectorAll('#chatMessages .msg.ai')].at(-1).textContent;
  assert.match(answer, /1\. Dari keadaan diam/);
  assert.match(answer, /3 s/);
  click(dom, '[data-nara-format="latihan"]');
  clickButton(dom, 'Jelaskan soal ini');
  answer = [...dom.window.document.querySelectorAll('#chatMessages .msg.ai')].at(-1).textContent;
  assert.match(answer, /Sebelum melihat seluruh jawaban/);
  assert.doesNotMatch(answer, /persamaan kuadrat/);
  sendNara(dom, 'Saya mau analogi');
  assert.equal(dom.window.document.activeElement.id, 'chatInput', 'keyboard focus returns to the composer');
  assert.equal(dom.window.document.querySelector('[data-nara-format="analogi"]').getAttribute('aria-pressed'), 'true');
  assert.match(dom.window.document.querySelector('.nara-preference-note').textContent, /permintaanmu/);
  click(dom, '#naraPersonalize');
  sendNara(dom, 'Saya ingin latihan');
  assert.equal(dom.window.document.querySelector('[data-nara-format="analogi"]').getAttribute('aria-pressed'), 'true');
  const key = 'cerdasku-nara-v1:guest';
  const saved = dom.window.localStorage.getItem(key);
  const again = await openDemo(t, { saved:{[key]:saved} });
  click(again, '#sideNav [data-view="tutor"]');
  assert.match(again.window.document.querySelector('#chatMessages').textContent, /Saya mau analogi/);
  assert.equal(again.window.document.querySelector('[data-nara-format="analogi"]').getAttribute('aria-pressed'), 'true');
  assert.equal(again.window.document.querySelector('#naraOnline').checked, false);
  click(again, '#naraForget');
  assert.equal(again.window.localStorage.getItem(key), null);
  assert.doesNotMatch(again.window.document.querySelector('#chatMessages').textContent, /Saya mau analogi/);
  assert.equal(again.window.document.querySelector('[data-nara-format="campuran"]').getAttribute('aria-pressed'), 'true');
});

test('Nara gives honest local progress and literacy guidance, and deletion warns when storage is unavailable', async t => {
  const dom = await openDemo(t, { blockedStorage:true });
  click(dom, '#sideNav [data-view="tutor"]');
  assert.match(dom.window.document.querySelector('.nara-memory').textContent, /tab ini/);
  clickButton(dom, 'Lihat progres');
  assert.match(dom.window.document.querySelector('#chatMessages').textContent, /Belum ada percobaan/);
  clickButton(dom, 'Cek literasi');
  assert.match(dom.window.document.querySelector('#chatMessages').textContent, /belum dapat melakukan riset internet/);
  click(dom, '#naraForget');
  assert.match(dom.window.document.querySelector('#toast').textContent, /mungkin belum terhapus/);
});

test('Nara voice selection is opt-in, handles new Indonesian voices, and stops on navigation', async t => {
  const synth = fakeSpeech([{ lang:'en-US', name:'English', localService:true }]);
  const dom = await openDemo(t, { setupSpeech: window => synth.install(window) });
  Object.defineProperty(dom.window.document, 'hidden', { value:false, configurable:true });
  click(dom, '#sideNav [data-view="tutor"]');
  assert.equal(dom.window.document.querySelector('#naraVoiceToggle').checked, false);
  assert.equal(dom.window.document.querySelector('#naraVoicePreview').disabled, true);
  assert.match(dom.window.document.querySelector('#tutorVoiceStatus').textContent, /Belum ada suara Indonesia/);
  synth.voices.push({ lang:'id-ID', name:'Suara lokal', voiceURI:'local-id', localService:true },
    { lang:'id-ID', name:'Suara daring', voiceURI:'cloud-id', localService:false });
  synth.voicesChanged();
  assert.equal(dom.window.document.querySelector('#naraVoicePreview').disabled, false);
  let select = dom.window.document.querySelector('#naraVoice');
  select.value = 'cloud-id'; select.dispatchEvent(new dom.window.Event('change', {bubbles:true}));
  click(dom, '#naraVoicePreview');
  assert.equal(synth.utterances.at(-1).voice.voiceURI, 'cloud-id');
  synth.utterances.at(-1).onstart();
  assert.match(dom.window.document.querySelector('#tutorVoiceStatus').textContent, /sedang berbicara/);
  click(dom, '#naraVoiceToggle');
  sendNara(dom, 'Jelaskan persamaan kuadrat dengan sederhana');
  assert.match(synth.utterances.at(-1).text, /x²/);
  assert.equal(synth.utterances.at(-1).voice.voiceURI, 'cloud-id');
  synth.voices = synth.voices.filter(voice => voice.voiceURI !== 'cloud-id');
  synth.voicesChanged();
  assert.match(dom.window.document.querySelector('#tutorVoiceStatus').textContent, /tidak lagi tersedia/);
  const utteranceCount = synth.utterances.length;
  click(dom, '#naraVoicePreview');
  assert.equal(synth.utterances.length, utteranceCount, 'an unavailable selection is not silently replaced');
  select = dom.window.document.querySelector('#naraVoice');
  select.value = ''; select.dispatchEvent(new dom.window.Event('change', {bubbles:true}));
  click(dom, '#naraVoicePreview');
  assert.equal(synth.utterances.at(-1).voice.voiceURI, 'local-id');
  const before = synth.cancels;
  click(dom, '#sideNav [data-view="home"]');
  assert.ok(synth.cancels > before);
  const count = synth.utterances.length;
  synth.utterances.at(-1).onend();
  assert.equal(synth.utterances.length, count, 'stale callbacks do not restart speech');
});

test('online AI requires an account and explicit opt-in, then sends a limited same-origin request', async t => {
  const guest = await openDemo(t, {setupFetch: () => { throw new Error('guest must not contact AI'); }});
  click(guest, '#sideNav [data-view="tutor"]');
  click(guest, '#naraOnline');
  assert.equal(guest.window.document.querySelector('#naraOnline').checked, false);
  assert.match(guest.window.document.querySelector('#toast').textContent, /Masuk akun/);

  const id = '11111111-1111-4111-8111-111111111111';
  const session = JSON.stringify({access_token:'sample-access', refresh_token:'sample-refresh', expires_at:timestamp(2026,12,5)/1000+3600, project_url:'https://fjofliedfngkipqotbhn.supabase.co', user:{id,email:'test@example.test'}});
  const requests = [];
  const fetcher = async (url, options = {}) => {
    if (url === '/api/tutor') {
      requests.push({url, options});
      return {ok:true, json:async () => ({answer:'Jawaban <img src=x>', model_used:true, agents:['tutor','research','fake'], sources:['<sumber>']})};
    }
    return {ok:true, status:200, text:async () => '[]'};
  };
  const dom = await openDemo(t, {sessionSaved:{'cerdasku-account-session-v1':session}, setupFetch:fetcher});
  click(dom, '#sideNav [data-view="tutor"]');
  dom.window.confirm = () => false;
  click(dom, '#naraOnline');
  assert.equal(dom.window.document.querySelector('#naraOnline').checked, false);
  dom.window.confirm = () => true;
  click(dom, '#naraOnline');
  sendNara(dom, 'Tolong riset persamaan');
  for (let i=0; i<10 && !dom.window.document.querySelector('#chatMessages').textContent.includes('Jawaban <img'); i++) await tick();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/api/tutor');
  assert.equal(requests[0].options.headers.Authorization, 'Bearer sample-access');
  assert.equal(requests[0].options.credentials, 'omit');
  assert.equal(requests[0].options.redirect, 'error');
  const body = JSON.parse(requests[0].options.body);
  assert.deepEqual(Object.keys(body).sort(), ['active_question','history','practice','preference','question'].sort());
  assert.equal(body.question, 'Tolong riset persamaan');
  assert.equal(requests[0].options.body.includes('sample-refresh'), false);
  const messages = dom.window.document.querySelector('#chatMessages');
  assert.equal(messages.querySelector('img'), null);
  assert.match(messages.textContent, /AI generatif.*research/);
  assert.match(messages.textContent, /<sumber>/);
  assert.doesNotMatch(messages.textContent, /fake/);
});

test('an in-flight AI answer cannot leak after sign-out switches the Nara memory scope', async t => {
  const id = '11111111-1111-4111-8111-111111111111';
  const session = JSON.stringify({access_token:'sample-access', refresh_token:'sample-refresh', expires_at:timestamp(2026,12,5)/1000+3600, project_url:'https://fjofliedfngkipqotbhn.supabase.co', user:{id,email:'test@example.test'}});
  let release, entered;
  const started = new Promise(resolve => {entered = resolve;});
  const pending = new Promise(resolve => {release = resolve;});
  const fetcher = async (url) => {
    if (url === '/api/tutor') { entered(); await pending; return {ok:true, json:async () => ({answer:'Jawaban rahasia akun A', model_used:true})}; }
    return {ok:true, status:200, text:async () => url.includes('/logout') ? '' : '[]'};
  };
  const dom = await openDemo(t, {sessionSaved:{'cerdasku-account-session-v1':session}, setupFetch:fetcher});
  click(dom, '#sideNav [data-view="tutor"]');
  click(dom, '#naraOnline');
  sendNara(dom, 'Pesan pribadi akun A');
  await started;
  await dom.window.signOutAccount();
  const text = () => dom.window.document.querySelector('#chatMessages').textContent;
  assert.doesNotMatch(text(), /pribadi akun A/);
  assert.equal(dom.window.document.querySelector('#naraOnline').checked, false);
  release(); await tick(); await tick();
  assert.doesNotMatch(text(), /rahasia akun A|pribadi akun A/);
  assert.match(dom.window.localStorage.getItem(`cerdasku-nara-v1:account:${id}`), /Pesan pribadi akun A/);
});

test('OSN lesson opens concepts, specific practice, progress, strategy TTS and return navigation', async t => {
  const synth = fakeSpeech();
  const dom = await openDemo(t, { setupSpeech: window => synth.install(window) });
  const doc = dom.window.document;
  click(dom, '#sideNav [data-view="osn"]');
  click(dom, '[data-material-id="osn-materi-geometri"]');
  assert.equal(doc.activeElement.id, 'lessonHeading');
  assert.match(doc.querySelector('#view h1').textContent, /Geometri/);
  assert.match(doc.querySelector('.lesson-content').textContent, /Sudut pada lingkaran.*Kesebangunan.*CONTOH DIBAHAS/s);
  assert.match(doc.querySelector('.lesson-content').textContent, /12 cm²/);
  assert.match(doc.querySelector('.bank-source').textContent, /Materi orisinal.*Draf.*belum ditinjau/);
  const material = dom.window.CerdasKuExamBank.materials.find(m => m.id === 'osn-materi-geometri');
  const shown = [...doc.querySelectorAll('.bank-question')].map(card => card.querySelector('[data-question-id]').dataset.questionId);
  assert.deepEqual(shown, [...material.practiceIds]);
  for (const card of doc.querySelectorAll('.bank-question')) {
    assert.equal(card.querySelector('.bank-detail').open, false, 'key is hidden until explicitly requested or checked');
    assert.equal(card.querySelector('[data-bank-action="check"]').disabled, true);
    assert.equal(card.querySelector('.bank-answer[role="status"]'), null);
  }
  click(dom, '.lesson-strategy summary');
  let strategy = doc.querySelector('.lesson-strategy');
  assert.equal(strategy.open, true);
  const comparison = comparisonFor(dom, 'osn-materi-geometri');
  assert.match(comparison.querySelector('.compare-derivation').textContent, /Ringkasan/);
  speechButton(comparison, 'play').click();
  assert.match(synth.utterances.at(-1).text, /busur yang sama/);
  const question = dom.window.CerdasKuExamBank.questions.find(q => q.id === shown[0]);
  const option = question.answer.charCodeAt(0)-65;
  click(dom, `[data-bank-action="select"][data-question-id="${question.id}"][data-option="${option}"]`);
  strategy = doc.querySelector('.lesson-strategy');
  assert.equal(strategy.open, true, 'open strategy stays open on a question render');
  assert.ok(synth.cancels > 0, 'active speech stops before re-rendering');
  click(dom, `[data-bank-action="check"][data-question-id="${question.id}"]`);
  assert.equal(savedProgress(dom).questions[question.id].attempts, 1);
  assert.equal(savedProgress(dom).questions[question.id].correct, 1);
  const checked = doc.querySelector(`[data-bank-action="retry"][data-question-id="${question.id}"]`).closest('.bank-question');
  assert.equal(checked.querySelector('.bank-detail').open, true);
  assert.match(checked.querySelector('[role="status"]').textContent, /Tepat!.*Kunci:/);
  click(dom, `[data-bank-action="retry"][data-question-id="${question.id}"]`);
  const retry = doc.querySelector(`[data-bank-action="check"][data-question-id="${question.id}"]`).closest('.bank-question');
  assert.equal(retry.querySelector('.bank-detail').open, false, 'retry closes a previously revealed key');
  assert.equal(retry.querySelector('.bank-answer[role="status"]'), null);
  click(dom, `[data-bank-action="trick"][data-question-id="${question.id}"]`);
  assert.match(doc.querySelector('#view').textContent, /Sudut pusat AOB/);
  clickButton(dom, 'Kembali ke soal');
  assert.match(doc.querySelector('#view h1').textContent, /Geometri/);
  click(dom, `[data-bank-action="tutor"][data-question-id="${question.id}"]`);
  assert.match(doc.querySelector('#view').textContent, /Sudut pusat AOB/);
  click(dom, '#sideNav [data-view="osn"]');
  assert.match(doc.querySelector('#view h1').textContent, /Geometri/);
  click(dom, '[data-bank-action="materials"]');
  assert.equal(doc.activeElement.dataset.materialId, 'osn-materi-geometri');
  assert.equal(doc.querySelector('#lessonHeading'), null);
});

test('PTN filters separate seven current subtests from general mapel and show a distinct historic map', async t => {
  const dom = await openDemo(t);
  const doc = dom.window.document;
  click(dom, '#sideNav [data-view="ptn"]');
  assert.equal(doc.querySelectorAll('.syllabus-map').length, 2);
  assert.match(doc.querySelectorAll('.syllabus-map')[0].textContent, /UTBK-SNBT 2026/);
  assert.match(doc.querySelectorAll('.syllabus-map')[1].textContent, /UMPTN historis.*2001/s);
  assert.match(doc.querySelectorAll('.syllabus-map')[1].textContent, /bukan arsip UMPTN/);
  click(dom, '.syllabus-map summary');
  const track = doc.querySelector('[data-bank-filter="track"]');
  track.value = 'snbt'; track.dispatchEvent(new dom.window.Event('change', {bubbles:true}));
  assert.equal(doc.activeElement.dataset.bankFilter, 'track');
  assert.equal(doc.querySelector('.syllabus-map').open, true, 'open curriculum remains open when filters change');
  assert.match(doc.querySelector('#bankQuestions').textContent, /64 soal/);
  assert.match(doc.querySelector('#bankMaterials').textContent, /50 materi/);
  assert.equal([...doc.querySelector('[data-bank-filter="subject"]').options].some(o => o.value === 'Fisika'), false);
  assert.equal([...doc.querySelector('[data-bank-filter="subject"]').options].some(o => o.value === 'Penalaran Umum'), true);
  assert.match(doc.querySelector('.filter-note').textContent, /tahun dan status hanya untuk soal/);
  click(dom, '[data-material-id="snbt-materi-pu"]');
  assert.equal(doc.querySelectorAll('.bank-question').length, 3);
  assert.match(doc.querySelector('.lesson-references').textContent, /SNPMB/);
  assert.ok(doc.querySelector('.lesson-references a[href="https://snpmb.id/fr/"]'));
  click(dom, '[data-bank-action="materials"]');
  const mapel = doc.querySelector('[data-bank-filter="track"]');
  mapel.value = 'mapel'; mapel.dispatchEvent(new dom.window.Event('change', {bubbles:true}));
  assert.match(doc.querySelector('#bankQuestions').textContent, /93 soal/);
  assert.match(doc.querySelector('#bankMaterials').textContent, /0 materi/);
  assert.equal([...doc.querySelector('[data-bank-filter="subject"]').options].some(o => o.value === 'Penalaran Umum'), false);
  assert.match(doc.querySelector('.bank-question').textContent, /bukan subtes SNBT 2026/);
});

test('class grade filters and lesson search lead to the right material and practice', async t => {
  const dom = await openDemo(t);
  const doc = dom.window.document;
  click(dom, '#sideNav [data-view="sma"]');
  for (const [grade, id, phrase] of [['X','kelas-x-materi-linear',/Persamaan linear/], ['XI','kelas-xi-materi-fungsi',/Komposisi fungsi/], ['XII','kelas-xii-materi-turunan',/Turunan polinom/]]) {
    const filter = doc.querySelector('[data-bank-filter="grade"]'); filter.value = grade; filter.dispatchEvent(new dom.window.Event('change',{bubbles:true}));
    assert.match(doc.querySelector('#bankMaterials').textContent, /1 materi/);
    assert.ok(doc.querySelector(`[data-material-id="${id}"]`));
    click(dom, `[data-material-id="${id}"]`);
    assert.match(doc.querySelector('#view h1').textContent, phrase);
    assert.equal(doc.querySelectorAll('.bank-question').length, 2);
    assert.ok([...doc.querySelectorAll('.bank-question .bank-meta')].every(el => el.textContent.includes(`Kelas ${grade}`)));
    assert.ok(doc.querySelector('.lesson-references a[href^="https://openstax.org/"]'));
    click(dom, '[data-bank-action="materials"]');
  }
  click(dom, '.bank-clear');
  const search = doc.querySelector('.bank-search');
  search.elements.query.value = 'kemiringan garis singgung';
  search.dispatchEvent(new dom.window.Event('submit', { bubbles:true, cancelable:true }));
  assert.ok(doc.querySelector('[data-material-id="kelas-xii-materi-turunan"]'), 'search includes lesson content');
});

test('lesson markup and reference URLs are escaped and unrelated links are not shown', async t => {
  const dom = await openDemo(t);
  const doc = dom.window.document;
  const bank = dom.window.CerdasKuExamBank;
  const m = bank.materials.find(item => item.id === 'kelas-x-materi-linear');
  m.lesson.sections[0].paragraphs[0] = '<img src=x onerror=alert(1)>';
  m.practiceIds.push('snbt-pk-aljabar', 'missing-question', m.practiceIds[0]);
  const ref = bank.references.find(r => r.id === m.references[0]);
  ref.url = 'javascript:alert(1)';
  ref.title = '<img src=x onerror=alert(2)>';
  click(dom, '#sideNav [data-view="sma"]');
  click(dom, `[data-material-id="${m.id}"]`);
  assert.equal(doc.querySelectorAll('.bank-question').length, 2);
  assert.equal(doc.querySelector('.lesson-content img'), null);
  assert.match(doc.querySelector('.lesson-content').textContent, /<img src=x onerror=alert\(1\)>/);
  assert.equal(doc.querySelector('.lesson-references img'), null);
  assert.equal(doc.querySelector('.lesson-references a'), null);
  assert.match(doc.querySelector('.lesson-references').textContent, /<img src=x onerror=alert\(2\)>/);
});

test('English literacy comparison narrates Indonesian explanations and translated keys in lesson, trick, and review', async t => {
  const synth = fakeSpeech();
  const dom = await openDemo(t, { setupSpeech: window => synth.install(window) });
  const doc = dom.window.document;
  click(dom, '#sideNav [data-view="ptn"]');
  click(dom, '[data-material-id="snbt-materi-lbe"]');
  const ids = ['snbt-lbe-main', 'snbt-lbe-reference', 'snbt-lbe-inference'];
  const checkSpeech = id => {
    const question = dom.window.CerdasKuExamBank.questions.find(q => q.id === id);
    const el = comparisonFor(dom, id);
    assert.ok(el.querySelector('.compare-answer').textContent.startsWith(question.answer + '.'));
    assert.ok(el.querySelector('.compare-answer').textContent.includes(question.options[question.answer.charCodeAt(0)-65]), 'the displayed answer stays English');
    assert.ok(el.querySelector('.compare-tts-transcript').textContent.includes(question.answerSpeech));
    speechButton(el, 'play').click();
    let current = synth.utterances.at(-1);
    assert.equal(current.text, question.comparison[0].speech);
    assert.equal(current.lang, 'id-ID');
    current.onstart(); current.onend();
    current = synth.utterances.at(-1);
    assert.ok(current.text.includes(question.conditionSpeech));
    assert.ok(current.text.includes(question.answerSpeech));
    assert.doesNotMatch(current.text, /Saturday hours|The new filter|Nina prepared/);
    current.onstart(); current.onend();
  };
  for (const id of ids) checkSpeech(id);
  click(dom, '[data-bank-action="trick"][data-question-id="snbt-lbe-main"]');
  checkSpeech('snbt-lbe-main');
  clickButton(dom, 'Kembali ke soal');
  assert.equal(doc.querySelector('#lessonHeading').textContent.includes('English literacy'), true);

  const progress = P.recordAttempt(P.empty(), 'snbt-lbe-reference', false, '2026-12-05').progress;
  const reviewSynth = fakeSpeech();
  const review = await openDemo(t, {
    setupSpeech: window => reviewSynth.install(window),
    saved: { [P.STORAGE_KEY]: JSON.stringify(progress) }, now: timestamp(2026, 12, 6),
  });
  clickButton(review, 'Mulai pengulangan');
  click(review, '.option:nth-child(1)');
  click(review, '.quiz-actions .btn-primary');
  const comparison = comparisonFor(review, 'snbt-lbe-reference');
  speechButton(comparison, 'play').click();
  reviewSynth.utterances.at(-1).onend();
  assert.match(reviewSynth.utterances.at(-1).text, /B, penyaring baru/);
});

test('opening and returning from a lesson scrolls the actionable controls clear of fixed navigation', async t => {
  const dom = await openDemo(t);
  const doc = dom.window.document;
  const scrolls = [];
  dom.window.Element.prototype.scrollIntoView = function(options) { scrolls.push({ element:this, options }); };
  click(dom, '#sideNav [data-view="osn"]');
  click(dom, '[data-material-id="osn-materi-geometri"]');
  const back = doc.querySelector('.lesson-back');
  assert.equal(scrolls.at(-1).element, back);
  assert.equal(scrolls.at(-1).options.block, 'start');
  assert.equal(doc.activeElement.id, 'lessonHeading');
  assert.equal(dom.window.getComputedStyle(back).getPropertyValue('scroll-margin-top'), '90px');
  click(dom, '.lesson-back');
  const opener = doc.querySelector('[data-material-id="osn-materi-geometri"]');
  assert.equal(scrolls.at(-1).element, opener);
  assert.equal(scrolls.at(-1).options.block, 'nearest');
  assert.equal(doc.activeElement, opener);
  assert.equal(dom.window.getComputedStyle(opener).getPropertyValue('scroll-margin-top'), '90px');
  assert.match(dom.window.getComputedStyle(opener).getPropertyValue('scroll-margin-bottom'), /90px.*safe-area-inset-bottom/);
});

test('logout with local deletion confirms scope, clears only this account, and leaves the cloud untouched', async t => {
  const id = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
  const eventId = '33333333-3333-4333-8333-333333333333';
  const event = userId => JSON.stringify({ synced:true, row:{user_id:userId,event_id:eventId,kind:'attempt',
    question_id:'math-quadratic',correct:true,day:'2026-12-05',occurred_at:'2026-12-05T10:00:00.000Z',payload:null} });
  const nara = text => JSON.stringify({version:1,messages:[{role:'user',text}]});
  const key = userId => `cerdasku-account-event-v1:${userId}:${eventId}`;
  const saved = {
    [P.STORAGE_KEY]:JSON.stringify(P.empty()), [key(id)]:event(id), [key(other)]:event(other),
    [`cerdasku-nara-v1:account:${id}`]:nara('Account A'), [`cerdasku-nara-v1:account:${other}`]:nara('Account B'),
    'cerdasku-nara-v1:guest':nara('Guest'), unrelated:'keep',
  };
  const session = JSON.stringify({access_token:'access',refresh_token:'refresh',expires_at:timestamp(2026,12,5)/1000+3600,
    project_url:'https://fjofliedfngkipqotbhn.supabase.co', user:{id,email:'test@example.test'}});
  const requests = [];
  const fetcher = async (url, options = {}) => {
    requests.push({url,method:options.method});
    return {ok:true,status:200,text:async () => url.includes('/logout') ? '' : '[]'};
  };
  const dom = await openDemo(t, {saved, sessionSaved:{'cerdasku-account-session-v1':session}, setupFetch:fetcher});
  const doc = dom.window.document;
  click(dom, '#sideNav [data-view="account"]');
  for (let i=0;i<20 && doc.querySelector('.account-actions .btn-primary')?.disabled;i++) await new Promise(r=>setTimeout(r,5));
  let warning = '';
  dom.window.confirm = message => { warning = message; return false; };
  click(dom, '[data-action="sign-out-clear"]');
  assert.match(warning, /akan hilang jika belum terkirim/);
  assert.match(warning, /cloud.*tidak dihapus/);
  assert.ok(doc.querySelector('[data-action="sign-out-clear"]'), 'cancel keeps the session');
  dom.window.confirm = () => true;
  click(dom, '[data-action="sign-out-clear"]');
  for (let i=0;i<20 && !doc.querySelector('#accountForm');i++) await new Promise(r=>setTimeout(r,5));
  assert.equal(dom.window.localStorage.getItem(key(id)), null);
  assert.equal(dom.window.localStorage.getItem(`cerdasku-nara-v1:account:${id}`), null);
  assert.ok(dom.window.localStorage.getItem(key(other)));
  assert.ok(dom.window.localStorage.getItem(`cerdasku-nara-v1:account:${other}`));
  assert.ok(dom.window.localStorage.getItem('cerdasku-nara-v1:guest'));
  assert.ok(dom.window.localStorage.getItem(P.STORAGE_KEY));
  assert.equal(dom.window.localStorage.getItem('unrelated'), 'keep');
  assert.equal(dom.window.sessionStorage.getItem('cerdasku-account-session-v1'), null);
  assert.ok(requests.some(r => r.url.includes('/logout')));
  assert.ok(requests.every(r => r.method !== 'DELETE'), 'this is not cloud account deletion');
  await new Promise(r => setTimeout(r, 20));
});

test('literacy sample cards open real summaries and preserve expanded state on a rerender', async t => {
  const dom = await openDemo(t);
  click(dom, '#sideNav [data-view="literacy"]');
  const summary = dom.window.document.querySelector('[data-preserve-open="literacy-strategy"] summary');
  assert.ok(summary);
  summary.click();
  assert.equal(summary.parentElement.open, true);
  assert.match(summary.parentElement.textContent, /Catat satu bagian/);
  dom.window.render();
  const restored = dom.window.document.querySelector('[data-preserve-open="literacy-strategy"]');
  assert.equal(restored.open, true);
  assert.match(restored.textContent, /belum ditinjau guru/i);
});

test('reading library is paginated, searchable and its own practice records progress', async t => {
  const dom = await openDemo(t);
  const doc = dom.window.document;
  click(dom, '#sideNav [data-view="literacy"]');
  assert.match(doc.querySelector('#bankMaterials').textContent, /50 bacaan/);
  assert.equal(doc.querySelectorAll('.material-card').length, 12);
  assert.match(doc.querySelector('[aria-label="Halaman materi"]').textContent, /Materi 1 dari 5/);
  click(dom, '[aria-label="Halaman materi"] button:last-child');
  assert.match(doc.querySelector('[aria-label="Halaman materi"]').textContent, /Materi 2 dari 5/);
  assert.equal(doc.activeElement.id, 'bankMaterials');
  const search = doc.querySelector('.bank-search');
  search.elements.query.value = 'Menjaga akun dengan kata sandi unik';
  search.dispatchEvent(new dom.window.Event('submit', { bubbles:true, cancelable:true }));
  assert.match(doc.querySelector('#bankMaterials').textContent, /1 bacaan/);
  assert.ok(doc.querySelector('[data-material-id="bacaan-materi-kata-sandi"]'));
  click(dom, '[data-material-id="bacaan-materi-kata-sandi"]');
  assert.match(doc.querySelector('#lessonHeading').textContent, /kata sandi unik/);
  assert.match(doc.querySelector('.lesson-content').textContent, /verifikasi tambahan/);
  assert.match(doc.querySelector('.bank-source').textContent, /Draf.*belum ditinjau guru/);
  const id = 'bacaan-soal-kata-sandi';
  const question = dom.window.CerdasKuExamBank.questions.find(q => q.id === id);
  click(dom, `[data-bank-action="select"][data-question-id="${id}"][data-option="${question.answer.charCodeAt(0)-65}"]`);
  click(dom, `[data-bank-action="check"][data-question-id="${id}"]`);
  assert.match(doc.querySelector('.bank-answer').textContent, /Tepat!/);
  assert.equal(savedProgress(dom).questions[id].correct, 1);
  click(dom, `[data-bank-action="trick"][data-question-id="${id}"]`);
  assert.match(doc.querySelector('#view').textContent, /kata sandi berbeda/i);
  clickButton(dom, 'Kembali ke soal');
  assert.match(doc.querySelector('#lessonHeading').textContent, /kata sandi unik/);
  click(dom, '[data-bank-action="materials"]');
  assert.equal(doc.activeElement.dataset.materialId, 'bacaan-materi-kata-sandi');
});

test('trick library filters real strategies and opens the matching lesson, with valid return page', async t => {
  const dom = await openDemo(t);
  const doc = dom.window.document;
  click(dom, '#sideNav [data-view="tricks"]');
  assert.match(doc.querySelector('#trickLibrary').textContent, /153 strategi/);
  const select = doc.querySelector('.trick-filter select');
  select.value = 'osn'; select.dispatchEvent(new dom.window.Event('change', {bubbles:true}));
  assert.match(doc.querySelector('#trickLibrary').textContent, /50 strategi/);
  const form = doc.querySelector('.trick-filter');
  form.elements.query.value = 'Paralaks bintang';
  form.dispatchEvent(new dom.window.Event('submit', {bubbles:true,cancelable:true}));
  assert.match(doc.querySelector('#trickLibrary').textContent, /1 strategi/);
  assert.match(doc.querySelector('.trick-library-card').textContent, /Batas:/);
  click(dom, '.trick-library-card button');
  assert.match(doc.querySelector('#lessonHeading').textContent, /Paralaks bintang/);
  assert.match(doc.querySelector('#lessonPractice').textContent, /1 soal terkait/);
  click(dom, '[data-bank-action="materials"]');
  assert.equal(doc.activeElement.dataset.materialId, 'osn-baru-materi-paralaks');
});

test('admin links are visible in desktop and mobile navigation and target the same-origin Studio', async t => {
  const dom = await openDemo(t);
  const doc = dom.window.document;
  const links = [doc.querySelector('.admin-nav-link'), doc.querySelector('.admin-mobile-link')];
  for (const link of links) {
    assert.ok(link);
    assert.equal(link.href, 'https://cerdasku.test/studio/');
    assert.match(link.textContent, /Studio admin/);
  }
  click(dom, '#sideNav [data-view="literacy"]');
  assert.equal(doc.querySelector('#studioMaterials a.studio-link').getAttribute('href'), '/studio/');
  assert.match(doc.querySelector('#studioMaterials').textContent, /terpisah dari katalog contoh/i);
});

test('account controls reveal passwords and offer recovery or confirmation resend without exposing account existence', async t => {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({url, method:options.method, body:JSON.parse(options.body), redirect:options.redirect});
    return {ok:true,status:200,text:async ()=>'{}'};
  };
  const dom = await openDemo(t,{setupFetch:fetcher}), doc = dom.window.document;
  click(dom,'#sideNav [data-view="account"]');
  const password = doc.querySelector('#accountPassword');
  password.value='example-pass';
  const toggle = click(dom,'.password-toggle');
  assert.equal(password.type,'text'); assert.equal(toggle.getAttribute('aria-pressed'),'true');
  assert.equal(toggle.getAttribute('aria-label'),'Sembunyikan kata sandi');
  toggle.click(); assert.equal(password.type,'password');
  doc.querySelector('#accountEmail').value='learner@example.test';
  clickButton(dom,'Lupa kata sandi?');
  assert.equal(doc.querySelector('#accountPassword'), null);
  assert.equal(doc.querySelector('#accountEmail').value,'learner@example.test');
  doc.querySelector('#accountForm').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
  for (let i=0;i<30 && !doc.querySelector('#accountStatus').textContent.includes('Jika email terdaftar');i++) await new Promise(r=>setTimeout(r,5));
  assert.match(doc.querySelector('#accountStatus').textContent,/Jika email terdaftar/);
  assert.deepEqual(calls[0].body,{email:'learner@example.test'});
  assert.ok(calls[0].url.endsWith('/auth/v1/recover')); assert.equal(calls[0].redirect,'error');
  clickButton(dom,'Kembali ke masuk'); clickButton(dom,'Kirim ulang email verifikasi');
  doc.querySelector('#accountForm').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
  for (let i=0;i<30 && calls.length<2;i++) await new Promise(r=>setTimeout(r,5));
  assert.deepEqual(calls[1].body,{type:'signup',email:'learner@example.test'});
  assert.ok(calls[1].url.endsWith('/auth/v1/resend'));
  assert.equal(dom.window.sessionStorage.getItem('cerdasku-account-session-v1'),null);
});
