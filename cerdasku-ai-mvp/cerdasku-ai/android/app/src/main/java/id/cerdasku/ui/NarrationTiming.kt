package id.cerdasku.ui

/** Timestamps are explicitly authored for this recording, not guessed from narration. */
enum class CueStage { INTRO, GENERAL, QUICK, LINK, CONDITION }
data class NarrationCue(val atMs: Long, val stage: CueStage, val index: Int? = null)

fun SolutionComparison.stageForCue(cue: NarrationCue): Int? {
    val validLinks = validLinks()
    // Do not shift link indices if even one authored relationship is malformed.
    if (validLinks.size != links.size) return null
    return when (cue.stage) {
        CueStage.INTRO -> if (cue.index == null) 0 else null
        CueStage.GENERAL -> cue.index?.takeIf { it in general.indices }?.let { 1 + it }
        CueStage.QUICK -> cue.index?.takeIf { it in quick.indices }?.let { 1 + general.size + it }
        CueStage.LINK -> cue.index?.takeIf { it in validLinks.indices }?.let { 1 + general.size + quick.size + it }
        CueStage.CONDITION -> if (cue.index == null) 1 + general.size + quick.size + maxOf(1, validLinks.size) else null
    }
}

/** Null means no safe synchronization: absent, malformed or out-of-range cues. */
fun SolutionComparison.stageAtPosition(cues: List<NarrationCue>, durationMs: Long, positionMs: Long): Int? {
    if (cues.isEmpty() || durationMs <= 0 || positionMs < 0 || cues.first().atMs != 0L) return null
    var previous = -1L
    var selected: Int? = null
    for (cue in cues) {
        val stage = stageForCue(cue) ?: return null
        if (cue.atMs <= previous || cue.atMs < 0 || cue.atMs >= durationMs) return null
        if (cue.atMs <= positionMs) selected = stage
        previous = cue.atMs
    }
    return selected
}

/** Small codec/container rounding is normal; larger mismatches disable timing. */
fun audioDurationMatches(expectedMs: Long, actualMs: Long): Boolean =
    expectedMs > 0 && actualMs > 0 && kotlin.math.abs(expectedMs - actualMs) <= maxOf(1_000L, expectedMs / 50L)
