package id.cerdasku.data

import id.cerdasku.ui.NaraLogic
import id.cerdasku.ui.NaraProfile
import id.cerdasku.ui.QuestionTrick
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NaraLogicTest {
    private val physics = QuestionTrick(
        subject = "Fisika", topic = "Gerak jatuh bebas", prompt = "Benda dijatuhkan dari ketinggian 45 m.",
        steps = listOf("t = √(2h/g) = 3 s"), condition = "Mulai dari diam", origin = "Latihan", id = "physics-fall",
        general = listOf("Gunakan h = ½gt²", "Waktu positif adalah 3 s"), answerText = "3 s", links = emptyList(),
    )

    @Test fun preferenceIsExplicitReversibleAndCanBeDisabled() {
        assertEquals("analogi", NaraLogic.detectPreference("Saya lebih mudah dengan analogi"))
        assertEquals("bertahap", NaraLogic.detectPreference("Tolong jelaskan bertahap"))
        assertNull(NaraLogic.detectPreference("Saya tidak suka analogi"))
        assertNull(NaraLogic.detectPreference("otak kanan"))
        val initial = NaraProfile(personalize = false, format = "latihan")
        assertEquals("latihan", NaraLogic.add(initial, "user", "Saya mau analogi").format)
        val changed = NaraLogic.add(initial.copy(personalize = true), "user", "Saya mau analogi")
        assertEquals("analogi", changed.format)
        assertEquals("percakapan", changed.origin)
    }

    @Test fun contextIsOnlyUsedForAnExplicitReferenceAndFormatChangesTheResponse() {
        val step = NaraLogic.reply("Jelaskan langkah soal ini", NaraProfile(format = "bertahap"), physics, SessionProgress())
        assertTrue(step.contains("1. Gunakan h"))
        assertTrue(step.contains("3 s"))
        val recall = NaraLogic.reply("Jelaskan langkah soal ini", NaraProfile(format = "latihan"), physics, SessionProgress())
        assertTrue(recall.contains("Sebelum melihat seluruh jawaban"))
        val other = NaraLogic.reply("Trik cepat soal kimia pH?", NaraProfile(), physics, SessionProgress())
        assertFalse(other.contains("√(2h/g)"))
        assertTrue(other.contains("belum dapat menyelesaikan soal bebas"))
        assertTrue(NaraLogic.reply("Ada trik cepat untuk soal ini?", NaraProfile(), physics, SessionProgress()).contains("3 s"))
    }

    @Test fun historyIsBoundedAndProgressDoesNotInventAProfile() {
        var profile = NaraProfile()
        repeat(100) { profile = NaraLogic.add(profile, "user", "Pesan $it") }
        assertEquals(80, profile.messages.size)
        assertEquals("Pesan 99", profile.messages.last().text)
        val progress = SessionProgress().record("physics-fall", true).record("physics-fall", false)
        val result = NaraLogic.reply("Bantu aku melihat progres latihanku", profile, null, progress)
        assertTrue(result.contains("1 benar dari 2"))
        assertTrue(result.contains("bukan diagnosis"))
    }
}
