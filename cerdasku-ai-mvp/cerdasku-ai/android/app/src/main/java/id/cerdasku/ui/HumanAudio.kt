package id.cerdasku.ui

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

private val AudioPurple = Color(0xFF6558E8)
private val AudioMuted = Color(0xFF626D84)

enum class AudioSide { GENERAL, QUICK }
data class RecordingKey(val questionId: String, val side: AudioSide)
enum class RecordingPlayback { IDLE, LOADING, PLAYING, PAUSED }

/** Optional recordings and the separate platform TTS controller share one audio session. */
class HumanAudioController(context: Context) {
    private val appContext = context.applicationContext
    val speech = SpeechNarrationController(appContext)
    private val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val attributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
    private val focusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        .setAudioAttributes(attributes)
        .setOnAudioFocusChangeListener { change -> if (change < 0) pause() }
        .build()
    private val library = loadNarrationLibrary(appContext)
    private val recordings = mutableStateMapOf<RecordingKey, Uri>()
    private var player: MediaPlayer? = null
    private var activeBundle: BundledNarration? = null
    var activeKey by mutableStateOf<RecordingKey?>(null)
        private set
    var playback by mutableStateOf(RecordingPlayback.IDLE)
        private set
    var durationMismatch by mutableStateOf(false)
        private set
    var errorKey by mutableStateOf<RecordingKey?>(null)
        private set
    var errorMessage by mutableStateOf("")
        private set

    fun hasLocalRecording(key: RecordingKey): Boolean = recordings.containsKey(key)
    fun hasRecording(key: RecordingKey): Boolean = hasLocalRecording(key) || library.containsKey(key)
    fun bundledFor(key: RecordingKey): BundledNarration? = if (hasLocalRecording(key)) null else library[key]
    fun hasBundled(key: RecordingKey): Boolean = library.containsKey(key)

    fun select(key: RecordingKey, uri: Uri) {
        if (uri.scheme != "content") {
            errorKey = key
            errorMessage = "Pilih berkas melalui pemilih dokumen."
            return
        }
        if (activeKey == key) stop()
        recordings[key] = uri
        errorKey = null
        errorMessage = ""
    }

    fun remove(key: RecordingKey) {
        if (activeKey == key) stop()
        recordings.remove(key)
        if (errorKey == key) { errorKey = null; errorMessage = "" }
    }

    private fun requestFocus(): Boolean = audioManager.requestAudioFocus(focusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED

    fun play(key: RecordingKey) {
        val uri = recordings[key]
        val bundle = if (uri == null) library[key] else null
        if (uri == null && bundle == null) return
        errorKey = null
        errorMessage = ""
        if (activeKey == key && playback == RecordingPlayback.PAUSED && player != null) {
            if (!requestFocus()) { fail(key, "Audio sedang digunakan aplikasi lain."); return }
            try { player?.start(); playback = RecordingPlayback.PLAYING }
            catch (_: Exception) { fail(key, "Berkas tidak dapat diputar. Coba format lain.") }
            return
        }
        stop()
        activeKey = key
        activeBundle = bundle
        playback = RecordingPlayback.LOADING
        try {
            val next = MediaPlayer()
            player = next
            next.setAudioAttributes(attributes)
            next.setOnPreparedListener { prepared ->
                if (player === prepared && activeKey == key) {
                    durationMismatch = bundle != null && bundle.cues.isNotEmpty() &&
                        !runCatching { audioDurationMatches(bundle.durationMs, prepared.duration.toLong()) }.getOrDefault(false)
                    if (!requestFocus()) fail(key, "Audio sedang digunakan aplikasi lain.")
                    else try { prepared.start(); playback = RecordingPlayback.PLAYING }
                    catch (_: Exception) { fail(key, "Berkas tidak dapat diputar. Coba format lain.") }
                }
            }
            next.setOnCompletionListener { completed -> if (player === completed) stop() }
            next.setOnErrorListener { failed, _, _ ->
                if (player === failed) fail(key, "Berkas tidak dapat diputar. Coba format lain.")
                true
            }
            if (uri != null) next.setDataSource(appContext, uri)
            else appContext.assets.openFd(requireNotNull(bundle).file).use { asset ->
                next.setDataSource(asset.fileDescriptor, asset.startOffset, asset.length)
            }
            next.prepareAsync()
        } catch (_: Exception) {
            fail(key, "Berkas tidak dapat dibuka. Pilih rekaman lain.")
        }
    }

    /** Called only while a comparison is visible; positions come from MediaPlayer, not a timer guess. */
    fun syncedStage(comparison: SolutionComparison): Int? {
        val bundle = activeBundle ?: return null
        if (activeKey?.questionId != comparison.id || playback != RecordingPlayback.PLAYING || durationMismatch) return null
        val position = runCatching { player?.currentPosition?.toLong() }.getOrNull() ?: return null
        return comparison.stageAtPosition(bundle.cues, bundle.durationMs, position)
    }

    fun pause() {
        if (playback == RecordingPlayback.LOADING) { stop(); return }
        if (playback != RecordingPlayback.PLAYING) return
        try { player?.pause(); playback = RecordingPlayback.PAUSED }
        catch (_: Exception) { stop() }
        audioManager.abandonAudioFocusRequest(focusRequest)
    }

    fun pauseFor(questionId: String) {
        if (activeKey?.questionId == questionId) pause()
        speech.stopFor(questionId)
    }

    fun stop() {
        speech.stop()
        val old = player
        player = null
        activeKey = null
        activeBundle = null
        playback = RecordingPlayback.IDLE
        durationMismatch = false
        runCatching { old?.release() }
        audioManager.abandonAudioFocusRequest(focusRequest)
    }

    fun stopFor(questionId: String) {
        if (activeKey?.questionId == questionId) stop() else speech.stopFor(questionId)
    }
    private fun fail(key: RecordingKey, message: String) { stop(); errorKey = key; errorMessage = message }
    fun close() { stop(); speech.close(); recordings.clear() }
}

@Composable
fun rememberHumanAudioController(): HumanAudioController {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val controller = remember(context.applicationContext) { HumanAudioController(context) }
    DisposableEffect(controller, owner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_STOP) { controller.pause(); controller.speech.stop() }
        }
        owner.lifecycle.addObserver(observer)
        onDispose { owner.lifecycle.removeObserver(observer); controller.close() }
    }
    return controller
}

@Composable
fun HumanAudioControls(comparison: SolutionComparison, controller: HumanAudioController, motionEnabled: Boolean) {
    val questionId = comparison.id
    var requestedSide by rememberSaveable(questionId) { mutableStateOf("") }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        val side = AudioSide.entries.firstOrNull { it.name == requestedSide }
        if (uri != null && side != null) controller.select(RecordingKey(questionId, side), uri)
        requestedSide = ""
    }
    val hasBundled = AudioSide.entries.any { controller.hasBundled(RecordingKey(questionId, it)) }
    var showRecordings by rememberSaveable(questionId) { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(top = 14.dp).background(Color.White, RoundedCornerShape(14.dp)).padding(12.dp)) {
        TextButton(onClick = {
            showRecordings = !showRecordings
            if (!showRecordings && controller.activeKey?.questionId == questionId) controller.pause()
        }) { Text(if (showRecordings) "Tutup rekaman tambahan" else "Rekaman tambahan (opsional)", color = AudioPurple, fontSize = 11.sp) }
        if (!showRecordings) return@Column
        Text("🎧 Rekaman yang disediakan sendiri", color = Color(0xFF17223B), fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Text(if (hasBundled) "Dengarkan rekaman bawaan atau pilih berkas sendiri untuk tiap cara." else "Belum ada rekaman bawaan. TTS di atas tidak memerlukan rekaman.", color = AudioMuted, fontSize = 11.sp, lineHeight = 16.sp, modifier = Modifier.padding(top = 4.dp))
        AudioSide.entries.forEach { side ->
            val key = RecordingKey(questionId, side)
            val label = if (side == AudioSide.GENERAL) "umum" else "cepat"
            val hasLocal = controller.hasLocalRecording(key)
            val bundle = controller.bundledFor(key)
            val hasRecording = controller.hasRecording(key)
            val current = controller.activeKey == key
            val playback = if (current) controller.playback else RecordingPlayback.IDLE
            val status = when {
                controller.errorKey == key -> controller.errorMessage
                !hasRecording -> "Belum tersedia."
                playback == RecordingPlayback.LOADING -> "Menyiapkan rekaman…"
                playback == RecordingPlayback.PLAYING -> "Rekaman sedang diputar."
                playback == RecordingPlayback.PAUSED -> "Rekaman dijeda."
                hasLocal -> "Berkas dipilih; tersedia selama sesi aplikasi."
                else -> "Rekaman bawaan · ${bundle?.narrator.orEmpty()}."
            }
            val cueAvailable = bundle != null && comparison.stageAtPosition(bundle.cues, bundle.durationMs, 0) != null
            val timing = when {
                hasLocal -> "Rekaman pilihan tidak memiliki penanda waktu; ikuti langkah secara manual."
                bundle == null -> ""
                current && controller.durationMismatch -> "Durasi rekaman tidak cocok dengan penanda. Gunakan langkah manual."
                !cueAvailable -> "Belum ada penanda waktu yang sesuai; ikuti langkah secara manual."
                !motionEnabled -> "Gerak dikurangi aktif; ikuti langkah secara manual."
                else -> "Penanda mengikuti rekaman saat diputar."
            }
            var showTranscript by rememberSaveable(questionId, side) { mutableStateOf(false) }
            Column(Modifier.fillMaxWidth().padding(top = 8.dp)) {
                Text("Cara $label · $status", color = AudioMuted, fontSize = 10.sp, lineHeight = 15.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                    TextButton(onClick = { requestedSide = side.name; picker.launch(arrayOf("audio/*")) }) {
                        Text("Pilih $label", color = AudioPurple, fontSize = 11.sp)
                    }
                    TextButton(enabled = hasRecording, onClick = {
                        if (playback == RecordingPlayback.PLAYING || playback == RecordingPlayback.LOADING) controller.pause()
                        else controller.play(key)
                    }) {
                        Text(if (playback == RecordingPlayback.PLAYING || playback == RecordingPlayback.LOADING) "Jeda" else "Putar", fontSize = 11.sp)
                    }
                    if (hasLocal) TextButton(onClick = { controller.remove(key) }) { Text("Hapus", color = Color(0xFFA94C40), fontSize = 11.sp) }
                }
                if (timing.isNotEmpty()) Text(timing, color = AudioMuted, fontSize = 10.sp, lineHeight = 15.sp)
                if (bundle != null) {
                    TextButton(onClick = { showTranscript = !showTranscript }) { Text(if (showTranscript) "Tutup transkrip" else "Transkrip dan kredit", fontSize = 11.sp) }
                    if (showTranscript) {
                        Text(bundle.transcript, color = Color(0xFF17223B), fontSize = 11.sp, lineHeight = 16.sp)
                        Text("Narator: ${bundle.narrator} · Lisensi: ${bundle.license}", color = AudioMuted, fontSize = 10.sp, lineHeight = 15.sp)
                    }
                }
            }
        }
        Text("Aplikasi tidak mengunggah berkas pilihan; penyedia dokumen dapat menyinkronkannya. Penanda hanya tersedia untuk rekaman bawaan yang memilikinya.", color = AudioMuted, fontSize = 10.sp, lineHeight = 15.sp)
    }
}
