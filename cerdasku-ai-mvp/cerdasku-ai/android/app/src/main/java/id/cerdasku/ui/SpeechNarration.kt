package id.cerdasku.ui

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale

enum class SpeechAvailability { INITIALIZING, READY, LANGUAGE_UNAVAILABLE, ENGINE_UNAVAILABLE }
enum class SpeechPlayback { IDLE, LOADING, PLAYING, PAUSED }
data class SpeechVoiceOption(val name: String, val language: String, val networkRequired: Boolean)

/** A single platform TTS engine shared across comparisons; all state changes are on the main thread. */
class SpeechNarrationController(context: Context) {
    private val appContext = context.applicationContext
    private val handler = Handler(Looper.getMainLooper())
    private val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val attributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
    private val focusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        .setAudioAttributes(attributes)
        .setOnAudioFocusChangeListener({ change ->
            if (change < 0) handler.post { pause("Narasi dijeda karena audio lain digunakan. Lanjutkan mengulang bagian ini dari awal.") }
        }, handler)
        .build()
    private val locale = Locale("id", "ID")
    private var engine: TextToSpeech? = null
    private var initialized = false
    private var closed = false
    private var hasFocus = false
    private var serial = 0L
    private var initGeneration = 0L
    private val tutorQueue = TutorSpeechQueue()
    private var pendingUtterance: String? = null
    private var segments: List<SpeechSegment> = emptyList()
    private var position = 0

    var availability by mutableStateOf(SpeechAvailability.INITIALIZING)
        private set
    var voiceOptions by mutableStateOf<List<SpeechVoiceOption>>(emptyList())
        private set
    var playback by mutableStateOf(SpeechPlayback.IDLE)
        private set
    var activeId by mutableStateOf<String?>(null)
        private set
    var stageIndex by mutableIntStateOf(-1)
        private set
    var noticeId by mutableStateOf<String?>(null)
        private set
    var notice by mutableStateOf("")
        private set

    init { initializeEngine() }

    private fun initializeEngine() {
        if (closed) return
        val generation = ++initGeneration
        initialized = false
        availability = SpeechAvailability.INITIALIZING
        voiceOptions = emptyList()
        runCatching { engine?.shutdown() }
        engine = null
        try {
            engine = TextToSpeech(appContext) { status ->
                // Posting also handles engines that invoke the callback before the constructor returns.
                handler.post {
                    if (closed || generation != initGeneration) return@post
                    val tts = engine
                    if (status != TextToSpeech.SUCCESS || tts == null) {
                        availability = SpeechAvailability.ENGINE_UNAVAILABLE
                        if (tutorQueue.hasPending()) stop("Mesin text-to-speech tidak tersedia. Periksa pengaturan perangkat.")
                    } else {
                        initialized = true
                        runCatching { tts.setAudioAttributes(attributes) }
                        val listenerStatus = runCatching { tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                            override fun onStart(utteranceId: String?) {
                                handler.post {
                                    if (isCurrent(utteranceId)) {
                                        stageIndex = segments[position].stageIndex
                                        playback = SpeechPlayback.PLAYING
                                    }
                                }
                            }
                            override fun onDone(utteranceId: String?) {
                                handler.post {
                                    if (isCurrent(utteranceId)) {
                                        pendingUtterance = null
                                        position++
                                        if (position >= segments.size) stop("Narasi selesai.") else speakCurrent()
                                    }
                                }
                            }
                            @Deprecated("Required by Android TTS")
                            override fun onError(utteranceId: String?) { onError(utteranceId, TextToSpeech.ERROR) }
                            override fun onError(utteranceId: String?, errorCode: Int) {
                                handler.post {
                                    if (isCurrent(utteranceId)) stop("Narasi gagal diputar. Periksa suara dan pengaturan audio perangkat.")
                                }
                            }
                        }) }.getOrDefault(TextToSpeech.ERROR)
                        if (listenerStatus != TextToSpeech.SUCCESS) {
                            initialized = false
                            availability = SpeechAvailability.ENGINE_UNAVAILABLE
                            if (tutorQueue.hasPending()) stop("Mesin text-to-speech tidak tersedia. Periksa pengaturan perangkat.")
                            return@post
                        }
                        refreshLanguage()
                        // A tap or tutor answer during startup is not discarded.
                        // stop(), backgrounding and navigation cancel the queue.
                        tutorQueue.take()?.let { playTutor(it.text, it.voiceName) }
                    }
                }
            }
            // A broken engine may never call back; expose a retry instead of
            // leaving a queued response silently loading forever.
            handler.postDelayed({
                if (!closed && generation == initGeneration && availability == SpeechAvailability.INITIALIZING) {
                    initGeneration++
                    initialized = false
                    runCatching { engine?.shutdown() }
                    engine = null
                    availability = SpeechAvailability.ENGINE_UNAVAILABLE
                    if (tutorQueue.hasPending()) stop("Mesin text-to-speech tidak merespons. Periksa pengaturan perangkat dan muat ulang.")
                }
            }, 15_000L)
        } catch (_: Exception) {
            availability = SpeechAvailability.ENGINE_UNAVAILABLE
            if (tutorQueue.hasPending()) stop("Mesin text-to-speech tidak tersedia. Periksa pengaturan perangkat.")
        }
    }

    private fun isCurrent(utteranceId: String?): Boolean = !closed && activeId != null &&
        pendingUtterance != null && pendingUtterance == utteranceId &&
        playback != SpeechPlayback.PAUSED && position in segments.indices

    /** Called again on play, so a newly installed language can be detected. */
    private fun refreshLanguage(): Boolean {
        val tts = engine
        if (!initialized || tts == null) return false
        val supported = runCatching {
            tts.isLanguageAvailable(locale) >= TextToSpeech.LANG_AVAILABLE &&
                tts.setLanguage(locale) >= TextToSpeech.LANG_AVAILABLE
        }.getOrDefault(false)
        availability = if (supported) SpeechAvailability.READY else SpeechAvailability.LANGUAGE_UNAVAILABLE
        voiceOptions = if (!supported) emptyList() else runCatching {
            tts.voices.orEmpty().filter { it.locale.language.equals("id", true) || it.locale.language.equals("in", true) }
                .sortedWith(compareBy({ it.isNetworkConnectionRequired }, { it.name }))
                .map { SpeechVoiceOption(it.name, it.locale.toLanguageTag(), it.isNetworkConnectionRequired) }
                .distinctBy { it.name }
        }.getOrDefault(emptyList())
        return supported
    }

    /** Retry the engine, or re-query it after a user installs a voice. */
    fun refreshVoiceOptions() {
        if (closed) return
        noticeId = null; notice = ""
        if (!initialized && availability != SpeechAvailability.INITIALIZING) initializeEngine()
        else if (initialized) refreshLanguage()
    }

    /** Nara uses the same audio focus and lifecycle-safe engine as comparisons. */
    fun playTutor(text: String, voiceName: String) {
        stop()
        val safeText = text.trim().take(2000)
        if (safeText.isEmpty() || closed) return
        if (availability == SpeechAvailability.INITIALIZING) {
            tutorQueue.replace(safeText, voiceName.take(200))
            activeId = "nara-tutor"; playback = SpeechPlayback.LOADING
            noticeId = null; notice = ""
            return
        }
        if (!refreshLanguage()) {
            noticeId = "nara-tutor"
            notice = if (availability == SpeechAvailability.ENGINE_UNAVAILABLE)
                "Mesin text-to-speech tidak tersedia. Periksa pengaturan perangkat lalu tekan Muat ulang."
            else "Suara Bahasa Indonesia belum tersedia. Pasang atau aktifkan data suara di pengaturan perangkat, lalu tekan Muat ulang."
            return
        }
        val tts = engine ?: return
        if (voiceName.isNotBlank()) {
            val voice = runCatching { tts.voices.orEmpty().firstOrNull {
                it.name == voiceName && (it.locale.language.equals("id", true) || it.locale.language.equals("in", true))
            } }.getOrNull()
            if (voice == null || runCatching { tts.setVoice(voice) }.getOrDefault(TextToSpeech.ERROR) != TextToSpeech.SUCCESS) {
                noticeId = "nara-tutor"
                notice = "Suara yang dipilih belum tersedia. Pilih suara lain atau otomatis."
                return
            }
        }
        noticeId = null; notice = ""; activeId = "nara-tutor"
        segments = listOf(SpeechSegment(safeText, 0)); position = 0; stageIndex = -1
        if (!requestFocus()) { stop("Audio sedang digunakan aplikasi lain."); return }
        speakCurrent()
    }

    private fun requestFocus(): Boolean {
        hasFocus = runCatching { audioManager.requestAudioFocus(focusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED }.getOrDefault(false)
        return hasFocus
    }

    private fun releaseFocus() {
        if (hasFocus) runCatching { audioManager.abandonAudioFocusRequest(focusRequest) }
        hasFocus = false
    }

    fun play(comparison: SolutionComparison) {
        stop()
        val next = comparison.speechSegments()
        if (next.isEmpty()) {
            noticeId = comparison.id
            notice = "Hubungan khusus belum tersedia, jadi belum ada narasi asal trik untuk dibacakan."
            return
        }
        noticeId = null
        notice = ""
        if (!refreshLanguage()) return
        activeId = comparison.id
        segments = next
        position = 0
        stageIndex = -1
        if (!requestFocus()) { stop("Audio sedang digunakan aplikasi lain."); return }
        speakCurrent()
    }

    private fun speakCurrent() {
        val tts = engine ?: run { stop("Mesin TTS tidak tersedia."); return }
        if (position !in segments.indices) { stop("Narasi selesai."); return }
        val segment = segments[position]
        if (segment.text.length > TextToSpeech.getMaxSpeechInputLength()) {
            stop("Bagian narasi terlalu panjang untuk mesin TTS ini.")
            return
        }
        val id = "cerdasku-${++serial}-$position"
        pendingUtterance = id
        playback = SpeechPlayback.LOADING
        val result = runCatching { tts.speak(segment.text, TextToSpeech.QUEUE_FLUSH, null, id) }.getOrDefault(TextToSpeech.ERROR)
        if (result != TextToSpeech.SUCCESS && pendingUtterance == id) {
            stop("Narasi gagal dimulai. Periksa suara dan pengaturan audio perangkat.")
        }
    }

    // Android TTS has no pause API. Resume intentionally restarts the current authored segment.
    fun pause(message: String = "Narasi dijeda. Lanjutkan akan mengulang bagian ini dari awal.") {
        if (activeId == null || playback == SpeechPlayback.PAUSED || playback == SpeechPlayback.IDLE) return
        if (tutorQueue.hasPending()) { stop(message); return }
        pendingUtterance = null
        serial++
        runCatching { engine?.stop() }
        releaseFocus()
        playback = SpeechPlayback.PAUSED
        noticeId = activeId
        notice = message
    }

    fun resume() {
        if (activeId == null || playback != SpeechPlayback.PAUSED) return
        if (!refreshLanguage()) { stop("Suara Bahasa Indonesia belum tersedia. Pasang atau aktifkan data suara di pengaturan perangkat."); return }
        if (!requestFocus()) { stop("Audio sedang digunakan aplikasi lain."); return }
        noticeId = null
        notice = ""
        speakCurrent()
    }

    fun stop(message: String = "Narasi dihentikan.") {
        val previous = activeId
        val hadSpeech = previous != null || pendingUtterance != null
        tutorQueue.clear()
        pendingUtterance = null
        serial++
        if (hadSpeech) runCatching { engine?.stop() }
        releaseFocus()
        activeId = null
        segments = emptyList()
        position = 0
        stageIndex = -1
        playback = SpeechPlayback.IDLE
        if (previous != null) { noticeId = previous; notice = message }
    }

    fun stopFor(id: String) { if (activeId == id) stop() }
    fun close() {
        if (closed) return
        stop()
        closed = true
        initGeneration++
        runCatching { engine?.shutdown() }
        engine = null
    }

    fun statusFor(id: String): String = when {
        activeId == id && playback == SpeechPlayback.LOADING -> "Menyiapkan narasi…"
        activeId == id && playback == SpeechPlayback.PLAYING -> "Sedang dibacakan · bagian ${position + 1} dari ${segments.size}."
        activeId == id && playback == SpeechPlayback.PAUSED -> notice
        availability == SpeechAvailability.INITIALIZING -> "Menyiapkan mesin text-to-speech…"
        availability == SpeechAvailability.ENGINE_UNAVAILABLE -> "Mesin text-to-speech tidak tersedia. Periksa pengaturan perangkat lalu tekan Muat ulang."
        availability == SpeechAvailability.LANGUAGE_UNAVAILABLE -> "Suara Bahasa Indonesia belum tersedia. Pasang atau aktifkan data suara di pengaturan perangkat, lalu tekan Muat ulang."
        noticeId == id && notice.isNotBlank() -> notice
        else -> "Siap dibacakan dengan suara sintetis Bahasa Indonesia."
    }
}

@Composable
fun SpeechNarrationControls(comparison: SolutionComparison, audio: HumanAudioController) {
    val speech = audio.speech
    val hasLinks = comparison.validLinks().isNotEmpty()
    val current = speech.activeId == comparison.id
    val paused = current && speech.playback == SpeechPlayback.PAUSED
    val playing = current && (speech.playback == SpeechPlayback.PLAYING || speech.playback == SpeechPlayback.LOADING)
    val canTry = hasLinks && speech.availability != SpeechAvailability.INITIALIZING && speech.availability != SpeechAvailability.ENGINE_UNAVAILABLE
    var showTranscript by rememberSaveable(comparison.id) { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(top = 12.dp).background(Color(0xFFF0EEFF), RoundedCornerShape(14.dp)).padding(12.dp)) {
        Text("🔊 Dengarkan asal trik · TTS", color = Color(0xFF29215F), fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Text(
            if (!hasLinks) "Narasi belum tersedia karena hubungan khusus belum ditulis."
            else if (comparison.hasDetailedExplanation()) "Narasi mengikuti penurunan yang ditulis untuk soal ini."
            else "Narasi membacakan ringkasan hubungan yang tersedia, bukan penurunan lengkap.",
            color = Color(0xFF626D84), fontSize = 10.sp, lineHeight = 15.sp, modifier = Modifier.padding(top = 4.dp),
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(0.dp)) {
            TextButton(modifier = Modifier.weight(1f), enabled = canTry && !playing, onClick = {
                if (paused) speech.resume() else { audio.stop(); speech.play(comparison) }
            }) { Text(if (paused) "Lanjutkan" else "Dengarkan", fontSize = 10.sp) }
            TextButton(modifier = Modifier.weight(1f), enabled = playing, onClick = { speech.pause() }) { Text("Jeda", fontSize = 10.sp) }
            TextButton(modifier = Modifier.weight(1f), enabled = current, onClick = { speech.stop() }) { Text("Hentikan", fontSize = 10.sp) }
        }
        Text(
            if (hasLinks) speech.statusFor(comparison.id) else "Hubungan khusus belum tersedia, jadi belum ada narasi asal trik untuk dibacakan.",
            color = Color(0xFF353060), fontSize = 10.sp, lineHeight = 15.sp,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        )
        Text("Jeda Android mengulang bagian saat ini saat dilanjutkan. Suara dan cara baca simbol bergantung pada mesin perangkat.", color = Color(0xFF626D84), fontSize = 10.sp, lineHeight = 15.sp, modifier = Modifier.padding(top = 4.dp))
        if (hasLinks) {
            TextButton(onClick = { showTranscript = !showTranscript }) { Text(if (showTranscript) "Tutup teks narasi" else "Teks narasi", fontSize = 10.sp) }
            if (showTranscript) comparison.speechSegments().forEachIndexed { index, segment ->
                Text("${index + 1}. ${segment.text}", color = Color(0xFF353060), fontSize = 10.sp, lineHeight = 16.sp, modifier = Modifier.padding(top = 5.dp))
            }
        }
    }
}
