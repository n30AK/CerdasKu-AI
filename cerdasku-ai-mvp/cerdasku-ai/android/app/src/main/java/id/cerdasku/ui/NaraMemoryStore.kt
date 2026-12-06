package id.cerdasku.ui

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Device-local and account-scoped; this store is not Supabase or encrypted storage. */
class NaraMemoryStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("nara-memory-v1", Context.MODE_PRIVATE)
    private val cache = mutableMapOf<String, NaraProfile>()

    private fun key(scope: String) = "profile:$scope"

    fun load(scope: String): NaraProfile {
        cache[scope]?.let { return it }
        val profile = runCatching {
            val raw = prefs.getString(key(scope), null) ?: return@runCatching NaraProfile()
            if (raw.length > 400_000) return@runCatching NaraProfile()
            val json = JSONObject(raw)
            if (json.optInt("version") != 1) return@runCatching NaraProfile()
            val items = json.optJSONArray("messages") ?: JSONArray()
            val messages = (0 until items.length()).mapNotNull { index ->
                val message = items.optJSONObject(index) ?: return@mapNotNull null
                val role = message.optString("role")
                val text = message.optString("text").take(2000)
                if (role in setOf("ai", "user") && text.isNotBlank()) NaraMessage(role, text) else null
            }.takeLast(80)
            NaraProfile(
                messages = messages.ifEmpty { NaraProfile().messages },
                format = json.optString("format").takeIf { it in NaraLogic.formats } ?: "campuran",
                origin = json.optString("origin").takeIf { it in setOf("awal", "pilihan", "percakapan") } ?: "awal",
                personalize = json.optBoolean("personalize", true),
                voiceEnabled = json.optBoolean("voiceEnabled", false),
                voiceName = json.optString("voiceName").take(200),
            )
        }.getOrElse { NaraProfile(durable = false) }
        cache[scope] = profile
        return profile
    }

    fun save(scope: String, profile: NaraProfile): NaraProfile {
        val saved = runCatching {
            val messages = JSONArray()
            profile.messages.takeLast(80).forEach { message ->
                messages.put(JSONObject().put("role", message.role).put("text", message.text.take(2000)))
            }
            val json = JSONObject().put("version", 1).put("messages", messages)
                .put("format", profile.format).put("origin", profile.origin)
                .put("personalize", profile.personalize).put("voiceEnabled", profile.voiceEnabled)
                .put("voiceName", profile.voiceName.take(200))
            prefs.edit().putString(key(scope), json.toString()).commit()
        }.getOrDefault(false)
        return profile.copy(durable = saved).also { cache[scope] = it }
    }

    fun forget(scope: String): NaraProfile {
        val removed = runCatching { prefs.edit().remove(key(scope)).commit() }.getOrDefault(false)
        return NaraProfile(durable = removed).also { cache[scope] = it }
    }
}
