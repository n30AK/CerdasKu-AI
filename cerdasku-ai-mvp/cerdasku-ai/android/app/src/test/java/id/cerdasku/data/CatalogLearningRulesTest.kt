package id.cerdasku.data

import id.cerdasku.ui.LearningLinkTarget
import id.cerdasku.ui.catalogTrackMatches
import id.cerdasku.ui.linkedPracticeIds
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CatalogLearningRulesTest {
    @Test fun filtersSeparateModernSnbtFromGeneralSubjects() {
        assertTrue(catalogTrackMatches("Subtes SNBT 2026", "snbt-2026"))
        assertFalse(catalogTrackMatches("Subtes SNBT 2026", null))
        assertTrue(catalogTrackMatches("Latihan mapel umum", null))
        assertFalse(catalogTrackMatches("Latihan mapel umum", "snbt-2026"))
        assertTrue(catalogTrackMatches("Semua jalur", null))
        assertFalse(catalogTrackMatches("jalur tidak dikenal", null))
    }

    @Test fun linksKeepOrderAndRejectMissingWrongGradeSubjectCollectionOrTrack() {
        val lesson = LearningLinkTarget("lesson", "sma", "Matematika", "XI", null)
        val rows = listOf(
            LearningLinkTarget("valid-a", "sma", "Matematika", "XI", null),
            LearningLinkTarget("valid-b", "sma", "Matematika", "XI", null),
            LearningLinkTarget("grade", "sma", "Matematika", "X", null),
            LearningLinkTarget("subject", "sma", "Fisika", "XI", null),
            LearningLinkTarget("collection", "osn", "Matematika", null, null),
        )
        assertEquals(listOf("valid-b", "valid-a"), linkedPracticeIds(lesson, listOf("valid-b", "missing", "grade", "subject", "collection", "valid-a", "valid-b"), rows))
        val snbt = LearningLinkTarget("lesson", "ptn", "Penalaran Umum", null, "snbt-2026")
        val targets = listOf(LearningLinkTarget("modern", "ptn", "Penalaran Umum", null, "snbt-2026"), LearningLinkTarget("legacy", "ptn", "Penalaran Umum", null, null))
        assertEquals(listOf("modern"), linkedPracticeIds(snbt, listOf("legacy", "modern"), targets))
    }
}
