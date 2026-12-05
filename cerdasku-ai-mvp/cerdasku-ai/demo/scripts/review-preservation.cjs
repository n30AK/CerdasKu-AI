'use strict';

// A human review is only retained if every non-source field is unchanged.
// Regeneration of changed teaching content must return it to draft.
function preserveReview(generated, previous) {
  if (!previous || previous.source?.kind !== 'original' || previous.source?.review !== 'verified') return generated;
  const withoutSource = ({ source, ...rest }) => JSON.stringify(rest);
  if (withoutSource(generated) !== withoutSource(previous)) return generated;
  return { ...generated, source: { ...previous.source } };
}

module.exports = { preserveReview };
