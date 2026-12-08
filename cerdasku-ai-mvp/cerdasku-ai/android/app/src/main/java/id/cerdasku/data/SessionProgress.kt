package id.cerdasku.data

import java.time.LocalDate

/** Prototype practice counts; never an official assessment or a claim of mastery. */
data class SessionCounts(
    val attempts: Int,
    val correct: Int,
    val firstCorrect: Boolean = correct > 0,
    /** Local day the schedule was last advanced; null when the answer date is unknown. */
    val lastAttempt: String? = null,
    val nextReview: String? = null,
)

data class SessionProgress(
    val questions: Map<String, SessionCounts> = emptyMap(),
    /**
     * Attempts per local day for the 7-day chart. Only counts are stored: no
     * chosen options, tutor text or identifiers of who answered.
     */
    val activity: Map<String, Int> = emptyMap(),
) {
    val attempts: Long get() = questions.values.sumOf { it.attempts.toLong() }
    val correct: Long get() = questions.values.sumOf { it.correct.toLong() }
    val xp: Int get() = questions.values.count { it.firstCorrect } * 10

    fun accuracy(id: String? = null): Int? {
        val counts = if (id == null) SessionCountsSafe(attempts, correct)
            else questions[id]?.let { SessionCountsSafe(it.attempts.toLong(), it.correct.toLong()) } ?: return null
        if (counts.attempts == 0L) return null
        return ((counts.correct * 100 + counts.attempts / 2) / counts.attempts).toInt()
    }

    fun record(id: String, wasCorrect: Boolean, today: String? = null): SessionProgress {
        if (!validId.matches(id)) return this
        val previous = questions[id] ?: SessionCounts(0, 0)
        if (previous.attempts == Int.MAX_VALUE) return this
        // A missing or impossible attempt day is still counted as an attempt, but
        // it never advances or resets the stored schedule.
        val day = dayKey(today)
        val dayDate = day?.let { LocalDate.parse(it) }
        val next = SessionCounts(
            previous.attempts + 1,
            previous.correct + if (wasCorrect) 1 else 0,
            previous.firstCorrect || wasCorrect,
            // A day that cannot be parsed is never persisted for later reads.
            day ?: previous.lastAttempt.validDayOrNull(),
            if (dayDate != null) ReviewSchedule.nextReview(dayDate, wasCorrect) else previous.nextReview,
        )
        val nextActivity = if (day != null) {
            val current = activity[day] ?: 0
            if (current == Int.MAX_VALUE) activity else activity + (day to current + 1)
        } else activity
        return copy(questions = questions + (id to next), activity = nextActivity)
    }

    /** Combining distinct event IDs or a one-time import never awards first-correct XP twice. */
    fun merge(other: SessionProgress): SessionProgress {
        val combined = questions.toMutableMap()
        other.questions.forEach { (id, next) ->
            if (!validId.matches(id)) return@forEach
            val old = combined[id] ?: SessionCounts(0, 0)
            val attempts = (old.attempts.toLong() + next.attempts).coerceAtMost(Int.MAX_VALUE.toLong()).toInt()
            val correct = (old.correct.toLong() + next.correct).coerceAtMost(attempts.toLong()).toInt()
            // Keep the later schedule so an older offline copy cannot pull a date backwards.
            val laterDay = listOfNotNull(old.lastAttempt, next.lastAttempt).maxOrNull()
            val laterReview = listOfNotNull(old.nextReview, next.nextReview).maxOrNull()
            combined[id] = SessionCounts(attempts, correct, old.firstCorrect || next.firstCorrect || correct > 0, laterDay, laterReview)
        }
        val combinedActivity = activity.toMutableMap()
        other.activity.forEach { (day, count) ->
            if (dayKey(day) == null || count <= 0) return@forEach
            val total = (combinedActivity[day] ?: 0).toLong() + count
            combinedActivity[day] = total.coerceAtMost(Int.MAX_VALUE.toLong()).toInt()
        }
        return SessionProgress(combined, combinedActivity)
    }

    /** A compact, saveable representation; only counts and local days, never chosen answers. */
    fun saveRows(): List<String> = questions.map { (id, counts) ->
        "$id|${counts.attempts}|${counts.correct}|${if (counts.firstCorrect) 1 else 0}|${counts.lastAttempt.orEmpty()}|${counts.nextReview.orEmpty()}"
    } + activity.filterValues { it > 0 }.map { (day, count) -> "activity:$day|$count" }

    companion object {
        private val validId = Regex("^[a-z0-9][a-z0-9-]{0,79}$")

        /** Never persist a day string that is not a real calendar day. */
        private fun String?.validDayOrNull(): String? = if (this != null && ReviewSchedule.parse(this) != null) this else null

        /** Accepts only a real calendar day; ``null``/blank/garbage becomes null. */
        private fun dayKey(value: String?): String? {
            val parsed = ReviewSchedule.parse(value) ?: return null
            val key = parsed.toString()
            return key
        }

        fun restoreRows(rows: List<String>): SessionProgress {
            val counts = mutableMapOf<String, SessionCounts>()
            val activity = mutableMapOf<String, Int>()
            rows.forEach { row ->
                val parts = row.split('|')
                if (parts.size == 2 && parts[0].startsWith(ACTIVITY_PREFIX)) {
                    val day = dayKey(parts[0].removePrefix(ACTIVITY_PREFIX)) ?: return@forEach
                    val count = parts[1].toIntOrNull() ?: return@forEach
                    if (count <= 0 || activity.containsKey(day)) return@forEach
                    activity[day] = count
                    return@forEach
                }
                if (parts.size !in 3..6 || !validId.matches(parts[0]) || counts.containsKey(parts[0])) return@forEach
                val attempts = parts[1].toIntOrNull() ?: return@forEach
                val correct = parts[2].toIntOrNull() ?: return@forEach
                if (parts.size >= 4 && parts[3] !in setOf("0", "1")) return@forEach
                val firstCorrect = correct > 0 || (parts.size >= 4 && parts[3] == "1")
                // Legacy imports may have earned XP without a recorded attempt or date.
                if (attempts < 0 || correct !in 0..attempts || (attempts == 0 && !firstCorrect)) return@forEach
                val lastAttempt = if (parts.size >= 5) dayKey(parts[4]) else null
                val nextReview = if (parts.size >= 6) dayKey(parts[5]) else null
                // A review date without a known attempt date cannot be trusted.
                val reviewed = if (lastAttempt != null && nextReview != null && nextReview > lastAttempt) nextReview else null
                counts[parts[0]] = SessionCounts(attempts, correct, firstCorrect, lastAttempt, reviewed)
            }
            return SessionProgress(counts, activity)
        }

        private const val ACTIVITY_PREFIX = "activity:"
    }

}

private data class SessionCountsSafe(val attempts: Long, val correct: Long)
