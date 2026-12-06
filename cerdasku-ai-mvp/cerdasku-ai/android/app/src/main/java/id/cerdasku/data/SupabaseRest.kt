package id.cerdasku.data

import id.cerdasku.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

/** Minimal Supabase Auth + PostgREST wrapper for the MVP. Never use a service-role key here. */
object SupabaseRest {
    private val baseUrl: String get() = BuildConfig.SUPABASE_URL.trimEnd('/')
    private val anonKey: String get() = BuildConfig.SUPABASE_ANON_KEY
    val isConfigured: Boolean get() = isHostedSupabaseOrigin(baseUrl) && anonKey.isNotBlank()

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
        body: Any? = null,
        prefer: String? = null,
    ): String = withContext(Dispatchers.IO) {
        check(isConfigured) { "Supabase belum dikonfigurasi. Isi SUPABASE_URL dan SUPABASE_ANON_KEY di local.properties." }
        val connection = (URL("$baseUrl$path").openConnection() as HttpURLConnection).apply {
            requestMethod = method
            // Do not forward credentials, tokens or account data to a redirect target.
            instanceFollowRedirects = false
            connectTimeout = 12_000
            readTimeout = 15_000
            setRequestProperty("apikey", anonKey)
            setRequestProperty("Authorization", "Bearer ${accessToken?.takeIf { it.isNotBlank() } ?: anonKey}")
            setRequestProperty("Accept", "application/json")
            if (prefer != null) setRequestProperty("Prefer", prefer)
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
            if (code !in 200..299) {
                val errorCode = runCatching {
                    val json = JSONObject(response)
                    json.optString("error_code").ifBlank { (json.opt("code") as? String).orEmpty() }.takeIf { it.isNotBlank() }
                }.getOrNull()
                throw AccountHttpException(code, errorCode)
            }
            response
        } finally {
            connection.disconnect()
        }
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

    /** Tokens are held in memory only; the account ViewModel survives rotation but not process death. */
    data class AuthSession(val userId: String, val email: String, val accessToken: String, val refreshToken: String, val expiresAtMillis: Long)

    private fun parseSession(json: JSONObject): AuthSession {
        val user = json.getJSONObject("user")
        val id = UUID.fromString(user.getString("id")).toString()
        val access = json.getString("access_token")
        val refresh = json.getString("refresh_token")
        require(access.isNotBlank() && refresh.isNotBlank()) { "Sesi akun tidak lengkap." }
        val seconds = json.optLong("expires_at", 0L)
        val expiry = if (seconds > 0) seconds * 1000 else System.currentTimeMillis() + json.optLong("expires_in", 3600L) * 1000
        return AuthSession(id, user.optString("email"), access, refresh, expiry)
    }

    suspend fun signInSession(email: String, password: String): AuthSession = parseSession(JSONObject(request(
        "POST", "/auth/v1/token?grant_type=password", body = JSONObject().put("email", email.trim()).put("password", password)
    )))

    /** Null means signup requires email confirmation; it is not a logged-in session. */
    suspend fun signUpSession(email: String, password: String): AuthSession? {
        val json = JSONObject(request("POST", "/auth/v1/signup", body = JSONObject().put("email", email.trim()).put("password", password)))
        return if (json.optString("access_token").isNotBlank() && json.optString("refresh_token").isNotBlank()) parseSession(json) else null
    }

    /** Email links use the Auth project's configured HTTPS Site URL. */
    suspend fun recoverPassword(email: String) {
        request("POST", "/auth/v1/recover", body = JSONObject().put("email", email.trim()))
    }

    suspend fun resendConfirmation(email: String) {
        request("POST", "/auth/v1/resend", body = JSONObject().put("type", "signup").put("email", email.trim()))
    }

    suspend fun refreshSession(session: AuthSession): AuthSession {
        val next = parseSession(JSONObject(request("POST", "/auth/v1/token?grant_type=refresh_token", body = JSONObject().put("refresh_token", session.refreshToken))))
        require(next.userId == session.userId) { "Sesi akun berubah. Masuk kembali." }
        return next
    }

    suspend fun signOutSession(accessToken: String) { request("POST", "/auth/v1/logout?scope=local", accessToken) }

    suspend fun fetchCatalogEvents(userId: String, accessToken: String, after: String?): JSONArray {
        val id = UUID.fromString(userId).toString()
        val cursor = after?.let { "&event_id=gt.${UUID.fromString(it)}" }.orEmpty()
        val path = "/rest/v1/catalog_practice_events?select=user_id,event_id,kind,question_id,correct,day,occurred_at,payload&user_id=eq.$id&order=event_id.asc&limit=250$cursor"
        return JSONArray(request("GET", path, accessToken))
    }

    suspend fun postCatalogEvents(accessToken: String, events: JSONArray) {
        request("POST", "/rest/v1/catalog_practice_events?on_conflict=user_id,event_id", accessToken, events,
            prefer = "resolution=ignore-duplicates,return=minimal")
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
