package id.cerdasku.data

import id.cerdasku.ui.ComparisonLink
import id.cerdasku.ui.CueStage
import id.cerdasku.ui.NarrationCue
import id.cerdasku.ui.SolutionComparison
import id.cerdasku.ui.audioDurationMatches
import id.cerdasku.ui.stageAtPosition
import id.cerdasku.ui.stageForCue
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
    fun authoredCuesFollowPlayerPositionIncludingSeeksAndLinkStages() {
        val comparison = sampleQuestions.single { it.id == "physics-fall" }.asTrick().asComparison()
        val cues = listOf(
            NarrationCue(0, CueStage.INTRO), NarrationCue(1_000, CueStage.GENERAL, 1),
            NarrationCue(3_000, CueStage.QUICK, 0), NarrationCue(5_000, CueStage.LINK, 0),
            NarrationCue(8_000, CueStage.CONDITION),
        )
        assertEquals(0, comparison.stageAtPosition(cues, 10_000, 0))
        assertEquals(2, comparison.stageAtPosition(cues, 10_000, 1_000))
        assertEquals(3, comparison.stageAtPosition(cues, 10_000, 3_200))
        assertEquals(4, comparison.stageAtPosition(cues, 10_000, 5_000))
        assertEquals(5, comparison.stageAtPosition(cues, 10_000, 9_000))
        assertEquals(2, comparison.stageAtPosition(cues, 10_000, 1_500)) // seek backward
        assertTrue(comparison.stages()[comparison.stageForCue(cues[3])!!].linked)
        assertEquals(null, comparison.stageAtPosition(cues, 10_000, -1))
    }

    @Test
    fun malformedTimingAndDurationMismatchNeverProduceAnAutomaticStage() {
        val comparison = sampleQuestions.single { it.id == "physics-fall" }.asTrick().asComparison()
        val intro = NarrationCue(0, CueStage.INTRO)
        val cases = listOf(
            emptyList(), listOf(NarrationCue(1, CueStage.INTRO)),
            listOf(intro, NarrationCue(0, CueStage.GENERAL, 0)),
            listOf(intro, NarrationCue(10_000, CueStage.GENERAL, 0)),
            listOf(intro, NarrationCue(1_000, CueStage.GENERAL, 99)),
            listOf(intro, NarrationCue(1_000, CueStage.LINK, 99)),
            listOf(NarrationCue(0, CueStage.INTRO, 0)),
        )
        cases.forEach { assertEquals(null, comparison.stageAtPosition(it, 10_000, 2_000)) }
        val invalidLinks = comparison.copy(links = listOf(ComparisonLink(listOf(99), listOf(0), "How", "Why")))
        assertEquals(null, invalidLinks.stageAtPosition(listOf(intro), 10_000, 0))
        assertTrue(audioDurationMatches(10_000, 10_500))
        assertFalse(audioDurationMatches(10_000, 12_000))
        assertFalse(audioDurationMatches(0, 10_000))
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
