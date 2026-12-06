package id.cerdasku.ui

/** Indices are zero-based and refer only to steps of this exact question. */
data class ComparisonLink(
    val general: List<Int>,
    val quick: List<Int>,
    val how: String,
    val why: String,
    val speech: String? = null,
)

data class SolutionComparison(
    val id: String,
    val general: List<String>,
    val quick: List<String>,
    val condition: String,
    val answerText: String? = null,
    val links: List<ComparisonLink> = emptyList(),
    val generalTitle: String = "Penyelesaian teori umum",
    val quickTitle: String = "Trik penyelesaian cepat",
    val scope: String = "soal",
    val comparisonDepth: String = "summary",
    val conditionSpeech: String? = null,
    val answerSpeech: String? = null,
)

data class ComparisonStage(
    val title: String,
    val body: String,
    val general: List<Int> = emptyList(),
    val quick: List<Int> = emptyList(),
    val linked: Boolean = false,
)

/** Only explicitly authored and in-range links are highlighted together. */
fun SolutionComparison.validLinks(): List<ComparisonLink> = links.filter { link ->
    link.general.isNotEmpty() && link.general.distinct().size == link.general.size &&
        link.general.all { it in general.indices } &&
        link.quick.isNotEmpty() && link.quick.distinct().size == link.quick.size &&
        link.quick.all { it in quick.indices } && link.how.isNotBlank() && link.why.isNotBlank()
}

/** Detail is an explicit editorial claim, not inferred from the number of steps. */
fun SolutionComparison.hasDetailedExplanation(): Boolean = comparisonDepth == "detailed" &&
    links.size >= 2 && validLinks().size == links.size &&
    links.all { link -> link.speech?.let { it.isNotBlank() && it.length <= 2000 } == true }

data class SpeechSegment(val text: String, val stageIndex: Int)

/** Only read authored relationships; never fabricate a derivation from step order. */
fun SolutionComparison.speechSegments(): List<SpeechSegment> {
    val valid = validLinks()
    if (valid.isEmpty()) return emptyList()
    val firstLink = 1 + general.size + quick.size
    val segments = valid.mapIndexed { index, link ->
        val authored = link.speech?.takeIf { it.isNotBlank() && it.length <= 2000 }
        SpeechSegment(authored ?: "${link.how} ${link.why}", firstLink + index)
    }
    val spokenCondition = conditionSpeech?.takeIf { it.isNotBlank() && it.length <= 2000 } ?: condition
    val answer = answerText?.let { displayed ->
        val spoken = answerSpeech?.takeIf { it.isNotBlank() && it.length <= 2000 } ?: displayed
        " Kunci untuk diperiksa: $spoken."
    }.orEmpty()
    return segments + SpeechSegment("Batas berlaku: $spokenCondition$answer", stages().lastIndex)
}

fun SolutionComparison.stages(): List<ComparisonStage> {
    val validLinks = validLinks()
    return buildList {
        add(ComparisonStage("Mulai dari ${if (scope == "materi") "materi" else "soal"}", "Ikuti kedua cara, lalu perhatikan hubungan dan batas berlakunya."))
        general.forEachIndexed { index, step ->
            add(ComparisonStage("Cara umum · langkah ${index + 1}", step, general = listOf(index)))
        }
        quick.forEachIndexed { index, step ->
            add(ComparisonStage("Cara cepat · langkah ${index + 1}", step, quick = listOf(index)))
        }
        if (validLinks.isEmpty()) {
            add(ComparisonStage("Hubungan langkah belum tersedia", "Belum ada pemetaan khusus untuk soal atau materi ini. Bandingkan langkah dan tanyakan kepada guru."))
        } else {
            validLinks.forEachIndexed { index, link ->
                add(ComparisonStage("Hubungan kedua cara · ${index + 1}/${validLinks.size}", "Bagaimana: ${link.how} Mengapa: ${link.why}", link.general, link.quick, linked = true))
            }
        }
        add(ComparisonStage("Periksa batas berlaku", condition + (answerText?.let { " Kunci untuk diperiksa: $it." } ?: "")))
    }
}
