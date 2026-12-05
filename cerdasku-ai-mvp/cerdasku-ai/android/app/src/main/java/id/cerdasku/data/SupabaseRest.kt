package id.cerdasku.data

import id.cerdasku.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** Minimal Supabase Auth + PostgREST wrapper for the MVP. Never use a service-role key here. */
object SupabaseRest {
    private val baseUrl: String get() = BuildConfig.SUPABASE_URL.trimEnd('/')
    private val anonKey: String get() = BuildConfig.SUPABASE_ANON_KEY
    val isConfigured: Boolean get() = baseUrl.startsWith("https://") && anonKey.isNotBlank()

    data class Subject(val id: String, val name: String, val icon: String, val color: String)
    data class Question(
        val id: String,
        val topicId: String,
        val prompt: String,
        val options: List<String>,
        val difficulty: Int,
    )
    data class Submission(
        val correct: Boolean,
        val correctAnswer: String,
        val explanation: String,
        val trickId: String?,
        val xpEarned: Int,
        val nextReview: String,
    )

    private suspend fun request(
        method: String,
        path: String,
        accessToken: String? = null,
        body: JSONObject? = null,
    ): String = withContext(Dispatchers.IO) {
        check(isConfigured) { "Supabase belum dikonfigurasi. Isi SUPABASE_URL dan SUPABASE_ANON_KEY di local.properties." }
        val connection = (URL("$baseUrl$path").openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 12_000
            readTimeout = 15_000
            setRequestProperty("apikey", anonKey)
            setRequestProperty("Authorization", "Bearer ${accessToken?.takeIf { it.isNotBlank() } ?: anonKey}")
            setRequestProperty("Accept", "application/json")
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }
        try {
            if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val response = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) throw IOException("Supabase mengembalikan HTTP $code: ${safeMessage(response)}")
            response
        } finally {
            connection.disconnect()
        }
    }

    private fun safeMessage(response: String): String = try {
        val json = JSONObject(response)
        json.optString("msg").ifBlank { json.optString("message") }.ifBlank { "Permintaan gagal." }
    } catch (_: Exception) {
        "Permintaan gagal. Periksa koneksi dan konfigurasi Supabase."
    }

    suspend fun signUp(email: String, password: String, fullName: String): String? {
        val body = JSONObject()
            .put("email", email.trim())
            .put("password", password)
            .put("data", JSONObject().put("full_name", fullName.trim()))
        val response = request("POST", "/auth/v1/signup", body = body)
        return JSONObject(response).optString("access_token").takeIf { it.isNotBlank() }
    }

    suspend fun signIn(email: String, password: String): String {
        val body = JSONObject().put("email", email.trim()).put("password", password)
        val response = request("POST", "/auth/v1/token?grant_type=password", body = body)
        return JSONObject(response).optString("access_token").takeIf { it.isNotBlank() }
            ?: throw IOException("Login berhasil tetapi access token tidak ditemukan.")
    }

    suspend fun fetchSubjects(accessToken: String): List<Subject> {
        val response = request("GET", "/rest/v1/subjects?select=id,name,icon,color&order=sort_order.asc", accessToken)
        val rows = JSONArray(response)
        return (0 until rows.length()).map { index ->
            val row = rows.getJSONObject(index)
            Subject(row.optString("id"), row.optString("name"), row.optString("icon", "📚"), row.optString("color", "#4F46E5"))
        }
    }

    /** Safe RPC returns prompt/options but intentionally omits the answer key. */
    suspend fun getQuestion(questionId: String, accessToken: String): Question? {
        val body = JSONObject().put("p_question_id", questionId)
        val rows = JSONArray(request("POST", "/rest/v1/rpc/get_question_for_student", accessToken, body))
        if (rows.length() == 0) return null
        val row = rows.getJSONObject(0)
        val optionKeys = listOf("option_a", "option_b", "option_c", "option_d", "option_e")
        return Question(
            id = row.optString("id"),
            topicId = row.optString("topic_id"),
            prompt = row.optString("question_text"),
            options = optionKeys.map { row.optString(it) }.filter { it.isNotBlank() },
            difficulty = row.optInt("difficulty", 1),
        )
    }

    /** Grading and XP are performed in Postgres, never in the client. */
    suspend fun submitAnswer(questionId: String, answer: String, timeSpentSeconds: Int, accessToken: String): Submission {
        val body = JSONObject()
            .put("p_question_id", questionId)
            .put("p_answer", answer.uppercase())
            .put("p_time_spent", timeSpentSeconds)
        val rows = JSONArray(request("POST", "/rest/v1/rpc/submit_answer", accessToken, body))
        if (rows.length() == 0) throw IOException("Jawaban belum tercatat.")
        val row = rows.getJSONObject(0)
        return Submission(
            correct = row.optBoolean("is_correct"),
            correctAnswer = row.optString("correct_answer"),
            explanation = row.optString("explanation"),
            trickId = row.optString("trick_id").takeIf { it.isNotBlank() && it != "null" },
            xpEarned = row.optInt("xp_earned"),
            nextReview = row.optString("next_review"),
        )
    }
}
