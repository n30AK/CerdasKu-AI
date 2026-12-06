package id.cerdasku.ui

/** A solution is carried with its exact source question, never chosen only by subject. */
data class QuestionTrick(
    val subject: String,
    val topic: String,
    val prompt: String,
    val steps: List<String>,
    val condition: String,
    val origin: String,
    val id: String,
    val general: List<String>,
    val answerText: String?,
    val links: List<ComparisonLink>,
    val comparisonDepth: String = "summary",
    val conditionSpeech: String? = null,
    val answerSpeech: String? = null,
) {
    fun asComparison() = SolutionComparison(id, general, steps, condition, answerText, links,
        comparisonDepth = comparisonDepth, conditionSpeech = conditionSpeech, answerSpeech = answerSpeech)
}
