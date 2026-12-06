package id.cerdasku.ui

/** Small pure rules shared by catalogue filtering and the topic-linked practice view. */
internal data class LearningLinkTarget(
    val id: String,
    val collection: String,
    val subject: String,
    val grade: String?,
    val track: String?,
)

internal fun catalogTrackMatches(filter: String, track: String?): Boolean = when (filter) {
    "Subtes SNBT 2026" -> track == "snbt-2026"
    "Latihan mapel umum" -> track != "snbt-2026"
    else -> filter == "Semua jalur"
}

/** Preserve the author's order; never show a broken, cross-subject or cross-track link. */
internal fun linkedPracticeIds(
    material: LearningLinkTarget,
    ids: List<String>,
    candidates: List<LearningLinkTarget>,
): List<String> {
    val byId = candidates.associateBy { it.id }
    return ids.distinct().filter { id ->
        val q = byId[id]
        q != null && q.collection == material.collection && q.subject == material.subject &&
            (material.collection != "sma" || q.grade == material.grade) &&
            (material.collection != "ptn" || q.track == material.track)
    }
}
