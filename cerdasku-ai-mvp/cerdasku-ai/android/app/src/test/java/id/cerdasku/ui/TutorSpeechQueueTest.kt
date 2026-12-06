package id.cerdasku.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TutorSpeechQueueTest {
    @Test fun newestRequestReplacesOlderAndIsConsumedOnce() {
        val queue = TutorSpeechQueue()
        queue.replace("old", "voice-a")
        queue.replace("new", "voice-b")
        assertTrue(queue.hasPending())
        assertEquals(TutorSpeechRequest("new", "voice-b"), queue.take())
        assertFalse(queue.hasPending())
        assertNull(queue.take())
    }

    @Test fun stopOrNavigationCancelsPendingSpeech() {
        val queue = TutorSpeechQueue()
        queue.replace("preview", "")
        queue.clear()
        assertFalse(queue.hasPending())
        assertNull(queue.take())
    }
}
