package id.cerdasku.data

import id.cerdasku.ui.ComparisonLink
import id.cerdasku.ui.CueStage
import id.cerdasku.ui.NarrationCue
import id.cerdasku.ui.QuestionTrick
import id.cerdasku.ui.SolutionComparison
import id.cerdasku.ui.audioDurationMatches
import id.cerdasku.ui.stageAtPosition
import id.cerdasku.ui.stageForCue
import id.cerdasku.ui.stages
import id.cerdasku.ui.hasDetailedExplanation
import id.cerdasku.ui.speechSegments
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
    fun authoredSpeechIsSequencedAgainstTheActualLinkedStagesAndCondition() {
        val math = sampleQuestions.single { it.id == "math-quadratic" }.asTrick().asComparison()
        assertTrue(math.hasDetailedExplanation())
        val segments = math.speechSegments()
        assertEquals(4, segments.size)
        assertEquals(listOf(4, 5, 6, 7), segments.map { it.stageIndex })
        assertTrue(segments[0].text.contains("dikurangi dua"))
        assertTrue(segments[1].text.contains("negatif b dibagi a"))
        assertTrue(segments[2].text.contains("akar-akarnya adalah dua dan tiga"))
        assertTrue(segments.last().text.contains("Batas berlaku"))
        assertTrue(segments.last().text.contains("2 dan 3"))
        val withSpokenCondition = math.copy(conditionSpeech = "Koefisien utama a harus tidak nol.")
        assertTrue(withSpokenCondition.speechSegments().last().text.contains("a harus tidak nol"))
        assertTrue(withSpokenCondition.speechSegments().last().text.contains("2 dan 3"))
        segments.dropLast(1).forEach { assertTrue(math.stages()[it.stageIndex].linked) }

        val physics = sampleQuestions.single { it.id == "physics-fall" }.asTrick().asComparison()
        assertFalse(physics.hasDetailedExplanation())
        assertTrue(physics.speechSegments()[0].text.contains("Menyusun ulang"))
        assertEquals(physics.stages().lastIndex, physics.speechSegments().last().stageIndex)
    }

    @Test
    fun malformedOrUnwrittenSpeechDoesNotPretendToBeACompleteDerivation() {
        val math = sampleQuestions.single { it.id == "math-quadratic" }.asTrick().asComparison()
        val missingSpeech = math.copy(links = math.links.mapIndexed { index, link -> if (index == 0) link.copy(speech = null) else link })
        assertFalse(missingSpeech.hasDetailedExplanation())
        assertTrue(missingSpeech.speechSegments()[0].text.contains(missingSpeech.links[0].why))
        val invalid = math.copy(links = listOf(ComparisonLink(listOf(99), listOf(0), "How", "Why", "Speech")))
        assertFalse(invalid.hasDetailedExplanation())
        assertTrue(invalid.speechSegments().isEmpty())
        val absent = math.copy(links = emptyList())
        assertTrue(absent.speechSegments().isEmpty())
    }

    @Test
    fun authoredSpokenAnswerSurvivesContextAndDoesNotChangeTheDisplayedAnswer() {
        val trick = QuestionTrick(
            subject = "Literasi Bahasa Inggris", topic = "Reference", prompt = "What does it refer to?",
            steps = listOf("Cari rujukan"), condition = "Gunakan konteks", origin = "PTN", id = "sample",
            general = listOf("Periksa kalimat"), answerText = "B. The new filter",
            links = listOf(ComparisonLink(listOf(0), listOf(0), "Cari rujukan", "Cocokkan makna", "Penyaring baru.")),
            conditionSpeech = "Periksa makna kalimat.", answerSpeech = "B, penyaring baru",
        )
        val comparison = trick.asComparison()
        assertTrue(comparison.stages().last().body.contains("B. The new filter"))
        assertTrue(comparison.speechSegments().last().text.contains("B, penyaring baru"))
        assertFalse(comparison.speechSegments().last().text.contains("The new filter"))
        assertTrue(comparison.speechSegments().last().text.contains("Periksa makna kalimat"))
        assertTrue(comparison.copy(answerSpeech = "").speechSegments().last().text.contains("B. The new filter"))
        assertFalse(comparison.copy(answerText = null).speechSegments().last().text.contains("Kunci"))
    }

    @Test
    fun changingQuestionsCarriesTheCorrectComparisonAndRecordingKey() {
        val math = sampleQuestions.single { it.subject == "Matematika" }.asTrick().asComparison()
        val biology = sampleQuestions.single { it.subject == "Biologi" }.asTrick().asComparison()
        assertEquals(3, math.stages().count { it.linked })
        assertTrue(math.stages().first { it.linked }.body.contains("faktor"))
        assertTrue(biology.stages().single { it.linked }.body.contains("Punnett"))
        assertFalse(biology.stages().single { it.linked }.body.contains("faktorisasi"))
        assertTrue(math.id != biology.id)
    }
}
