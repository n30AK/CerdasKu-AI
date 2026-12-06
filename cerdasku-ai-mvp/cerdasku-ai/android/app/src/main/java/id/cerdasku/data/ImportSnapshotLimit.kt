package id.cerdasku.data

/**
 * The server stores jsonb::text, which adds a space after each structural
 * comma and colon. Guest snapshots contain ASCII catalogue IDs and numeric,
 * boolean or null fields, so this estimates their serialized UTF-8 size.
 * Never truncate a one-time import: the guest session must remain untouched.
 */
internal fun importSnapshotFits(json: String): Boolean {
    if (json.length > 130_000) return false
    var quoted = false
    var escaped = false
    var spaces = 0
    json.forEach { char ->
        if (quoted) {
            when {
                escaped -> escaped = false
                char == '\\' -> escaped = true
                char == '"' -> quoted = false
            }
        } else {
            when (char) {
                '"' -> quoted = true
                ',', ':' -> spaces++
            }
        }
    }
    return json.toByteArray(Charsets.UTF_8).size + spaces <= 131_072
}
