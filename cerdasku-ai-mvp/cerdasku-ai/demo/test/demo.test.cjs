const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM, ResourceLoader, VirtualConsole } = require('jsdom');
const P = require('../progress.js');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const scripts = Object.fromEntries(['progress.js', 'exam-bank.js', 'catalog-ui.js'].map(name => [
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

async function openDemo(t, { saved = {}, now = timestamp(2026, 12, 5), blockedStorage = false } = {}) {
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
  clickButton(dom, 'Hapus progres demo');
  assert.equal(dom.window.document.querySelector('#xpCount').textContent, '10');
  dom.window.confirm = () => true;
  clickButton(dom, 'Hapus progres demo');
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
  assert.match(view.textContent, /Arsip soal resmi per tahun belum tersedia/);
  assert.match(view.textContent, /9 soal/);
  assert.match(view.textContent, /Contoh orisinal · bukan soal resmi/);
  assert.equal(dom.window.document.querySelectorAll('#mobileNav button').length, 8);
  click(dom, '.bank-card summary');
  assert.match(view.querySelector('.bank-card').textContent, /Kunci: C\. 29/);
  assert.match(view.querySelector('.bank-card').textContent, /Penyelesaian teori umum/);
  assert.match(view.querySelector('.bank-card').textContent, /Trik penyelesaian cepat/);
  assert.match(view.querySelector('.bank-card').textContent, /Batas berlaku/);
  const subject = dom.window.document.querySelector('select[aria-label="Mata pelajaran"]');
  subject.value = 'Matematika';
  subject.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  view = dom.window.document.querySelector('#view');
  assert.match(view.textContent, /3 soal/);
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
  assert.match(view.textContent, /10 materi/);
  assert.match(view.textContent, /12 soal/);
  const subject = view.querySelector('select[aria-label="Mata pelajaran"]');
  subject.value = 'Biologi';
  subject.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  view = dom.window.document.querySelector('#view');
  assert.match(view.textContent, /1 materi/);
  assert.match(view.textContent, /1 soal/);
  assert.match(view.textContent, /Peluang pada persilangan genetika/);
  assert.match(view.textContent, /3\/16/);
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
  bank.questions[0].source = { kind: 'licensed', exam: 'Tes', year: 1997, name: 'Tes', url: 'javascript:alert(1)', license: 'Tes', rights: 'Tes', review: 'draft' };
  click(dom, '#sideNav [data-view="ptn"]');
  let view = dom.window.document.querySelector('#view');
  assert.equal(view.querySelector('.bank-card img'), null);
  assert.equal(view.querySelector('.bank-card .bank-source a'), null, 'non-HTTPS source links are not rendered');
  assert.match(view.querySelector('.bank-card').textContent, /<img src=x onerror=alert\(1\)>/);
  const form = view.querySelector('.bank-search');
  form.querySelector('input').value = '"><img src=x onerror=alert(2)>';
  form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  view = dom.window.document.querySelector('#view');
  assert.equal(view.querySelector('.bank-filters img'), null);
  assert.match(view.textContent, /Belum ada soal/);
});
