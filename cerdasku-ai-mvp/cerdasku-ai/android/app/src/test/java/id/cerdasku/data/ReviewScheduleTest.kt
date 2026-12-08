package id.cerdasku.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class ReviewScheduleTest {
    private val today = LocalDate.of(2026, 12, 8)

    @Test
    fun wrongAnswersComeBackTomorrowAndRightAnswersInThreeDays() {
        assertEquals("2026-12-09", ReviewSchedule.nextReview(today, correct = false))
        assertEquals("2026-12-11", ReviewSchedule.nextReview(today, correct = true))
        assertEquals("2027-01-01", ReviewSchedule.nextReview(LocalDate.of(2026, 12, 29), correct = true))
    }

    @Test
    fun recordingStoresTheLocalDayAndSchedulesWithoutTouchingChosenAnswers() {
        val once = SessionProgress().record("math-quadratic", false, "2026-12-08")
        val counts = once.questions.getValue("math-quadratic")
        assertEquals("2026-12-08", counts.lastAttempt)
        assertEquals("2026-12-09", counts.nextReview)
        assertEquals(1, once.activity["2026-12-08"])
        val right = once.record("math-quadratic", true, "2026-12-08")
        assertEquals("2026-12-11", right.questions.getValue("math-quadratic").nextReview)
        assertEquals(2, right.activity["2026-12-08"])
        assertEquals(10, right.xp)
    }

    @Test
    fun anAnswerWithNoTrustworthyDayCountsButNeverMovesTheSchedule() {
        // First answer with no day at all: counted, but nothing is scheduled.
        val undated = SessionProgress().record("ptn-jatuh", false, null)
        assertNull(undated.questions.getValue("ptn-jatuh").lastAttempt)
        assertNull(undated.questions.getValue("ptn-jatuh").nextReview)
        assertEquals(1L, undated.attempts)
        assertTrue(undated.activity.isEmpty())

        // A real day schedules the next review.
        val dated = undated.record("ptn-jatuh", true, "2026-12-08")
        assertEquals("2026-12-08", dated.questions.getValue("ptn-jatuh").lastAttempt)
        assertEquals("2026-12-11", dated.questions.getValue("ptn-jatuh").nextReview)
        assertEquals(mapOf("2026-12-08" to 1), dated.activity)

        // Replayed answers without a usable day (old queue entries, imports) keep the
        // earlier day and the earlier schedule.
        for (day in listOf(null, "", "nonsense")) {
            val replay = dated.record("ptn-jatuh", false, day)
            // JUnit takes the message first: assertEquals(message, expected, actual).
            assertEquals("day=$day", "2026-12-08", replay.questions.getValue("ptn-jatuh").lastAttempt)
            assertEquals("day=$day", "2026-12-11", replay.questions.getValue("ptn-jatuh").nextReview)
            assertEquals("day=$day", 2L, replay.attempts)
            assertEquals("day=$day", mapOf("2026-12-08" to 1), replay.activity)
        }
        // Strict parsing rejects impossible days instead of normalising them; note
        // that such a string is still stored verbatim as lastAttempt, so it must not
        // be trusted when reading a stored row (restoreRows re-validates it).
        assertNull(ReviewSchedule.parse("2026-02-30"))
        assertNull(ReviewSchedule.parse("2026-13-01"))
        assertNull(restoredDay(SessionProgress().record("ptn-jatuh", true, "2026-02-30")))
        assertNull(ReviewSchedule.parse("nonsense"))
        assertNull(ReviewSchedule.parse(null))
    }

    @Test
    fun rowsRoundTripDaysAndActivityAndRejectBadDates() {
        val progress = SessionProgress().record("a-question", true, "2026-12-08")
            .record("b-question", false, "2026-12-07")
        assertEquals(progress, SessionProgress.restoreRows(progress.saveRows()))
        val restored = SessionProgress.restoreRows(listOf(
            "a-question|1|1|1|2026-12-08|2026-12-11",
            "b-question|1|0|0|not-a-day|2026-12-09",
            "c-question|1|0|0|2026-12-08|2026-12-01",
            "activity:2026-12-08|2", "activity:2026-12-08|9", "activity:bad|4", "activity:2026-12-09|0",
        ))
        assertEquals("2026-12-11", restored.questions.getValue("a-question").nextReview)
        assertNull("an unknown attempt day drops the schedule", restored.questions.getValue("b-question").nextReview)
        assertNull("a review date before the attempt is not trusted", restored.questions.getValue("c-question").nextReview)
        assertEquals(mapOf("2026-12-08" to 2), restored.activity)
    }

    @Test
    fun mergeKeepsTheLaterScheduleAndAddsActivity() {
        val older = SessionProgress().record("q-one", false, "2026-12-06")
        val newer = SessionProgress().record("q-one", true, "2026-12-08").record("q-two", true, "2026-12-08")
        val combined = older.merge(newer)
        assertEquals("2026-12-11", combined.questions.getValue("q-one").nextReview)
        assertEquals("2026-12-08", combined.questions.getValue("q-one").lastAttempt)
        assertEquals(2, combined.activity["2026-12-08"])
        assertEquals(1, combined.activity["2026-12-06"])
        assertEquals(2, combined.activity.size)
        assertEquals(combined, SessionProgress.restoreRows(combined.saveRows()))
    }

    @Test
    fun dueItemsAreOrderedKnownAndLimited() {
        val reviews = mapOf(
            "due-recent" to "2026-12-08",
            "due-old" to "2026-12-01",
            "future" to "2026-12-20",
            "unknown-id" to "2026-12-02",
            "bad-date" to "2026-13-40",
        )
        val known = listOf("due-recent", "due-old", "future", "bad-date")
        val items = ReviewSchedule.dueItems(reviews, known, today)
        assertEquals(listOf("due-old", "due-recent", "future"), items.map { it.id })
        assertEquals(listOf(true, true, false), items.map { it.due })
        assertFalse(items.any { it.id == "unknown-id" })
        assertFalse(items.any { it.id == "bad-date" })
        assertEquals(1, ReviewSchedule.dueItems(reviews, known, today, limit = 1).size)
        assertTrue(ReviewSchedule.dueItems(reviews, known, today, limit = 0).isEmpty())
    }

    @Test
    fun chartCoversSevenDaysAndStreakEndsTodayOrYesterday() {
        val activity = mapOf("2026-12-08" to 2, "2026-12-07" to 1, "2026-12-04" to 3)
        val chart = ReviewSchedule.activity(activity, today)
        assertEquals(7, chart.days.size)
        assertEquals("2026-12-02", chart.days.first().first)
        assertEquals("2026-12-08", chart.days.last().first)
        assertEquals(3, chart.max)
        assertEquals(6, chart.total)
        assertEquals(2, ReviewSchedule.streak(activity, today))
        // A missed today must not erase yesterday's streak.
        assertEquals(2, ReviewSchedule.streak(activity, LocalDate.of(2026, 12, 9)))
        // Two silent days end the streak; the earlier activity stays in the chart.
        assertEquals(0, ReviewSchedule.streak(activity, LocalDate.of(2026, 12, 10)))
        // Counting backwards from a past day only sees activity on or before it:
        // 4 December is active, 3 December is not.
        assertEquals(1, ReviewSchedule.streak(activity, LocalDate.of(2026, 12, 4)))
        assertEquals("2026-12-08", ReviewSchedule.parse("2026-12-08").toString())
        assertEquals(0, ReviewSchedule.streak(emptyMap(), today))
        assertEquals(0, ReviewSchedule.activity(emptyMap(), today).total)
        assertEquals(0, ReviewSchedule.activity(emptyMap(), today).max)
    }

    /** restoreRows must drop a stored day that is not a real calendar day. */
    private fun restoredDay(progress: SessionProgress): String? =
        SessionProgress.restoreRows(progress.saveRows()).questions.getValue("ptn-jatuh").lastAttempt
}
