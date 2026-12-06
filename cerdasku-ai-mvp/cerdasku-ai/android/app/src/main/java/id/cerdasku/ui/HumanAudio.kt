package id.cerdasku.ui

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner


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
