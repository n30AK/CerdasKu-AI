-- Synthetic, read-only PostgreSQL cross-check for the client's import limit.
-- No tables or learner records are read or written. Each row should say pass=true.
-- The last cases exercise exactly 131072 and 131073 bytes in jsonb::text;
-- unusually large counts are used only to make those boundary sizes exact.
WITH q AS (
  SELECT string_agg(
    format('"question-example-%s":{"attempts":1,"correct":1,"firstCorrect":true,"lastAttempt":"2026-12-05","nextReview":"2026-12-06"}', lpad(i::text, 8, '0')),
    ',' ORDER BY i
  ) AS questions
  FROM generate_series(1, 627) AS g(i)
), cases(label, days, first_count, expected_compact, expected_jsonb, expected_fit) AS (
  VALUES ('no activity', 0, 1, 80320, 87223, true),
         ('below boundary', 2500, 1, 117819, 129721, true),
         ('exact boundary', 2579, 100000000, 119012, 131072, true),
         ('one byte over', 2579, 1000000000, 119013, 131073, false),
         ('well over', 2600, 1, 119319, 131421, false)
), snapshots AS (
  SELECT cases.*, '{"version":2,"questions":{' || q.questions || '},"activity":{' ||
    coalesce((SELECT string_agg(format('"%s":%s', date '2010-01-01' + i,
      CASE WHEN i = 0 THEN cases.first_count ELSE 1 END), ',' ORDER BY i)
      FROM generate_series(0, cases.days - 1) AS d(i)), '') ||
    '},"importedLegacy":false}' AS raw
  FROM q CROSS JOIN cases
), sizes AS (
  SELECT *, octet_length(raw) AS compact_bytes,
    octet_length((raw::jsonb)::text) AS postgres_bytes,
    -- These synthetic snapshots contain no punctuation inside string values.
    octet_length(raw) + char_length(raw) - char_length(translate(raw, ':,', '')) AS estimated_bytes
  FROM snapshots
)
SELECT label, days, compact_bytes, postgres_bytes, estimated_bytes,
  compact_bytes = expected_compact AND postgres_bytes = expected_jsonb AND
  postgres_bytes = estimated_bytes AND (postgres_bytes <= 131072) = expected_fit AS pass
FROM sizes ORDER BY expected_jsonb;
