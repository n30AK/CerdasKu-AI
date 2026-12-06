package id.cerdasku.data

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ImportSnapshotLimitTest {
    @Test
    fun acceptsExactPostgresByteLimitAndRejectsTheNextByte() {
        // Golden sizes are cross-checked by catalog_import_jsonb_size_checks.sql.
        val questions = (1..627).joinToString(",") { i ->
            "\"question-example-${i.toString().padStart(8, '0')}\":{\"attempts\":1,\"correct\":1,\"firstCorrect\":true,\"lastAttempt\":\"2026-12-05\",\"nextReview\":\"2026-12-06\"}"
        }
        fun snapshot(firstCount: Long): String {
            val activity = (0 until 2579).joinToString(",") { i ->
                val day = LocalDate.of(2010, 1, 1).plusDays(i.toLong())
                "\"$day\":${if (i == 0) firstCount else 1}"
            }
            return "{\"version\":2,\"questions\":{$questions},\"activity\":{$activity},\"importedLegacy\":false}"
        }
        val exact = snapshot(100_000_000L)
        val over = snapshot(1_000_000_000L)
        assertEquals(119_012, exact.length)
        assertEquals(119_013, over.length)
        assertTrue(importSnapshotFits(exact))
        assertFalse(importSnapshotFits(over))
    }

    @Test
    fun respectsBothClientAndDatabaseLimitsWithoutCountingPunctuationInStrings() {
        assertTrue(importSnapshotFits("{\"a\":\"one, two: three\",\"q\":1}"))
        assertFalse(importSnapshotFits("\"" + "x".repeat(130_001) + "\""))
        // Compact JSON fits the client limit, but PostgreSQL's spaces do not.
        val manyNumbers = "[" + List(44_000) { "0" }.joinToString(",") + "]"
        assertTrue(manyNumbers.length < 130_000)
        assertFalse(importSnapshotFits(manyNumbers))
        // The database limit counts bytes rather than UTF-16 characters.
        assertFalse(importSnapshotFits("\"" + "é".repeat(70_000) + "\""))
    }
}
