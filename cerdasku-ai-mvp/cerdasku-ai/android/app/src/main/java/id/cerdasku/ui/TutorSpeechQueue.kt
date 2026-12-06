package id.cerdasku.ui

/** Only the newest tutor request waits for engine startup; stop/navigation can cancel it. */
internal data class TutorSpeechRequest(val text: String, val voiceName: String)

internal class TutorSpeechQueue {
    private var pending: TutorSpeechRequest? = null
    fun replace(text: String, voiceName: String) { pending = TutorSpeechRequest(text, voiceName) }
    fun take(): TutorSpeechRequest? = pending.also { pending = null }
    fun clear() { pending = null }
    fun hasPending(): Boolean = pending != null
}
