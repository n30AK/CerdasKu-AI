package id.cerdasku.data

import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeFormatterBuilder
import java.time.temporal.ChronoField
import java.time.format.ResolverStyle
import java.time.format.DateTimeParseException

/**
 * Review scheduling and daily activity for example practice, mirroring the web
 * demo so both platforms describe progress the same way.
 *
 * Rules, kept deliberately simple and honest:
 *  - a wrong answer is scheduled for the next day, a right answer three days later;
 *  - only the attempt count per local day is kept, never the chosen option;
 *  - a date counts as an active day only if it has activity; a gap does not erase progress;
 *  - a streak ends today or yesterday, so studying after a missed day is not punished;
 *  - Android cannot know when an account answer was actually given once it has been
 *    replayed from the offline queue, so account answers fall back to the sync day
 *    and the UI says so instead of inventing dates.
 *
 * Nothing here is an official grade, a mastery estimate or a prediction.
 */
data class ReviewEntry(val id: String, val dueDate: String, val due: Boolean)

data class DailyActivity(val days: List<Pair<String, Int>>) {
    val total: Int get() = days.sumOf { it.second }
    val max: Int get() = days.maxOfOrNull { it.second } ?: 0
}

object ReviewSchedule {
    const val WRONG_DELAY_DAYS = 1L
    const val CORRECT_DELAY_DAYS = 3L
    const val CHART_DAYS = 7

    fun nextReview(today: LocalDate, correct: Boolean): String =
        try {
            today.plusDays(if (correct) CORRECT_DELAY_DAYS else WRONG_DELAY_DAYS).toString()
        } catch (_: java.time.DateTimeException) {
            today.toString()
        }

    /**
     * Strict ISO parsing: the default SMART resolver would silently turn
     * 2026-02-30 into 2026-02-28 and invent a date, so impossible days are
     * rejected instead. Built from a proleptic YEAR because "yyyy"-style
     * patterns need an era under STRICT resolving and would reject valid days.
     */
    private val strictIso: DateTimeFormatter = DateTimeFormatterBuilder()
        .appendValue(ChronoField.YEAR, 4)
        .appendLiteral('-')
        .appendValue(ChronoField.MONTH_OF_YEAR, 2)
        .appendLiteral('-')
        .appendValue(ChronoField.DAY_OF_MONTH, 2)
        .toFormatter()
        .withResolverStyle(ResolverStyle.STRICT)

    fun parse(date: String?): LocalDate? = try {
        // A blank field means "unknown"; STRICT plus explicit checks reject
        // impossible days such as 2026-02-30 instead of normalising them.
        if (date == null || date.length != 10 || date.count { it == '-' } != 2) null
        else LocalDate.parse(date, strictIso)
    } catch (_: DateTimeParseException) {
        null
    }

    /**
     * Due-first ordering for known questions only. Unknown or malformed dates are
     * dropped rather than guessed, and the limit is applied after sorting.
     */
    fun dueItems(reviews: Map<String, String>, knownIds: Collection<String>, today: LocalDate, limit: Int = 3): List<ReviewEntry> {
        if (limit <= 0) return emptyList()
        val known = knownIds.toSet()
        return reviews.entries.asSequence()
            .mapNotNull { (id, raw) ->
                if (id !in known) return@mapNotNull null
                val date = parse(raw) ?: return@mapNotNull null
                // Dates far in the future are treated as a review that is not due yet,
                // never silently dropped, so a clock change cannot hide work for ever.
                ReviewEntry(id, date.toString(), !date.isAfter(today))
            }
            .sortedWith(compareByDescending<ReviewEntry> { it.due }.thenBy { it.dueDate }.thenBy { it.id })
            .take(limit)
            .toList()
    }

    fun activity(activity: Map<String, Int>, today: LocalDate): DailyActivity {
        val days = (CHART_DAYS - 1 downTo 0).map { offset ->
            val day = today.minusDays(offset.toLong()).toString()
            day to (activity[day] ?: 0).coerceAtLeast(0)
        }
        return DailyActivity(days)
    }

    fun streak(activity: Map<String, Int>, today: LocalDate): Int {
        var day = if ((activity[today.toString()] ?: 0) > 0) today else today.minusDays(1)
        var count = 0
        // A streak cannot be longer than the number of recorded active days.
        val recorded = activity.count { it.value > 0 }
        while (count < recorded && (activity[day.toString()] ?: 0) > 0) {
            count += 1
            day = day.minusDays(1)
        }
        return count
    }
}
