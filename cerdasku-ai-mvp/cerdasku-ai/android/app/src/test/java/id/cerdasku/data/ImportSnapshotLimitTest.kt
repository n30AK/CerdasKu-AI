package id.cerdasku.data

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ImportSnapshotLimitTest {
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
