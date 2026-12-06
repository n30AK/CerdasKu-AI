'use strict';

// Validation is a publishing guard, not proof that a third-party licence is valid.
function validateCatalog(catalog) {
  const errors = [];
  const ids = new Set();
  const text = value => typeof value === 'string' && value.trim().length > 0;
  const strings = value => Array.isArray(value) && value.length > 0 && value.every(text);
  const fail = (where, message) => errors.push(`${where}: ${message}`);

  function sourceCheck(source, where) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      fail(where, 'source is required');
      return;
    }
    if (!text(source.name)) fail(where, 'source name is required');
    if (!['draft', 'verified'].includes(source.review)) fail(where, 'review must be draft or verified');
    if (source.review === 'verified') {
      if (!text(source.reviewer)) fail(where, 'verified content requires a reviewer');
      const reviewedAt = source.reviewedAt;
      const date = typeof reviewedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(reviewedAt)
        ? new Date(`${reviewedAt}T00:00:00Z`) : new Date(NaN);
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== reviewedAt) {
        fail(where, 'verified content requires a valid review date');
      }
    }
    if (source.kind === 'original') {
      if (source.exam !== null || source.year !== null) fail(where, 'original examples must not claim an official exam or year');
    } else if (source.kind === 'licensed') {
      if (!text(source.exam)) fail(where, 'licensed exam name is required');
      if (!Number.isInteger(source.year) || source.year < 1900 || source.year > 2100) fail(where, 'licensed exam year is required');
      if (!text(source.license) || !text(source.rights)) fail(where, 'license and reuse rights are required');
      try {
        if (typeof source.url !== 'string' || new URL(source.url).protocol !== 'https:') throw new Error();
      } catch (_) { fail(where, 'an https source URL is required'); }
    } else {
      fail(where, 'source kind must be original or licensed');
    }
  }

  function common(item, where) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      fail(where, 'must be an object');
      return false;
    }
    if (!text(item.id) || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(item.id)) fail(where, 'invalid id');
    else if (ids.has(item.id)) fail(where, 'duplicate id');
    else ids.add(item.id);
    if (!text(item.subject)) fail(where, 'subject is required');
    if (!strings(item.quick)) fail(where, 'quick steps are required');
    if (!text(item.quickCondition)) fail(where, 'quick-method conditions are required');
    if (item.conditionSpeech !== undefined && (!text(item.conditionSpeech) || item.conditionSpeech.length > 2000)) {
      fail(where, 'conditionSpeech must be nonempty and at most 2000 characters');
    }
    if (item.answerSpeech !== undefined && (!text(item.answerSpeech) || item.answerSpeech.length > 2000)) {
      fail(where, 'answerSpeech must be nonempty and at most 2000 characters');
    }
    sourceCheck(item.source, `${where}.source`);
    return true;
  }

  // Authored links refer to the actual steps of this question or material.
  function comparisonCheck(item, general, where) {
    if (item.comparisonDepth !== undefined && !['summary', 'detailed'].includes(item.comparisonDepth)) {
      fail(where, 'comparisonDepth must be summary or detailed');
    }
    if (item.comparison === undefined) {
      if (item.comparisonDepth === 'detailed') fail(where, 'detailed comparison requires authored relationships');
      return;
    }
    if (!Array.isArray(item.comparison) || item.comparison.length === 0) {
      fail(where, 'comparison must contain at least one relationship');
      return;
    }
    const validIndices = (indices, steps) => Array.isArray(indices) && indices.length > 0
      && Array.isArray(steps) && new Set(indices).size === indices.length
      && indices.every(n => Number.isInteger(n) && n >= 0 && n < steps.length);
    if (item.comparisonDepth === 'detailed' && item.comparison.length < 2) {
      fail(where, 'detailed comparison requires multiple authored relationships');
    }
    item.comparison.forEach((link, i) => {
      if (!link || typeof link !== 'object' || Array.isArray(link)
        || !validIndices(link.general, general) || !validIndices(link.quick, item.quick)
        || !text(link.how) || !text(link.why)) {
        fail(`${where}.comparison[${i}]`, 'valid step references, how and why are required');
        return;
      }
      if ((link.speech !== undefined && (!text(link.speech) || link.speech.length > 2000)) ||
          (item.comparisonDepth === 'detailed' && !text(link.speech))) {
        fail(`${where}.comparison[${i}]`, 'speech must be nonempty, at most 2000 characters, and is required for detailed comparisons');
      }
    });
  }

  if (!catalog || typeof catalog !== 'object' || catalog.schemaVersion !== 1) {
    return ['catalog: unsupported schemaVersion'];
  }
  if (!Array.isArray(catalog.questions)) fail('catalog', 'questions must be an array');
  if (!Array.isArray(catalog.materials)) fail('catalog', 'materials must be an array');
  if (!Array.isArray(catalog.references)) fail('catalog', 'references must be an array');
  if (!Array.isArray(catalog.curricula)) fail('catalog', 'curricula must be an array');
  const references = new Map();
  (Array.isArray(catalog.references) ? catalog.references : []).forEach((ref, index) => {
    const where = `references[${index}]`;
    if (!ref || !text(ref.id) || references.has(ref.id) || !text(ref.title) || !text(ref.note)) {
      fail(where, 'unique id, title and note are required');
      return;
    }
    try { if (new URL(ref.url).protocol !== 'https:') throw new Error(); }
    catch (_) { fail(where, 'an https reference URL is required'); }
    references.set(ref.id, ref);
  });
  const referenceCheck = (list, where, required = false) => {
    if (!Array.isArray(list) || (required && !list.length) || new Set(list).size !== list.length || list.some(id => !references.has(id))) {
      fail(where, 'references must identify distinct existing sources');
    }
  };
  const curricula = Array.isArray(catalog.curricula) ? catalog.curricula : [];
  const curriculumIds = new Set();
  curricula.forEach((curriculum, index) => {
    const where = `curricula[${index}]`;
    if (!curriculum || !text(curriculum.id) || curriculumIds.has(curriculum.id) || !['osn', 'ptn'].includes(curriculum.collection)
      || !text(curriculum.title) || !text(curriculum.description)) {
      fail(where, 'unique id, collection, title and description are required');
      return;
    }
    curriculumIds.add(curriculum.id);
    referenceCheck(curriculum.references, `${where}.references`, true);
    if (!Array.isArray(curriculum.areas) || !curriculum.areas.length) fail(where, 'areas are required');
    else {
      const names = new Set();
      curriculum.areas.forEach((area, i) => {
        if (!area || !text(area.subject) || names.has(area.subject) || !strings(area.topics)) fail(`${where}.areas[${i}]`, 'distinct subject and topics are required');
        else names.add(area.subject);
      });
    }
  });
  const questionsById = new Map((Array.isArray(catalog.questions) ? catalog.questions : []).filter(Boolean).map(q => [q.id, q]));
  const snbtAreas = curricula.find(c => c?.id === 'snbt-2026')?.areas;
  const snbtSubjects = new Set((Array.isArray(snbtAreas) ? snbtAreas : []).map(area => area?.subject).filter(text));
  (Array.isArray(catalog.questions) ? catalog.questions : []).forEach((item, index) => {
    const where = `questions[${index}]`;
    if (!common(item, where)) return;
    if (!['sma', 'ptn', 'osn', 'literacy'].includes(item.collection)) fail(where, 'invalid collection');
    if (item.collection === 'sma' && !['X', 'XI', 'XII'].includes(item.grade)) fail(where, 'school questions require grade X, XI or XII');
    if (item.grade != null && !['X', 'XI', 'XII'].includes(item.grade)) fail(where, 'invalid grade');
    if (item.track != null && (item.track !== 'snbt-2026' || item.collection !== 'ptn' || !snbtSubjects.has(item.subject))) fail(where, 'invalid SNBT track or subject');
    if (item.collection === 'ptn' && snbtSubjects.has(item.subject) && item.track !== 'snbt-2026') fail(where, 'SNBT subjects require the SNBT track');
    if (!text(item.topic) || !text(item.prompt)) fail(where, 'topic and prompt are required');
    if (!strings(item.general)) fail(where, 'general solution steps are required');
    comparisonCheck(item, item.general, where);
    if (!strings(item.options) || item.options.length < 2 || item.options.length > 5) fail(where, '2–5 answer options are required');
    else if (new Set(item.options.map(option => option.trim().toLocaleLowerCase('id-ID'))).size !== item.options.length) fail(where, 'answer options must be distinct');
    if (typeof item.answer !== 'string' || !/^[A-E]$/.test(item.answer) || !Array.isArray(item.options) || item.answer.charCodeAt(0) - 65 >= item.options.length) {
      fail(where, 'answer must identify an existing option');
    }
  });
  (Array.isArray(catalog.materials) ? catalog.materials : []).forEach((item, index) => {
    const where = `materials[${index}]`;
    if (!common(item, where)) return;
    if (!['sma', 'ptn', 'osn', 'literacy'].includes(item.collection)) fail(where, 'invalid material collection');
    if (item.collection === 'sma' && !['X', 'XI', 'XII'].includes(item.grade)) fail(where, 'school materials require grade X, XI or XII');
    if (item.grade != null && !['X', 'XI', 'XII'].includes(item.grade)) fail(where, 'invalid grade');
    if (item.track != null && (item.track !== 'snbt-2026' || item.collection !== 'ptn' || !snbtSubjects.has(item.subject))) fail(where, 'invalid SNBT track or subject');
    if (item.collection === 'ptn' && snbtSubjects.has(item.subject) && item.track !== 'snbt-2026') fail(where, 'SNBT subjects require the SNBT track');
    if (!text(item.title) || !text(item.summary) || !strings(item.theory)) fail(where, 'title, summary and theory are required');
    const lesson = item.lesson;
    if (!lesson || !strings(lesson.goals) || !Array.isArray(lesson.sections) || lesson.sections.length < 2
      || lesson.sections.some(section => !section || !text(section.title) || !strings(section.paragraphs))
      || !lesson.example || !text(lesson.example.prompt) || !text(lesson.example.explanation) || !strings(lesson.pitfalls)) {
      fail(where, 'lesson requires goals, two sections, a worked example and pitfalls');
    }
    referenceCheck(item.references, `${where}.references`, true);
    if (!strings(item.practiceIds) || new Set(item.practiceIds).size !== item.practiceIds.length) fail(where, 'distinct linked practiceIds are required');
    else item.practiceIds.forEach(id => {
      const q = questionsById.get(id);
      if (!q || q.collection !== item.collection || q.subject !== item.subject
        || (item.collection === 'sma' && q.grade !== item.grade)
        || (item.collection === 'ptn' && (q.track || null) !== (item.track || null))) {
        fail(where, `practice ${id} must match the material collection, subject, grade and track`);
      }
    });
    comparisonCheck(item, item.theory, where);
  });
  return errors;
}

module.exports = { validateCatalog };
