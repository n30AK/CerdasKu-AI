package id.cerdasku.data

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatterBuilder
import java.util.UUID

/** Account event cache contains no tokens or selected answers. Backup is disabled in the manifest. */
data class PracticeAccountState(
    val signedIn: Boolean = false,
    val userId: String? = null,
    val email: String = "",
    val progress: SessionProgress = SessionProgress(),
    val pending: Int = 0,
    val imported: Boolean = false,
    val canImport: Boolean = false,
    val durable: Boolean = true,
    val busy: Boolean = false,
    val syncing: Boolean = false,
    val status: String = "Mode tamu untuk sesi ini.",
)

class PracticeAccountViewModel(application: Application) : AndroidViewModel(application) {
    private val preferences = application.getSharedPreferences("catalog-practice-v1", Context.MODE_PRIVATE)
    private val memory = mutableMapOf<String, String>()
    private val isoMillis = DateTimeFormatterBuilder().appendInstant(3).toFormatter()
    private var durable = true
    private var session: SupabaseRest.AuthSession? = null // never persisted
    private var generation = 0
    private var pulled = false
    private var syncJob: Job? = null
    private var syncAgain = false
    /** Catalogue IDs the account may record; exposed for review filtering only. */
    val knownQuestionIds: Set<String> get() = knownIds
    private val knownIds: Set<String> = runCatching {
        val json = application.assets.open("exam-bank.json").bufferedReader().use { JSONObject(it.readText()) }
        val questions = json.getJSONArray("questions")
        (0 until questions.length()).map { questions.getJSONObject(it).getString("id") }.toSet() + sampleQuestions.map { it.id }
    }.getOrElse { sampleQuestions.map { it.id }.toSet() }
    private val connectivity = application.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) { viewModelScope.launch { if (session != null) sync() } }
    }
    private var callbackRegistered = false

    var state by mutableStateOf(PracticeAccountState())
        private set

    init {
        callbackRegistered = runCatching { connectivity.registerDefaultNetworkCallback(networkCallback); true }.getOrDefault(false)
    }
    override fun onCleared() {
        if (callbackRegistered) runCatching { connectivity.unregisterNetworkCallback(networkCallback) }
        super.onCleared()
    }

    private data class Entry(val row: JSONObject, val synced: Boolean)
    private fun prefix(userId: String) = "event:$userId:"
    private fun key(userId: String, eventId: String) = prefix(userId) + eventId
    private fun validId(id: String): Boolean = runCatching { UUID.fromString(id).toString() == id }.getOrDefault(false)
    private fun valid(row: JSONObject, userId: String): Boolean = runCatching {
        val eventId = row.getString("event_id")
        if (row.getString("user_id") != userId || !validId(eventId)) return@runCatching false
        Instant.parse(row.getString("occurred_at"))
        when (row.getString("kind")) {
            "attempt" -> eventId != userId && row.getString("question_id").matches(Regex("^[a-z0-9][a-z0-9-]{0,79}$")) &&
                row.get("correct") is Boolean && LocalDate.parse(row.getString("day")).toString() == row.getString("day") && row.isNull("payload")
            "import" -> eventId == userId && row.isNull("question_id") && row.isNull("correct") && row.isNull("day") &&
                row.getJSONObject("payload").optInt("version") == 2 && row.getJSONObject("payload").toString().length <= 130_000
            else -> false
        }
    }.getOrDefault(false)

    private fun entries(userId: String): List<Entry> {
        val values = preferences.all.filterKeys { it.startsWith(prefix(userId)) }.mapValues { it.value as? String }.toMutableMap()
        memory.filterKeys { it.startsWith(prefix(userId)) }.forEach { (key, value) -> values[key] = value }
        return values.values.mapNotNull { value ->
            runCatching {
                val wrapped = JSONObject(value ?: return@runCatching null)
                val row = wrapped.getJSONObject("row")
                if (valid(row, userId)) Entry(row, wrapped.optBoolean("synced")) else null
            }.getOrNull()
        }
    }

    private fun store(userId: String, rows: List<JSONObject>, synced: Boolean): Boolean {
        val validRows = rows.filter { valid(it, userId) }
        val values = validRows.associate { row ->
            key(userId, row.getString("event_id")) to JSONObject().put("row", row).put("synced", synced).toString()
        }
        val editor = preferences.edit()
        values.forEach { (key, value) -> editor.putString(key, value) }
        val saved = runCatching { editor.commit() }.getOrDefault(false)
        if (saved) values.keys.forEach { memory.remove(it) }
        else { durable = false; memory.putAll(values) }
        return saved
    }

    private fun aggregate(entries: List<Entry>): SessionProgress {
        var result = SessionProgress()
        entries.filter { it.row.optString("kind") == "import" }.forEach { item ->
            val questions = item.row.optJSONObject("payload")?.optJSONObject("questions") ?: return@forEach
            val rows = mutableListOf<String>()
            val keys = questions.keys()
            while (keys.hasNext()) {
                val id = keys.next()
                if (id !in knownIds) continue
                val counts = questions.optJSONObject(id) ?: continue
                val attempts = counts.optLong("attempts", -1)
                val correct = counts.optLong("correct", -1)
                if (attempts !in 0..Int.MAX_VALUE.toLong() || correct !in 0..attempts) continue
                val first = counts.optBoolean("firstCorrect") || correct > 0
                rows.add("$id|$attempts|$correct|${if (first) 1 else 0}")
            }
            result = result.merge(SessionProgress.restoreRows(rows))
        }
        entries.filter { it.row.optString("kind") == "attempt" }.forEach { item ->
            val id = item.row.optString("question_id")
            // Events are replayed in queue order, so the stored local day is
            // reused when present. Pre-existing events had no day recorded.
            if (id in knownIds) result = result.record(id, item.row.optBoolean("correct"), item.row.optString("day").ifBlank { null })
        }
        return result
    }

    private fun update(message: String = state.status, busy: Boolean = state.busy, syncing: Boolean = state.syncing) {
        val active = session
        if (active == null) {
            state = PracticeAccountState(status = message, busy = busy)
            return
        }
        val list = entries(active.userId)
        val imported = list.any { it.row.optString("kind") == "import" }
        state = PracticeAccountState(
            signedIn = true, userId = active.userId, email = active.email, progress = aggregate(list), pending = list.count { !it.synced },
            imported = imported, canImport = pulled && !imported, durable = durable,
            busy = busy, syncing = syncing, status = message,
        )
    }

    fun authenticate(email: String, password: String, signup: Boolean) {
        if (state.busy || session != null) return
        val currentGeneration = generation
        update(if (signup) "Mendaftarkan akun…" else "Memeriksa akun…", busy = true)
        viewModelScope.launch {
            try {
                val result = if (signup) SupabaseRest.signUpSession(email, password) else SupabaseRest.signInSession(email, password)
                if (generation != currentGeneration) return@launch
                if (result == null) {
                    update("Jika pendaftaran diterima, verifikasi email lalu kembali untuk masuk. Pengiriman bergantung pada konfigurasi proyek.", busy = false)
                } else {
                    session = result; pulled = false
                    update("Berhasil masuk. Menyelaraskan progres…", busy = false)
                    sync()
                }
            } catch (error: Exception) {
                if (generation == currentGeneration) update(accountErrorMessage(error), busy = false)
            }
        }
    }

    fun recoverPassword(email: String) = sendAccountEmail(email, recovery = true)
    fun resendConfirmation(email: String) = sendAccountEmail(email, recovery = false)

    private fun sendAccountEmail(email: String, recovery: Boolean) {
        if (state.busy || session != null) return
        val currentGeneration = generation
        update("Meminta email…", busy = true)
        viewModelScope.launch {
            try {
                if (recovery) SupabaseRest.recoverPassword(email) else SupabaseRest.resendConfirmation(email)
                if (generation == currentGeneration) update(
                    if (recovery) "Jika email terdaftar, tautan pemulihan akan dikirim. Periksa kotak masuk dan spam."
                    else "Jika akun perlu verifikasi, tautan akan dikirim. Periksa kotak masuk dan spam.", busy = false,
                )
            } catch (error: Exception) {
                if (generation == currentGeneration) update(accountErrorMessage(error), busy = false)
            }
        }
    }

    fun record(questionId: String, correct: Boolean, day: String = LocalDate.now().toString()) {
        val active = session ?: return
        if (questionId !in knownIds) return
        val row = JSONObject().put("user_id", active.userId).put("event_id", UUID.randomUUID().toString())
            .put("kind", "attempt").put("question_id", questionId).put("correct", correct)
            .put("day", day).put("occurred_at", isoMillis.format(Instant.now())).put("payload", JSONObject.NULL)
        val saved = store(active.userId, listOf(row), false)
        update(if (saved) "Ada latihan yang menunggu sinkronisasi." else "Progres hanya di memori sampai tersinkron; jangan tutup aplikasi.")
        sync()
    }

    fun importGuest(guest: SessionProgress) {
        val active = session ?: return
        if (!state.canImport) return
        if (guest.questions.isEmpty()) { update("Belum ada progres tamu untuk diimpor."); return }
        val questions = JSONObject()
        guest.questions.forEach { (id, count) ->
            if (id in knownIds) questions.put(id, JSONObject().put("attempts", count.attempts).put("correct", count.correct)
                .put("firstCorrect", count.firstCorrect)
                .put("lastAttempt", count.lastAttempt ?: JSONObject.NULL).put("nextReview", count.nextReview ?: JSONObject.NULL))
        }
        if (questions.length() == 0) { update("Belum ada progres tamu yang cocok dengan katalog untuk diimpor."); return }
        val payload = JSONObject().put("version", 2).put("questions", questions).put("activity", JSONObject()).put("importedLegacy", false)
        if (!importSnapshotFits(payload.toString())) {
            update("Ringkasan progres tamu terlalu besar untuk diimpor. Tidak ada data yang diimpor; progres tamu sesi tetap ada.")
            return
        }
        val row = JSONObject().put("user_id", active.userId).put("event_id", active.userId).put("kind", "import")
            .put("question_id", JSONObject.NULL).put("correct", JSONObject.NULL).put("day", JSONObject.NULL)
            .put("occurred_at", isoMillis.format(Instant.now())).put("payload", payload)
        val saved = store(active.userId, listOf(row), false)
        update(if (saved) "Impor disiapkan; progres tamu sesi tetap ada." else "Impor hanya di memori sampai tersinkron.")
        sync()
    }

    private fun clearAccountCache(userId: String): Boolean {
        accountCacheKeys(memory.keys, userId).forEach { memory.remove(it) }
        return runCatching {
            val editor = preferences.edit()
            accountCacheKeys(preferences.all.keys, userId).forEach { editor.remove(it) }
            editor.commit() && accountCacheKeys(preferences.all.keys, userId).isEmpty()
        }.getOrDefault(false)
    }

    fun signOut(clearLocal: Boolean = false, naraRemoved: Boolean = true) {
        val previous = session ?: return
        // Invalidate and cancel the old sync before removing its cache. All sync
        // continuations also check the generation before writing account data.
        generation++; val signOutGeneration = generation
        syncJob?.cancel(); syncJob = null
        session = null; pulled = false; syncAgain = false
        val cacheRemoved = !clearLocal || clearAccountCache(previous.userId)
        val message = if (!cacheRemoved || !naraRemoved)
            "Sebagian data lokal mungkin belum terhapus. Hapus data aplikasi di pengaturan perangkat. Data cloud tidak dihapus."
        else if (clearLocal) "Keluar lokal; cache progres dan Nara akun ini dihapus. Data cloud tetap ada."
        else "Keluar lokal. Cache akun tetap terpisah untuk masuk kembali."
        update(message, busy = false, syncing = false)
        viewModelScope.launch {
            val revoked = runCatching { SupabaseRest.signOutSession(previous.accessToken) }.isSuccess
            if (!revoked && generation == signOutGeneration && session == null) update(state.status + " Sesi server belum berhasil dicabut.")
        }
    }

    fun sync() {
        val current = session ?: return
        if (syncJob?.isActive == true) { syncAgain = true; return }
        val epoch = generation
        syncJob = viewModelScope.launch {
            var succeeded: Boolean
            do {
                syncAgain = false
                succeeded = syncOnce(current.userId, epoch)
            } while (succeeded && syncAgain && generation == epoch && session?.userId == current.userId)
        }
    }

    private suspend fun syncOnce(userId: String, epoch: Int): Boolean {
        fun active() = generation == epoch && session?.userId == userId
        update("Menyelaraskan progres akun…", syncing = true)
        return try {
            var current = session ?: return false
            if (current.expiresAtMillis <= System.currentTimeMillis() + 60_000) {
                current = SupabaseRest.refreshSession(current)
                if (!active()) return false
                session = current
            }
            pull(userId, current.accessToken, epoch)
            if (!active()) return false
            val pending = entries(userId).filter { !it.synced }.map { it.row }
            pending.chunked(100).forEach { batch ->
                if (!active()) return false
                SupabaseRest.postCatalogEvents(current.accessToken, JSONArray(batch))
                if (!active()) return false
                store(userId, batch, true)
            }
            pull(userId, current.accessToken, epoch)
            if (!active()) return false
            pulled = true
            update("Progres akun tersinkron. Latihan contoh bukan nilai resmi.", syncing = false)
            true
        } catch (_: Exception) {
            if (active()) update("Sinkronisasi belum berhasil. Progres yang tersimpan tetap di perangkat; coba lagi saat online.", syncing = false)
            false
        }
    }

    private suspend fun pull(userId: String, token: String, epoch: Int) {
        var cursor: String? = null
        repeat(1000) {
            if (generation != epoch || session?.userId != userId) return
            val page = SupabaseRest.fetchCatalogEvents(userId, token, cursor)
            if (generation != epoch || session?.userId != userId) return
            val rows = (0 until page.length()).map { page.getJSONObject(it) }
            require(rows.all { valid(it, userId) }) { "Data progres server tidak valid." }
            store(userId, rows, true) // server wins an ID collision
            if (page.length() < 250) return
            val next = rows.last().getString("event_id")
            require(next != cursor) { "Halaman progres tidak valid." }
            cursor = next
        }
        error("Terlalu banyak halaman progres.")
    }
}
