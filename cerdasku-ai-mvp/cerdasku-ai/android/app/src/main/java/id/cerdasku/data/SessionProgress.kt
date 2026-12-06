package id.cerdasku.data

/** Prototype practice counts; never an official assessment or a claim of mastery. */
data class SessionCounts(val attempts: Int, val correct: Int, val firstCorrect: Boolean = correct > 0)

data class SessionProgress(val questions: Map<String, SessionCounts> = emptyMap()) {
    val attempts: Long get() = questions.values.sumOf { it.attempts.toLong() }
    val correct: Long get() = questions.values.sumOf { it.correct.toLong() }
    val xp: Int get() = questions.values.count { it.firstCorrect } * 10

    fun accuracy(id: String? = null): Int? {
        val counts = if (id == null) SessionCountsSafe(attempts, correct)
            else questions[id]?.let { SessionCountsSafe(it.attempts.toLong(), it.correct.toLong()) } ?: return null
        if (counts.attempts == 0L) return null
        return ((counts.correct * 100 + counts.attempts / 2) / counts.attempts).toInt()
    }

    fun record(id: String, wasCorrect: Boolean): SessionProgress {
        if (!validId.matches(id)) return this
        val previous = questions[id] ?: SessionCounts(0, 0)
        if (previous.attempts == Int.MAX_VALUE) return this
        val next = SessionCounts(previous.attempts + 1, previous.correct + if (wasCorrect) 1 else 0, previous.firstCorrect || wasCorrect)
        return copy(questions = questions + (id to next))
    }

    /** Combining distinct event IDs or a one-time import never awards first-correct XP twice. */
    fun merge(other: SessionProgress): SessionProgress {
        val combined = questions.toMutableMap()
        other.questions.forEach { (id, next) ->
            if (!validId.matches(id)) return@forEach
            val old = combined[id] ?: SessionCounts(0, 0)
            val attempts = (old.attempts.toLong() + next.attempts).coerceAtMost(Int.MAX_VALUE.toLong()).toInt()
            val correct = (old.correct.toLong() + next.correct).coerceAtMost(attempts.toLong()).toInt()
            combined[id] = SessionCounts(attempts, correct, old.firstCorrect || next.firstCorrect || correct > 0)
        }
        return SessionProgress(combined)
    }

    /** A compact, saveable representation; only counts, never chosen answers. */
    fun saveRows(): List<String> = questions.map { (id, counts) -> "$id|${counts.attempts}|${counts.correct}|${if (counts.firstCorrect) 1 else 0}" }

    companion object {
        private val validId = Regex("^[a-z0-9][a-z0-9-]{0,79}$")

        fun restoreRows(rows: List<String>): SessionProgress {
            val counts = mutableMapOf<String, SessionCounts>()
            rows.forEach { row ->
                val parts = row.split('|')
                if (parts.size !in 3..4 || !validId.matches(parts[0]) || counts.containsKey(parts[0])) return@forEach
                val attempts = parts[1].toIntOrNull() ?: return@forEach
                val correct = parts[2].toIntOrNull() ?: return@forEach
                if (parts.size == 4 && parts[3] !in setOf("0", "1")) return@forEach
                val firstCorrect = correct > 0 || (parts.size == 4 && parts[3] == "1")
                // Legacy imports may have earned XP without a recorded attempt or date.
                if (attempts < 0 || correct !in 0..attempts || (attempts == 0 && !firstCorrect)) return@forEach
                counts[parts[0]] = SessionCounts(attempts, correct, firstCorrect)
            }
            return SessionProgress(counts)
        }
    }
}

private data class SessionCountsSafe(val attempts: Long, val correct: Long)
