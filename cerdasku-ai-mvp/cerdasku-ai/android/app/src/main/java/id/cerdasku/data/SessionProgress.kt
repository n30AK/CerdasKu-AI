package id.cerdasku.data

/** Actual answers in this prototype session; no dates, server sync, or claims of mastery. */
data class SessionCounts(val attempts: Int, val correct: Int)

data class SessionProgress(val questions: Map<String, SessionCounts> = emptyMap()) {
    val attempts: Long get() = questions.values.sumOf { it.attempts.toLong() }
    val correct: Long get() = questions.values.sumOf { it.correct.toLong() }
    val xp: Int get() = questions.values.count { it.correct > 0 } * 10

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
        val next = SessionCounts(previous.attempts + 1, previous.correct + if (wasCorrect) 1 else 0)
        return copy(questions = questions + (id to next))
    }

    /** A compact, saveable representation; only counts, never chosen answers. */
    fun saveRows(): List<String> = questions.map { (id, counts) -> "$id|${counts.attempts}|${counts.correct}" }

    companion object {
        private val validId = Regex("^[a-z0-9][a-z0-9-]{0,79}$")

        fun restoreRows(rows: List<String>): SessionProgress {
            val counts = mutableMapOf<String, SessionCounts>()
            rows.forEach { row ->
                val parts = row.split('|')
                if (parts.size != 3 || !validId.matches(parts[0]) || counts.containsKey(parts[0])) return@forEach
                val attempts = parts[1].toIntOrNull() ?: return@forEach
                val correct = parts[2].toIntOrNull() ?: return@forEach
                if (attempts <= 0 || correct !in 0..attempts) return@forEach
                counts[parts[0]] = SessionCounts(attempts, correct)
            }
            return SessionProgress(counts)
        }
    }
}

private data class SessionCountsSafe(val attempts: Long, val correct: Long)
