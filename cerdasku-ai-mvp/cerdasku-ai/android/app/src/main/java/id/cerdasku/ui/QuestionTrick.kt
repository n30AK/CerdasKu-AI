package id.cerdasku.ui

/** A trick is carried with its exact source question, never chosen only by subject. */
data class QuestionTrick(
    val subject: String,
    val topic: String,
    val prompt: String,
    val steps: List<String>,
    val condition: String,
    val origin: String,
)
