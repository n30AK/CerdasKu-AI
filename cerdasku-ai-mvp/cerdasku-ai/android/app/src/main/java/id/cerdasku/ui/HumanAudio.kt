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
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver

private val AudioPurple = Color(0xFF6558E8)
private val AudioMuted = Color(0xFF626D84)

enum class AudioSide { GENERAL, QUICK }
data class RecordingKey(val questionId: String, val side: AudioSide)
enum class RecordingPlayback { IDLE, LOADING, PLAYING, PAUSED }

/** Only user-selected content URIs are used. The app does not upload or synthesize audio. */
class HumanAudioController(context: Context) {
    private val appContext = context.applicationContext
    private val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val attributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
    private val focusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        .setAudioAttributes(attributes)
        .setOnAudioFocusChangeListener { change -> if (change < 0) pause() }
        .build()
    private val recordings = mutableStateMapOf<RecordingKey, Uri>()
    private var player: MediaPlayer? = null
    var activeKey by mutableStateOf<RecordingKey?>(null)
        private set
    var playback by mutableStateOf(RecordingPlayback.IDLE)
        private set
    var errorKey by mutableStateOf<RecordingKey?>(null)
        private set
    var errorMessage by mutableStateOf("")
        private set

    fun hasRecording(key: RecordingKey): Boolean = recordings.containsKey(key)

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
        val uri = recordings[key] ?: return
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
        playback = RecordingPlayback.LOADING
        try {
            val next = MediaPlayer()
            player = next
            next.setAudioAttributes(attributes)
            next.setOnPreparedListener { prepared ->
                if (player === prepared && activeKey == key) {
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
            next.setDataSource(appContext, uri)
            next.prepareAsync()
        } catch (_: Exception) {
            fail(key, "Berkas tidak dapat dibuka. Pilih rekaman lain.")
        }
    }

    fun pause() {
        if (playback == RecordingPlayback.LOADING) { stop(); return }
        if (playback != RecordingPlayback.PLAYING) return
        try { player?.pause(); playback = RecordingPlayback.PAUSED }
        catch (_: Exception) { stop() }
        audioManager.abandonAudioFocusRequest(focusRequest)
    }

    fun stop() {
        val old = player
        player = null
        activeKey = null
        playback = RecordingPlayback.IDLE
        runCatching { old?.release() }
        audioManager.abandonAudioFocusRequest(focusRequest)
    }

    fun stopFor(questionId: String) { if (activeKey?.questionId == questionId) stop() }
    private fun fail(key: RecordingKey, message: String) { stop(); errorKey = key; errorMessage = message }
    fun close() { stop(); recordings.clear() }
}

@Composable
fun rememberHumanAudioController(): HumanAudioController {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val controller = remember(context.applicationContext) { HumanAudioController(context) }
    DisposableEffect(controller, owner) {
        val observer = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_STOP) controller.pause() }
        owner.lifecycle.addObserver(observer)
        onDispose { owner.lifecycle.removeObserver(observer); controller.close() }
    }
    return controller
}

@Composable
fun HumanAudioControls(questionId: String, controller: HumanAudioController) {
    var requestedSide by rememberSaveable(questionId) { mutableStateOf("") }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        val side = AudioSide.entries.firstOrNull { it.name == requestedSide }
        if (uri != null && side != null) controller.select(RecordingKey(questionId, side), uri)
        requestedSide = ""
    }
    Column(Modifier.fillMaxWidth().padding(top = 14.dp).background(Color.White, RoundedCornerShape(14.dp)).padding(12.dp)) {
        Text("🎧 Rekaman suara manusia", color = Color(0xFF17223B), fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Text("Belum ada rekaman bawaan. Pilih rekaman manusia untuk tiap cara; tidak ada suara sintetis pengganti.", color = AudioMuted, fontSize = 11.sp, lineHeight = 16.sp, modifier = Modifier.padding(top = 4.dp))
        AudioSide.entries.forEach { side ->
            val key = RecordingKey(questionId, side)
            val label = if (side == AudioSide.GENERAL) "umum" else "cepat"
            val hasRecording = controller.hasRecording(key)
            val current = controller.activeKey == key
            val playback = if (current) controller.playback else RecordingPlayback.IDLE
            val status = when {
                controller.errorKey == key -> controller.errorMessage
                !hasRecording -> "Belum tersedia."
                playback == RecordingPlayback.LOADING -> "Menyiapkan rekaman…"
                playback == RecordingPlayback.PLAYING -> "Rekaman sedang diputar."
                playback == RecordingPlayback.PAUSED -> "Rekaman dijeda."
                else -> "Berkas dipilih; tersedia selama sesi aplikasi."
            }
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
                    if (hasRecording) TextButton(onClick = { controller.remove(key) }) { Text("Hapus", color = Color(0xFFA94C40), fontSize = 11.sp) }
                }
            }
        }
        Text("Aplikasi tidak mengunggah berkas; penyedia dokumen dapat menyinkronkannya. Audio tidak disinkronkan dengan animasi.", color = AudioMuted, fontSize = 10.sp, lineHeight = 15.sp)
    }
}
