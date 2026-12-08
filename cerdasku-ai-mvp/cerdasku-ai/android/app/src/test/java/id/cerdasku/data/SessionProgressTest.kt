package id.cerdasku.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SessionProgressTest {
    @Test
    fun countsRealAttemptsAndGivesXpOncePerQuestionAcrossBothSources() {
        val initial = SessionProgress()
        assertEquals(0L, initial.attempts)
        assertEquals(0, initial.xp)
        assertEquals(null, initial.accuracy())
        val wrong = initial.record("math-quadratic", false)
        assertEquals(1L, wrong.attempts)
        assertEquals(0, wrong.xp)
        assertEquals(0, wrong.accuracy("math-quadratic"))
        val correct = wrong.record("math-quadratic", true).record("math-quadratic", true)
        assertEquals(3L, correct.attempts)
        assertEquals(2L, correct.correct)
        assertEquals(67, correct.accuracy())
        assertEquals(10, correct.xp)
        val bank = correct.record("ptn-jatuh", true).record("ptn-jatuh", false)
        assertEquals(5L, bank.attempts)
        assertEquals(3L, bank.correct)
        assertEquals(60, bank.accuracy())
        assertEquals(20, bank.xp)
        assertEquals(null, bank.accuracy("not-attempted"))
        assertEquals(0L, initial.attempts) // immutable updates
    }

    @Test
    fun saveableRowsRestoreCountsButRejectInvalidOrDuplicateEntries() {
        val progress = SessionProgress().record("ptn-jatuh", true).record("ptn-jatuh", false)
        assertEquals(progress, SessionProgress.restoreRows(progress.saveRows()))
        val restored = SessionProgress.restoreRows(listOf(
            "ok-id|2|1", "ok-id|999|999", "bad id|1|1", "empty|0|0", "bad-count|3|4",
            "negative|1|-1", "missing|1", "overflow|2147483648|1", "extra|1|0|x",
        ))
        assertEquals(2L, restored.attempts)
        assertEquals(1L, restored.correct)
        assertEquals(10, restored.xp)
        assertTrue(restored.questions.containsKey("ok-id"))
        assertFalse(restored.questions.containsKey("bad-count"))
        assertEquals(restored, restored.record("not valid!", true))
    }

    @Test
    fun mergePreservesFirstCorrectFromImportedLegacyWithoutInventingAttempts() {
        val legacy = SessionProgress.restoreRows(listOf("old-question|0|0|1", "bank-question|2|1|1"))
        val local = SessionProgress().record("bank-question", false).record("new-question", true)
        val combined = legacy.merge(local)
        assertEquals(4L, combined.attempts)
        assertEquals(2L, combined.correct)
        assertEquals(30, combined.xp)
        assertEquals(null, combined.accuracy("old-question"))
        assertTrue(combined.questions.getValue("old-question").firstCorrect)
        // Legacy rows had no day; nothing may be invented for them.
        assertEquals(null, combined.questions.getValue("old-question").nextReview)
        assertEquals(null, combined.questions.getValue("old-question").lastAttempt)
        assertEquals(combined, SessionProgress.restoreRows(combined.saveRows()))
        val repeated = combined.record("old-question", true)
        assertEquals(30, repeated.xp)
        assertEquals(1L, repeated.questions.getValue("old-question").attempts.toLong())
    }

}
