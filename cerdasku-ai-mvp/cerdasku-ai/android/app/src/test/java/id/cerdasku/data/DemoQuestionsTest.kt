package id.cerdasku.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DemoQuestionsTest {
    @Test
    fun shortPracticeCoversEveryHomeCardAndSharedWebQuestion() {
        assertEquals(listOf("math-quadratic", "physics-fall", "biology-genetics", "literacy-evidence"), sampleQuestions.map { it.id })
        assertEquals("Literasi", sampleQuestions[3].subject)
        assertEquals("Apakah ada bukti dan faktor lain yang dikendalikan", sampleQuestions[3].options[sampleQuestions[3].correct])
    }

    @Test
    fun physicsTrickKeepsTheExactProblemAndNeverUsesAlgebra() {
        val physics = sampleQuestions.single { it.subject == "Fisika" }
        val context = physics.asTrick()
        assertEquals("Fisika", context.subject)
        assertEquals(physics.topic, context.topic)
        assertEquals(physics.prompt, context.prompt)
        assertEquals(listOf(physics.trick), context.steps)
        assertTrue(context.steps.single().contains("√(2h/g)"))
        assertTrue(context.steps.single().contains("= 3 s"))
        assertTrue(context.condition.contains("diam"))
        assertFalse(context.steps.joinToString().contains("persamaan kuadrat", ignoreCase = true))
    }

    @Test
    fun switchingQuestionsCarriesTheirOwnTrickAndCondition() {
        val math = sampleQuestions.single { it.subject == "Matematika" }.asTrick()
        val biology = sampleQuestions.single { it.subject == "Biologi" }.asTrick()
        assertTrue(math.steps.single().contains("faktor"))
        assertTrue(biology.steps.single().contains("Punnett"))
        assertEquals("Demo", biology.origin)
        assertFalse(biology.steps.single().contains("faktor"))
        sampleQuestions.forEach { question ->
            val context = question.asTrick()
            assertEquals(question.prompt, context.prompt)
            assertEquals(question.trickCondition, context.condition)
            assertTrue(question.correct in question.options.indices)
        }
    }
}
