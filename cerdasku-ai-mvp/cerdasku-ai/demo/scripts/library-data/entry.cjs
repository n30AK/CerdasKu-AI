'use strict';
// Each entry contains individually written teaching paragraphs, a separate
// worked example, a limit, and one independently authored practice question.
module.exports = (id, subject, title, concept, application, example, warning, strategy, condition, question) => ({
  id, subject, title, concept, application, example, warning, strategy, condition, question,
});
