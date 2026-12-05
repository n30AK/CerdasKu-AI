/* Local-only practice progress. No answer key or student data is sent to a server. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CerdasKuProgress = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'cerdasku-progress-v2';
  const LEGACY_KEY = 'cerdasku-demo';
  const XP_PER_QUESTION = 10;

  function empty() {
    return { version: 2, questions: {}, activity: {}, importedLegacy: false };
  }

  // Calendar dates use the student's local timezone, not UTC.
  function dateKey(date) {
    const year = String(date.getFullYear()).padStart(4, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function parseDate(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
    const [year, month, day] = key.split('-').map(Number);
    // setFullYear avoids the Date constructor's special handling of years 0–99.
    const date = new Date(0);
    date.setHours(12, 0, 0, 0);
    date.setFullYear(year, month - 1, day);
    return dateKey(date) === key ? date : null;
  }

  function addDays(key, amount) {
    const date = parseDate(key);
    if (!date || !Number.isInteger(amount)) throw new Error('Tanggal tidak valid');
    date.setDate(date.getDate() + amount);
    return dateKey(date);
  }

  function isCount(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function normalize(raw, questionIds) {
    const result = empty();
    if (!isObject(raw) || raw.version !== 2) return result;

    result.importedLegacy = raw.importedLegacy === true;
    const savedQuestions = isObject(raw.questions) ? raw.questions : {};
    for (const id of questionIds) {
      if (!Object.hasOwn(savedQuestions, id)) continue;
      const saved = savedQuestions[id];
      if (!isObject(saved)) continue;
      const attempts = isCount(saved.attempts) ? saved.attempts : 0;
      const correct = isCount(saved.correct) ? Math.min(saved.correct, attempts) : 0;
      const lastAttempt = attempts > 0 && parseDate(saved.lastAttempt) ? saved.lastAttempt : null;
      result.questions[id] = {
        attempts,
        correct,
        firstCorrect: saved.firstCorrect === true || correct > 0,
        lastAttempt,
        nextReview: lastAttempt && parseDate(saved.nextReview) && saved.nextReview > lastAttempt ? saved.nextReview : null,
      };
    }

    if (isObject(raw.activity)) {
      for (const [day, count] of Object.entries(raw.activity)) {
        if (parseDate(day) && isCount(count) && count > 0) result.activity[day] = count;
      }
    }
    return result;
  }

  // The old demo stored only first-correct flags and fictional starting totals.
  // Preserve earned XP, but do not invent dates or attempts that were not stored.
  function migrateLegacy(raw, questionIds) {
    const result = empty();
    if (!isObject(raw)) return result;
    result.importedLegacy = true;
    const answered = isObject(raw.answered) ? raw.answered : {};
    questionIds.forEach((id, index) => {
      if (Object.hasOwn(answered, String(index)) && answered[index] === true) {
        result.questions[id] = {
          attempts: 0, correct: 0, firstCorrect: true, lastAttempt: null, nextReview: null,
        };
      }
    });
    return result;
  }

  function save(storage, progress) {
    try {
      if (!storage) return false;
      storage.setItem(STORAGE_KEY, JSON.stringify(progress));
      return true;
    } catch (_) {
      return false;
    }
  }

  // Legacy numeric indices referred only to the original short practice list.
  // New catalogue IDs may be whitelisted for v2 without interpreting old indices as catalogue answers.
  function load(storage, questionIds, legacyQuestionIds = questionIds) {
    try {
      if (!storage) return empty();
      const saved = storage.getItem(STORAGE_KEY);
      if (saved !== null) {
        try { return normalize(JSON.parse(saved), questionIds); }
        catch (_) { return empty(); }
      }
      const legacy = storage.getItem(LEGACY_KEY);
      if (legacy === null) return empty();
      let migrated;
      try { migrated = migrateLegacy(JSON.parse(legacy), legacyQuestionIds); }
      catch (_) { return empty(); }
      save(storage, migrated);
      return migrated;
    } catch (_) {
      return empty();
    }
  }

  function reset(storage) {
    const progress = empty();
    const saved = save(storage, progress);
    if (saved) {
      try { storage.removeItem(LEGACY_KEY); } catch (_) { /* v2 takes precedence on reload. */ }
    }
    return { progress, saved };
  }

  function recordAttempt(progress, questionId, correct, today) {
    if (typeof questionId !== 'string' || !questionId || typeof correct !== 'boolean' || !parseDate(today)) {
      throw new Error('Data latihan tidak valid');
    }
    const previous = progress.questions[questionId] || {
      attempts: 0, correct: 0, firstCorrect: false, lastAttempt: null, nextReview: null,
    };
    const xpEarned = correct && !previous.firstCorrect ? XP_PER_QUESTION : 0;
    const nextReview = addDays(today, correct ? 3 : 1);
    const current = {
      attempts: previous.attempts + 1,
      correct: previous.correct + (correct ? 1 : 0),
      firstCorrect: previous.firstCorrect || correct,
      lastAttempt: today,
      nextReview,
    };
    return {
      progress: {
        ...progress,
        questions: { ...progress.questions, [questionId]: current },
        activity: { ...progress.activity, [today]: (progress.activity[today] || 0) + 1 },
      },
      xpEarned,
      nextReview,
    };
  }

  function lastSevenDays(progress, today) {
    return Array.from({ length: 7 }, (_, index) => {
      const day = addDays(today, index - 6);
      return { date: day, attempts: progress.activity[day] || 0 };
    });
  }

  function summary(progress, today) {
    const entries = Object.values(progress.questions);
    const attempts = entries.reduce((sum, item) => sum + item.attempts, 0);
    const correct = entries.reduce((sum, item) => sum + item.correct, 0);
    const xp = entries.filter(item => item.firstCorrect).length * XP_PER_QUESTION;
    const days = lastSevenDays(progress, today);
    let day = progress.activity[today] ? today : addDays(today, -1);
    let streak = 0;
    // There cannot be more consecutive active days than there are recorded dates.
    const recordedDays = Object.keys(progress.activity).length;
    while (progress.activity[day] && streak < recordedDays) {
      streak += 1;
      day = addDays(day, -1);
    }
    return {
      attempts, correct, xp, streak, days,
      accuracy: attempts ? Math.round(correct / attempts * 100) : null,
      weekAttempts: days.reduce((sum, item) => sum + item.attempts, 0),
    };
  }

  function reviewQueue(progress, questionIds, today) {
    if (!parseDate(today)) throw new Error('Tanggal tidak valid');
    return questionIds.map((id, index) => ({
      id, index, date: progress.questions[id]?.nextReview || null,
    })).filter(item => item.date).map(item => ({ ...item, due: item.date <= today }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.index - b.index);
  }

  return {
    STORAGE_KEY, LEGACY_KEY, XP_PER_QUESTION, empty, dateKey, parseDate, addDays,
    normalize, migrateLegacy, load, save, reset, recordAttempt, lastSevenDays, summary, reviewQueue,
  };
});
