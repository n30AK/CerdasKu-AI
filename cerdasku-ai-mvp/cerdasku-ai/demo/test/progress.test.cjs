const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const P = require('../progress.js');

const ids = ['math', 'physics', 'biology'];
const day = '2026-12-05';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  };
}

test('a new learner starts with zero real activity and no invented accuracy', () => {
  const summary = P.summary(P.empty(), day);
  assert.deepEqual({
    xp: summary.xp, attempts: summary.attempts, correct: summary.correct,
    accuracy: summary.accuracy, streak: summary.streak, weekAttempts: summary.weekAttempts,
  }, { xp: 0, attempts: 0, correct: 0, accuracy: null, streak: 0, weekAttempts: 0 });
  assert.deepEqual(summary.days.map(d => d.date), [
    '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05',
  ]);
});

test('records wrong and right answers, schedules reviews and awards first-correct XP once', () => {
  const initial = P.empty();
  const wrong = P.recordAttempt(initial, 'math', false, day);
  assert.equal(wrong.xpEarned, 0);
  assert.equal(wrong.nextReview, '2026-12-06');
  assert.equal(initial.questions.math, undefined, 'the prior state is not mutated');

  const correct = P.recordAttempt(wrong.progress, 'math', true, '2026-12-06');
  assert.equal(correct.xpEarned, 10);
  assert.equal(correct.nextReview, '2026-12-09');
  const repeat = P.recordAttempt(correct.progress, 'math', true, '2026-12-06');
  assert.equal(repeat.xpEarned, 0);
  const anotherWrong = P.recordAttempt(repeat.progress, 'math', false, '2026-12-06');
  assert.equal(anotherWrong.xpEarned, 0);
  assert.equal(anotherWrong.nextReview, '2026-12-07');
  const summary = P.summary(anotherWrong.progress, '2026-12-06');
  assert.deepEqual({ xp: summary.xp, attempts: summary.attempts, correct: summary.correct, accuracy: summary.accuracy },
    { xp: 10, attempts: 4, correct: 2, accuracy: 50 });
  assert.equal(summary.days.at(-1).attempts, 3);
  assert.equal(summary.streak, 2);
});

test('different questions earn their own XP and accuracy is based on all attempts', () => {
  let state = P.empty();
  state = P.recordAttempt(state, 'math', true, day).progress;
  state = P.recordAttempt(state, 'physics', true, day).progress;
  state = P.recordAttempt(state, 'physics', false, day).progress;
  const result = P.summary(state, day);
  assert.equal(result.xp, 20);
  assert.equal(result.attempts, 3);
  assert.equal(result.accuracy, 67);
});

test('review queue includes overdue and future questions sorted by date and original order', () => {
  let state = P.empty();
  state = P.recordAttempt(state, 'physics', true, '2026-12-04').progress;
  state = P.recordAttempt(state, 'biology', false, '2026-12-04').progress;
  state = P.recordAttempt(state, 'math', false, '2026-12-04').progress;
  assert.deepEqual(P.reviewQueue(state, ids, '2026-12-06'), [
    { id: 'math', index: 0, date: '2026-12-05', due: true },
    { id: 'biology', index: 2, date: '2026-12-05', due: true },
    { id: 'physics', index: 1, date: '2026-12-07', due: false },
  ]);
  assert.throws(() => P.reviewQueue(state, ids, 'not-a-date'));
});

test('calendar math handles leap years, month/year rollover and invalid dates', () => {
  assert.equal(P.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(P.addDays('2028-02-29', 1), '2028-03-01');
  assert.equal(P.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(P.addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(P.parseDate('2026-02-29'), null);
  assert.equal(P.parseDate('2026-13-01'), null);
  assert.equal(P.parseDate('2026-1-01'), null);
  assert.throws(() => P.addDays('2026-02-29', 1));
});

test('dates follow the local timezone, including a DST transition', () => {
  const modulePath = path.resolve(__dirname, '../progress.js');
  const code = `const p=require(${JSON.stringify(modulePath)}); console.log(p.dateKey(new Date('2026-12-05T17:30:00Z')), p.addDays('2026-03-08', 1));`;
  const jakarta = execFileSync(process.execPath, ['-e', code], {
    encoding: 'utf8', env: { ...process.env, TZ: 'Asia/Jakarta' },
  }).trim();
  const newYork = execFileSync(process.execPath, ['-e', code], {
    encoding: 'utf8', env: { ...process.env, TZ: 'America/New_York' },
  }).trim();
  assert.equal(jakarta, '2026-12-06 2026-03-09');
  assert.equal(newYork, '2026-12-05 2026-03-09');
});

test('streak includes today or yesterday and resets after a missed full day', () => {
  let state = P.empty();
  state = P.recordAttempt(state, 'math', false, '2026-12-04').progress;
  state = P.recordAttempt(state, 'math', true, '2026-12-05').progress;
  assert.equal(P.summary(state, '2026-12-05').streak, 2);
  assert.equal(P.summary(state, '2026-12-06').streak, 2);
  assert.equal(P.summary(state, '2026-12-07').streak, 0);
  state = P.recordAttempt(state, 'math', true, '2026-12-07').progress;
  assert.equal(P.summary(state, '2026-12-07').streak, 1);
});

test('legacy correct flags preserve earned XP but do not invent history or schedules', () => {
  const old = JSON.stringify({ xp: 260, streak: 6, correctCount: 8, answered: { 0: true, 1: false, 2: true } });
  const storage = memoryStorage({ [P.LEGACY_KEY]: old });
  const state = P.load(storage, ids);
  const summary = P.summary(state, day);
  assert.equal(state.importedLegacy, true);
  assert.equal(summary.xp, 20);
  assert.equal(summary.attempts, 0);
  assert.equal(summary.accuracy, null);
  assert.deepEqual(P.reviewQueue(state, ids, day), []);
  assert.equal(P.recordAttempt(state, 'math', true, day).xpEarned, 0);
  assert.equal(P.recordAttempt(state, 'physics', true, day).xpEarned, 10);
  assert.ok(storage.getItem(P.STORAGE_KEY), 'migration is persisted');
});

test('v2 takes precedence over legacy data and ignores malformed or unknown records', () => {
  const storage = memoryStorage({
    [P.LEGACY_KEY]: JSON.stringify({ answered: { 0: true } }),
    [P.STORAGE_KEY]: JSON.stringify({
      version: 2,
      questions: {
        math: { attempts: 2, correct: 99, firstCorrect: false, lastAttempt: '2026-12-05', nextReview: '2026-02-30' },
        physics: { attempts: 1, correct: 0, firstCorrect: false, lastAttempt: '2026-12-05', nextReview: '2026-12-04' },
        unknown: { attempts: 1, correct: 1, firstCorrect: true },
      },
      activity: { '2026-12-05': 2, '2026-02-30': 1, '2026-12-06': -1 },
    }),
  });
  const state = P.load(storage, ids);
  assert.deepEqual(Object.keys(state.questions), ['math', 'physics']);
  assert.equal(state.questions.math.correct, 2);
  assert.equal(state.questions.math.firstCorrect, true);
  assert.equal(state.questions.math.nextReview, null);
  assert.equal(state.questions.physics.nextReview, null, 'a review cannot precede its last attempt');
  assert.deepEqual(state.activity, { '2026-12-05': 2 });
  assert.equal(P.summary(state, day).xp, 10);
});

test('invalid JSON, unsupported versions, and blocked browser storage are safe', () => {
  assert.deepEqual(P.load(memoryStorage({ [P.STORAGE_KEY]: '{' }), ids), P.empty());
  assert.deepEqual(P.load(memoryStorage({ [P.STORAGE_KEY]: JSON.stringify({ version: 7 }) }), ids), P.empty());
  assert.deepEqual(P.load(memoryStorage({ [P.LEGACY_KEY]: '{' }), ids), P.empty());
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.deepEqual(P.load(blocked, ids), P.empty());
  assert.equal(P.save(blocked, P.empty()), false);
  assert.equal(P.reset(blocked).saved, false);
  assert.equal(P.save(null, P.empty()), false);
});

test('reset clears only demo progress and prevents legacy migration from restoring it', () => {
  const storage = memoryStorage({
    [P.LEGACY_KEY]: JSON.stringify({ answered: { 0: true } }),
    unrelated: 'keep-me',
  });
  assert.equal(P.load(storage, ids).questions.math.firstCorrect, true);
  const result = P.reset(storage);
  assert.equal(result.saved, true);
  assert.equal(storage.getItem(P.LEGACY_KEY), null);
  assert.equal(storage.getItem('unrelated'), 'keep-me');
  assert.deepEqual(P.load(storage, ids), P.empty());
});

test('rejects invalid attempts without changing state', () => {
  const state = P.empty();
  assert.throws(() => P.recordAttempt(state, '', true, day));
  assert.throws(() => P.recordAttempt(state, 'math', 'yes', day));
  assert.throws(() => P.recordAttempt(state, 'math', true, '2026-02-29'));
  assert.deepEqual(state, P.empty());
});

test('legacy numeric indices do not accidentally grant catalogue XP', () => {
  const storage = memoryStorage({ [P.LEGACY_KEY]: JSON.stringify({ answered: { 0: true, 3: true } }) });
  const state = P.load(storage, ['math', 'physics', 'biology', 'catalog-first'], ['math', 'physics', 'biology']);
  assert.equal(state.questions.math.firstCorrect, true);
  assert.equal(state.questions['catalog-first'], undefined);
  assert.equal(P.summary(state, day).xp, 10);
});
