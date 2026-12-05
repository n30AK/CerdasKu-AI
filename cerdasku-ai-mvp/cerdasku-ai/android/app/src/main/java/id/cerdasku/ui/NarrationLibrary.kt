package id.cerdasku.ui

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/** Build-time checks bind these assets to the current catalogue and record review/rights metadata. */
data class BundledNarration(
    val file: String,
    val narrator: String,
    val license: String,
    val transcript: String,
    val durationMs: Long,
    val cues: List<NarrationCue>,
)

private val safeAudioPath = Regex("^human-audio/[a-z0-9][a-z0-9._-]{0,100}\\.(mp3|wav|ogg|m4a|aac|flac)$", RegexOption.IGNORE_CASE)

private fun JSONObject.exactLong(name: String): Long {
    val value = get(name)
    require(value is Int || value is Long)
    return (value as Number).toLong()
}

private fun readCues(rows: JSONArray): List<NarrationCue> = (0 until rows.length()).map { index ->
    val cue = rows.getJSONObject(index)
    val stage = CueStage.valueOf(cue.getString("stage").uppercase(Locale.ROOT))
    val step = if (cue.has("index")) cue.exactLong("index").also { require(it in 0..Int.MAX_VALUE.toLong()) }.toInt() else null
    NarrationCue(cue.exactLong("atMs"), stage, step)
}

/** Invalid or unavailable manifest entries stay unavailable; no synthetic replacement is used. */
fun loadNarrationLibrary(context: Context): Map<RecordingKey, BundledNarration> = runCatching {
    val root = JSONObject(context.assets.open("human-audio.json").bufferedReader(Charsets.UTF_8).use { it.readText() })
    require(root.getInt("schemaVersion") == 1)
    val rows = root.getJSONArray("recordings")
    val entries = (0 until rows.length()).mapNotNull { index ->
        runCatching {
            val row = rows.getJSONObject(index)
            val id = row.getString("itemId")
            require(id.matches(Regex("^[a-z0-9][a-z0-9-]{0,79}$")))
            val side = when (row.getString("side")) { "general" -> AudioSide.GENERAL; "quick" -> AudioSide.QUICK; else -> error("side") }
            val file = row.getString("file")
            require(safeAudioPath.matches(file) && !file.contains(".."))
            val narrator = row.getString("narrator")
            val license = row.getString("license")
            val rights = row.getString("rights")
            val transcript = row.getString("transcript")
            val review = row.getJSONObject("review")
            require(row.getString("voiceOrigin") == "human" && narrator.isNotBlank() && license.isNotBlank() && rights.isNotBlank() && transcript.isNotBlank())
            require(review.getString("status") == "verified" && review.getString("reviewer").isNotBlank() && review.getString("reviewedAt").isNotBlank())
            val duration = row.exactLong("durationMs")
            require(duration in 1..(30 * 60 * 1000L))
            // A malformed cue list does not prevent manual listening, but can never drive highlights.
            val cues = runCatching { readCues(row.getJSONArray("cues")) }.getOrDefault(emptyList())
            RecordingKey(id, side) to BundledNarration(file, narrator, license, transcript, duration, cues)
        }.getOrNull()
    }
    // Ambiguous duplicate keys are not published even if a hand-edited manifest bypassed the build guard.
    entries.groupBy({ it.first }, { it.second }).filterValues { it.size == 1 }.mapValues { it.value.single() }
}.getOrDefault(emptyMap())
