'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MAX_BYTES = 25 * 1024 * 1024;
const audioPath = /^human-audio\/[a-z0-9][a-z0-9._-]{0,100}\.(?:mp3|wav|ogg|m4a|aac|flac)$/i;
const text = value => typeof value === 'string' && value.trim().length > 0;
const digest = value => crypto.createHash('sha256').update(value).digest('hex');

// Content-sensitive binding: editing the prompt, methods, condition or links
// invalidates old recordings instead of silently attaching them to a new answer.
function contentFingerprint(item) {
  const material = Array.isArray(item.theory);
  // Arrays keep the signature stable if JSON object keys are reordered.
  const links = Array.isArray(item.comparison)
    ? item.comparison.map(link => [link.general, link.quick, link.how, link.why]) : null;
  const fields = material
    ? ['material', item.id, item.subject, item.title, item.summary, item.theory, item.quick, item.quickCondition, links]
    : ['question', item.id, item.subject, item.topic, item.prompt, item.options, item.answer, item.general, item.quick, item.quickCondition, links];
  return digest(JSON.stringify(fields));
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Structural/revision guard only: a human must verify voice, narration and rights. */
function validateAudioLibrary(library, catalog, { contentDir } = {}) {
  if (!library || typeof library !== 'object' || library.schemaVersion !== 1 || !Array.isArray(library.recordings)) {
    return ['audio: unsupported schema or missing recordings'];
  }
  const errors = [];
  const items = new Map([...(catalog.questions || []), ...(catalog.materials || [])].map(item => [item.id, item]));
  const seen = new Set();
  const fail = (where, message) => errors.push(`${where}: ${message}`);
  library.recordings.forEach((recording, index) => {
    const where = `recordings[${index}]`;
    if (!recording || typeof recording !== 'object' || Array.isArray(recording)) { fail(where, 'must be an object'); return; }
    const item = items.get(recording.itemId);
    if (!item) fail(where, 'itemId must identify an existing catalogue question or material');
    if (!['general', 'quick'].includes(recording.side)) fail(where, 'side must be general or quick');
    const key = JSON.stringify([recording.itemId, recording.side]);
    if (seen.has(key)) fail(where, 'duplicate itemId and side');
    seen.add(key);
    if (recording.voiceOrigin !== 'human' || !text(recording.narrator) || !text(recording.license) || !text(recording.rights)) {
      fail(where, 'human voice, narrator, license and rights information are required');
    }
    if (!recording.review || recording.review.status !== 'verified' || !text(recording.review.reviewer) || !validDate(recording.review.reviewedAt)) {
      fail(where, 'human review with reviewer and valid review date is required');
    }
    if (!text(recording.transcript)) fail(where, 'transcript is required');
    if (!Number.isSafeInteger(recording.durationMs) || recording.durationMs <= 0 || recording.durationMs > 30 * 60 * 1000) fail(where, 'invalid durationMs');
    if (item && recording.contentHash !== contentFingerprint(item)) fail(where, 'contentHash does not match current question/material; review the recording again');
    if (typeof recording.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(recording.sha256)) fail(where, 'sha256 is required');
    const safePath = typeof recording.file === 'string' && audioPath.test(recording.file) && !recording.file.includes('..');
    if (!safePath) fail(where, 'file must be a safe relative human-audio path');
    if (safePath && contentDir) {
      const file = path.join(contentDir, recording.file);
      try {
        // Reject symlinks for both the directory and the file; paths cannot escape contentDir.
        if (!fs.lstatSync(path.join(contentDir, 'human-audio')).isDirectory()) throw new Error('invalid directory');
        const stat = fs.lstatSync(file);
        if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_BYTES) throw new Error('invalid file');
        if (digest(fs.readFileSync(file)) !== recording.sha256) fail(where, 'file sha256 does not match');
      } catch (_) { fail(where, 'audio file is missing, empty, a symlink or exceeds 25 MB'); }
    }
    if (!Array.isArray(recording.cues)) { fail(where, 'cues must be an array'); return; }
    let last = -1;
    recording.cues.forEach((cue, cueIndex) => {
      const cueWhere = `${where}.cues[${cueIndex}]`;
      if (!cue || typeof cue !== 'object' || Array.isArray(cue)) { fail(cueWhere, 'must be an object'); return; }
      if (!Number.isSafeInteger(cue.atMs) || cue.atMs < 0 || cue.atMs <= last || cue.atMs >= recording.durationMs || (cueIndex === 0 && cue.atMs !== 0)) {
        fail(cueWhere, 'times must start at zero and increase within the recording duration');
      }
      last = cue.atMs;
      const general = item && (Array.isArray(item.theory) ? item.theory : item.general);
      const bounds = { general: general?.length || 0, quick: item?.quick?.length || 0, link: item?.comparison?.length || 0 };
      if (['intro', 'condition'].includes(cue.stage)) {
        if (cue.index !== undefined) fail(cueWhere, 'intro/condition must not include an index');
      } else if (!Object.hasOwn(bounds, cue.stage) || !Number.isInteger(cue.index) || cue.index < 0 || cue.index >= bounds[cue.stage]) {
        fail(cueWhere, 'stage must identify an existing authored step or relationship');
      }
    });
  });
  return errors;
}

module.exports = { MAX_BYTES, audioPath, contentFingerprint, validateAudioLibrary };
