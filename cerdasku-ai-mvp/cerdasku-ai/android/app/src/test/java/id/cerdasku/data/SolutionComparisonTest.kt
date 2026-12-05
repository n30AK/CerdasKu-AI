package id.cerdasku.data

import id.cerdasku.ui.ComparisonLink
import id.cerdasku.ui.SolutionComparison
import id.cerdasku.ui.stages
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SolutionComparisonTest {
    @Test
    fun physicsLinksExactStepsAndExplainsWhyTheQuickEquationWorks() {
        val question = sampleQuestions.single { it.id == "physics-fall" }
        val comparison = question.asTrick().asComparison()
        val stages = comparison.stages()
        assertEquals("physics-fall", comparison.id)
        assertEquals("3 s", comparison.answerText)
        assertEquals(2, comparison.general.size)
        assertTrue(stages[1].body.contains("h = ½gt²"))
        assertTrue(stages[3].body.contains("√(2h/g)"))
        val link = stages.single { it.linked }
        assertEquals(listOf(0, 1), link.general)
        assertEquals(listOf(0), link.quick)
        assertTrue(link.body.contains("Bagaimana:"))
        assertTrue(link.body.contains("Mengapa:"))
        assertTrue(link.body.contains("waktu"))
        assertTrue(stages.last().body.contains("hambatan udara"))
        assertTrue(stages.last().body.contains("3 s"))
    }

    @Test
    fun noRelationshipIsInventedForMissingOrInvalidMetadata() {
        val model = SolutionComparison(
            id = "example", general = listOf("Umum"), quick = listOf("Cepat"), condition = "Asumsi",
            links = listOf(ComparisonLink(listOf(5), listOf(0), "Bagaimana", "Mengapa")),
        )
        val stages = model.stages()
        assertFalse(stages.any { it.linked })
        assertTrue(stages.any { it.title.contains("belum tersedia") })
        assertTrue(stages.last().body.contains("Asumsi"))
        assertFalse(stages.last().body.contains("Kunci"))
    }

    @Test
    fun changingQuestionsCarriesTheCorrectComparisonAndRecordingKey() {
        val math = sampleQuestions.single { it.subject == "Matematika" }.asTrick().asComparison()
        val biology = sampleQuestions.single { it.subject == "Biologi" }.asTrick().asComparison()
        assertTrue(math.stages().single { it.linked }.body.contains("faktor"))
        assertTrue(biology.stages().single { it.linked }.body.contains("Punnett"))
        assertFalse(biology.stages().single { it.linked }.body.contains("faktorisasi"))
        assertTrue(math.id != biology.id)
    }
}
