package id.cerdasku.ui

import id.cerdasku.data.SessionProgress
import java.util.Locale

/** Local examples only; preferences are choices, not diagnoses or fixed traits. */
data class NaraMessage(val role: String, val text: String)
data class NaraProfile(
    val messages: List<NaraMessage> = listOf(NaraMessage("ai", NaraLogic.GREETING)),
    val format: String = "campuran",
    val origin: String = "awal",
    val personalize: Boolean = true,
    val voiceEnabled: Boolean = false,
    val voiceName: String = "",
    val durable: Boolean = true,
)

object NaraLogic {
    const val GREETING = "Hai! Aku Nara. Apa yang ingin kamu pahami? Kita bisa mulai dari contoh, langkah kecil, atau pertanyaan untuk mengingat kembali."
    val formats = listOf("campuran", "bertahap", "analogi", "latihan")
    private val negative = Regex("\\b(tidak|bukan|jangan|kurang|enggak|nggak)\\b")
    private val positive = Regex("\\b(suka|butuh|mau|ingin|lebih paham|lebih mengerti|lebih mudah|tolong)\\b")

    fun detectPreference(text: String): String? {
        val value = text.lowercase(Locale.forLanguageTag("id-ID")).replace(Regex("\\s+"), " ").trim()
        if (negative.containsMatchIn(value) || !positive.containsMatchIn(value)) return null
        return when {
            Regex("\\b(analogi|perumpamaan|ibarat|contoh nyata|visual|gambar|diagram|sketsa)\\b").containsMatchIn(value) -> "analogi"
            Regex("\\b(langkah|bertahap|runtut|pelan-pelan)\\b").containsMatchIn(value) -> "bertahap"
            Regex("\\b(latihan|kuis|pertanyaan|uji|coba soal)\\b").containsMatchIn(value) -> "latihan"
            else -> null
        }
    }

    fun add(profile: NaraProfile, role: String, text: String): NaraProfile {
        require(role == "ai" || role == "user")
        val safeText = text.trim().take(2000)
        require(safeText.isNotEmpty())
        val detected = if (role == "user" && profile.personalize) detectPreference(safeText) else null
        return profile.copy(
            messages = (profile.messages + NaraMessage(role, safeText)).takeLast(80),
            format = detected ?: profile.format,
            origin = if (detected != null) "percakapan" else profile.origin,
        )
    }

    fun reply(text: String, profile: NaraProfile, context: QuestionTrick?, progress: SessionProgress): String {
        val normalized = text.lowercase(Locale.forLanguageTag("id-ID")).replace("trick", "trik")
            .replace(Regex("[^\\p{L}\\p{N}\\s]"), " ").replace(Regex("\\s+"), " ").trim()
        val trick = Regex("^(?:(?:saya|ingin|mau|tolong|mohon|minta|ada|apa|bagaimana|bisa) )*(?:trik cepat|cara cepat|trik)(?: (?:dong|ini|soal ini|untuk soal ini|soal tersebut))*$").matches(normalized)
        val explanation = Regex("^(?:(?:tolong|mohon|bisa) )?jelaskan (?:langkah )?soal (?:ini|tersebut)$").matches(normalized)
        if (trick || explanation) {
            val q = context ?: return "Belum ada soal aktif. Pilih soal dari latihan untuk membahasnya bersama."
            val heading = "Untuk soal ${q.subject} · ${q.topic}:\n${q.prompt}\n\n"
            val steps = q.general.mapIndexed { index, step -> "${index + 1}. $step" }.joinToString("\n")
            val quick = "Trik cepat: ${q.steps.joinToString(" ")}\nBatas berlaku: ${q.condition}"
            if (trick) return heading + (if (profile.format == "bertahap") "$steps\n\n" else "") + quick + "\nApa alasan cara ini berlaku?"
            return heading + when (profile.format) {
                "latihan" -> "Sebelum melihat seluruh jawaban, apa langkah awalmu? Petunjuk: ${q.general.firstOrNull().orEmpty()}\nPeriksa langkah visual di halaman Trik."
                "analogi" -> "Bayangkan langkah ini seperti peta menuju jawaban:\n$steps\nBandingkan dengan jalan pintas di halaman Trik."
                "bertahap" -> "$steps\nJelaskan kembali satu langkah dengan bahasamu sendiri."
                else -> "$steps\n\n$quick\nLangkah mana yang ingin kamu periksa lagi?"
            }
        }
        if (normalized == "jelaskan persamaan kuadrat dengan sederhana") return "Contoh konsep, bukan jawaban soal aktif: x² − 5x + 6 = 0 dapat difaktorkan menjadi (x − 2)(x − 3) = 0. Akarnya 2 dan 3."
        if (normalized == "ajak aku mengingat tanpa melihat jawaban") return if (context == null)
            "Pilih satu topik, tutup pembahasan, dan coba jelaskan ide utamanya dengan kata-katamu sendiri."
        else "Tanpa melihat pembahasan, apa ide awalmu untuk soal ${context.topic}? Jelaskan dengan kata-katamu, lalu periksa langkah visualnya."
        if (normalized == "bantu aku melihat progres latihanku") return if (progress.attempts == 0L)
            "Belum ada percobaan pada profil ini. Pilih satu soal untuk memulai."
        else "Tercatat ${progress.correct} benar dari ${progress.attempts} percobaan. Hitungan contoh bukan diagnosis atau ukuran penguasaan. Pilih satu soal menantang dan periksa pembahasannya."
        if (normalized == "bantu aku memeriksa klaim dan bukti") return "Pisahkan klaim, bukti, sumber, dan penjelasan lain. Mode lokal belum dapat meneliti internet atau memverifikasi klaim bebas."
        if (detectPreference(text) != null) return if (profile.personalize)
            "Aku mendengar permintaanmu. Pilihan format saat ini: ${profile.format}. Pilih soal agar kita dapat membahasnya; kamu bisa mengubah pilihan kapan saja."
        else "Penyesuaian otomatis sedang nonaktif. Kamu tetap bisa memilih format secara langsung."
        return "Mode lokal belum dapat menyelesaikan soal bebas. Pilih soal latihan, lalu minta penjelasan atau trik untuk soal itu. Periksa jawaban dengan guru."
    }
}
