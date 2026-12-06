package id.cerdasku.ui

import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.cerdasku.R
import id.cerdasku.data.SessionProgress

private val NaraInk = Color(0xFF262A3B)
private val NaraMuted = Color(0xFF707783)
private val NaraPurple = Color(0xFF5F4E91)
private val NaraFormats = listOf("campuran" to "Campuran", "bertahap" to "Langkah kecil", "analogi" to "Analogi & visual", "latihan" to "Coba ingat")

@Composable
fun NaraScreen(
    scope: String, context: QuestionTrick?, progress: SessionProgress,
    audio: HumanAudioController, store: NaraMemoryStore,
    onPractice: () -> Unit, onTrick: () -> Unit, onClearContext: () -> Unit,
) {
    var profile by remember(scope, store) { mutableStateOf(store.load(scope)) }
    var input by rememberSaveable(scope) { mutableStateOf("") }
    var showForget by remember { mutableStateOf(false) }
    var showNewChat by remember { mutableStateOf(false) }
    var voicesExpanded by remember { mutableStateOf(false) }
    var settingsFailed by remember { mutableStateOf(false) }
    val speech = audio.speech
    val chatScroll = rememberLazyListState()
    val uri = LocalUriHandler.current
    val androidContext = LocalContext.current

    fun update(next: NaraProfile) { profile = store.save(scope, next) }
    fun send(raw: String) {
        val value = raw.trim().take(2000)
        if (value.isEmpty()) return
        val withUser = NaraLogic.add(profile, "user", value)
        val answer = NaraLogic.reply(value, withUser, context, progress)
        update(NaraLogic.add(withUser, "ai", answer))
        input = ""
        if (profile.voiceEnabled) { audio.stop(); speech.playTutor(answer, profile.voiceName) }
    }
    LaunchedEffect(profile.messages.size, profile.messages.lastOrNull()?.text, scope) {
        if (profile.messages.isNotEmpty()) chatScroll.scrollToItem(profile.messages.lastIndex)
    }

    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 18.dp).testTag("nara-screen"), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF302B4C)), shape = RoundedCornerShape(22.dp), modifier = Modifier.padding(top = 8.dp)) {
                Row(Modifier.fillMaxWidth().padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("TEMAN BELAJARMU", color = Color(0xFFF5D474), fontSize = 9.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                        Text("Halo, aku Nara!", color = Color.White, fontSize = 21.sp, fontWeight = FontWeight.ExtraBold)
                        Text("Lihat, dengarkan, dan coba ingat kembali bersama.", color = Color(0xFFE4E0EF), fontSize = 11.sp, lineHeight = 16.sp, modifier = Modifier.padding(top = 6.dp))
                    }
                    Spacer(Modifier.width(12.dp))
                    Image(painterResource(R.drawable.nara_tutor), contentDescription = "Nara, burung hantu tutor dengan buku", contentScale = ContentScale.Crop,
                        modifier = Modifier.size(108.dp).clip(CircleShape).border(2.dp, Color(0xFFF5D474), CircleShape))
                }
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(20.dp)) {
                Column(Modifier.fillMaxWidth().padding(15.dp)) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Nara · Tutor", color = NaraInk, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                            Text("Respons contoh lokal, bukan AI generatif", color = NaraMuted, fontSize = 10.sp)
                        }
                        TextButton(onClick = { showNewChat = true }) { Text("Obrolan baru", color = NaraPurple, fontSize = 10.sp) }
                    }
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(if (profile.voiceEnabled) "Suara Nara aktif" else "Suara Nara nonaktif", color = NaraInk, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            Text("Aktifkan untuk membaca setiap jawaban otomatis.", color = NaraMuted, fontSize = 10.sp, lineHeight = 15.sp)
                        }
                        Switch(checked = profile.voiceEnabled, onCheckedChange = { enabled ->
                            update(profile.copy(voiceEnabled = enabled)); if (!enabled) speech.stop()
                        }, modifier = Modifier.testTag("nara-voice-toggle").semantics { contentDescription = "Suara Nara" })
                    }
                    Text(speech.statusFor("nara-tutor"), color = NaraMuted, fontSize = 10.sp, lineHeight = 15.sp,
                        modifier = Modifier.testTag("nara-speech-status").semantics { liveRegion = LiveRegionMode.Polite })
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                        TextButton(modifier = Modifier.weight(1f).testTag("nara-voice-preview"), onClick = {
                            audio.stop(); speech.playTutor("Halo, aku Nara. Yuk, kita pahami satu langkah kecil, lalu coba ingat bersama.", profile.voiceName)
                        }) { Text("Coba suara", fontSize = 10.sp) }
                        TextButton(modifier = Modifier.weight(1f), onClick = {
                            profile.messages.lastOrNull { it.role == "ai" }?.let { audio.stop(); speech.playTutor(it.text, profile.voiceName) }
                        }) { Text("Baca jawaban", fontSize = 10.sp) }
                        TextButton(modifier = Modifier.weight(1f), onClick = { speech.stop() }) { Text("Hentikan", fontSize = 10.sp) }
                    }
                    Text("Suara memakai volume media dan mesin TTS perangkat, bukan mikrofon. Coba suara dapat diputar meski suara otomatis nonaktif.", color = NaraMuted, fontSize = 10.sp, lineHeight = 15.sp, modifier = Modifier.padding(bottom = 8.dp))
                    LazyColumn(Modifier.fillMaxWidth().height(270.dp).background(Color(0xFFFAF9FB), RoundedCornerShape(12.dp)).padding(10.dp), state = chatScroll, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(profile.messages) { message ->
                            val user = message.role == "user"
                            Column(Modifier.fillMaxWidth(), horizontalAlignment = if (user) Alignment.End else Alignment.Start) {
                                Text(message.text, color = if (user) Color.White else NaraInk, fontSize = 12.sp, lineHeight = 18.sp,
                                    modifier = Modifier.fillMaxWidth(.9f).background(if (user) Color(0xFF303A51) else Color(0xFFF0ECF8), RoundedCornerShape(12.dp)).padding(12.dp))
                            }
                        }
                    }
                    Text(context?.let { "Soal aktif: ${it.subject} · ${it.topic}\n${it.prompt}" } ?: "Belum ada soal aktif. Pilih soal dari latihan.", color = NaraMuted, fontSize = 10.sp, lineHeight = 15.sp, modifier = Modifier.padding(vertical = 9.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        TextButton(modifier = Modifier.weight(1f), onClick = { send(if (context == null) "Jelaskan persamaan kuadrat dengan sederhana" else "Jelaskan langkah soal ini") }) {
                            Text(if (context == null) "Contoh kuadrat" else "Jelaskan soal ini", fontSize = 10.sp, lineHeight = 13.sp)
                        }
                        TextButton(modifier = Modifier.weight(1f), onClick = { send("Ada trik cepat untuk soal ini?") }) { Text("Trik cepat", fontSize = 10.sp) }
                        TextButton(modifier = Modifier.weight(1f), onClick = { send("Ajak aku mengingat tanpa melihat jawaban") }) { Text("Coba ingat", fontSize = 10.sp) }
                    }
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedTextField(value = input, onValueChange = { input = it.take(2000) }, modifier = Modifier.weight(1f), label = { Text("Tanya Nara", fontSize = 11.sp) }, maxLines = 3)
                        Button(onClick = { send(input) }, enabled = input.isNotBlank(), colors = ButtonDefaults.buttonColors(containerColor = NaraPurple)) { Text("Kirim", fontSize = 11.sp) }
                    }
                    Text("Jangan kirim kata sandi atau data pribadi. Jawaban dapat keliru; periksa bersama guru.", color = NaraMuted, fontSize = 10.sp, lineHeight = 15.sp, modifier = Modifier.padding(top = 8.dp))
                }
            }
        }
        item {
            NaraCard("RUANG BELAJARMU", "Pilih cara menjelaskan") {
                Text("Bisa berubah kapan saja; bukan label kemampuan atau tipe otak. Kedua belahan otak bekerja bersama.", color = NaraMuted, fontSize = 11.sp, lineHeight = 16.sp)
                NaraFormats.chunked(2).forEach { row ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        row.forEach { (id, label) ->
                            TextButton(modifier = Modifier.weight(1f), onClick = { update(profile.copy(format = id, origin = "pilihan")) }) {
                                Text(if (profile.format == id) "✓ $label" else label, color = NaraPurple, fontSize = 11.sp)
                            }
                        }
                    }
                }
                Text("Pilihan: ${NaraFormats.firstOrNull { it.first == profile.format }?.second ?: "Campuran"}${if (profile.origin == "percakapan") " · dari permintaanmu" else ""}", color = NaraMuted, fontSize = 10.sp)
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("Sesuaikan dari permintaanku", modifier = Modifier.weight(1f), color = NaraInk, fontSize = 11.sp)
                    Switch(checked = profile.personalize, onCheckedChange = { update(profile.copy(personalize = it)) },
                        modifier = Modifier.semantics { contentDescription = "Sesuaikan dari permintaanku" })
                }
            }
        }
        item {
            NaraCard("DENGARKAN NARA", "Pilihan suara perangkat") {
                Text("Pilih suara Bahasa Indonesia yang tersedia. Beberapa suara memakai jaringan. Jika tidak terdengar, naikkan volume media, pasang data suara di pengaturan, lalu muat ulang.", color = NaraMuted, fontSize = 11.sp, lineHeight = 16.sp)
                Box {
                    TextButton(onClick = { voicesExpanded = true }) {
                        Text(if (profile.voiceName.isBlank()) "Suara: otomatis ▾" else "Suara: ${profile.voiceName.take(35)} ▾", fontSize = 11.sp)
                    }
                    DropdownMenu(expanded = voicesExpanded, onDismissRequest = { voicesExpanded = false }) {
                        DropdownMenuItem(text = { Text("Otomatis") }, onClick = { update(profile.copy(voiceName = "")); voicesExpanded = false; speech.stop() })
                        speech.voiceOptions.forEach { option ->
                            DropdownMenuItem(text = { Text("${option.name} · ${option.language}${if (option.networkRequired) " · daring" else " · perangkat"}", fontSize = 11.sp) },
                                onClick = { update(profile.copy(voiceName = option.name)); voicesExpanded = false; speech.stop() })
                        }
                    }
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    TextButton(modifier = Modifier.weight(1f), onClick = {
                        settingsFailed = runCatching { androidContext.startActivity(Intent("com.android.settings.TTS_SETTINGS")) }
                            .recoverCatching { androidContext.startActivity(Intent(Settings.ACTION_SETTINGS)) }.isFailure
                    }) { Text("Pengaturan suara", fontSize = 10.sp) }
                    TextButton(modifier = Modifier.weight(1f), onClick = { speech.refreshVoiceOptions() }) { Text("Muat ulang", fontSize = 10.sp) }
                }
                if (settingsFailed) Text("Buka pengaturan perangkat, lalu cari text-to-speech atau keluaran teks ke ucapan.", color = NaraMuted, fontSize = 10.sp, lineHeight = 15.sp)
            }
        }
        item {
            NaraCard("DALAM KENDALIMU", "Memori Nara") {
                Text(if (profile.durable) "Maksimal 80 pesan dan pilihan disimpan di perangkat ini, terpisah untuk tamu dan tiap akun; tidak disinkronkan atau dienkripsi. Hapus pada perangkat bersama." else "Penyimpanan gagal; perubahan hanya di memori aplikasi dan data lama mungkin masih tersimpan.", color = NaraMuted, fontSize = 11.sp, lineHeight = 16.sp)
                TextButton(onClick = { showForget = true }) { Text("Hapus percakapan & pilihan", color = Color(0xFFA04F45), fontSize = 11.sp) }
            }
        }
        item {
            NaraCard("LATIH INGATAN", "Putaran kecil") {
                Text("Lihat ide → jelaskan dengan kata sendiri → coba soal → ulangi berjeda.", color = NaraMuted, fontSize = 11.sp, lineHeight = 16.sp)
                Row {
                    TextButton(onClick = onPractice) { Text("Pilih soal →", fontSize = 11.sp) }
                    if (context != null) TextButton(onClick = onTrick) { Text("Langkah visual →", fontSize = 11.sp) }
                }
                TextButton(onClick = { send("Bantu aku melihat progres latihanku") }) { Text("Lihat ringkasan progres", fontSize = 11.sp) }
                TextButton(onClick = { send("Bantu aku memeriksa klaim dan bukti") }) { Text("Cek literasi", fontSize = 11.sp) }
            }
        }
        item {
            NaraCard("SUMBER PILIHAN", "Video untuk dijelajahi") {
                Text("Video eksternal belum ditinjau guru; periksa isi dan ketersediaannya.", color = NaraMuted, fontSize = 10.sp)
                listOf(
                    "Persamaan kuadrat · iTuition Indo" to "https://www.youtube.com/watch?v=Ji98TtKIJUQ",
                    "Gerak jatuh bebas · Tongsis Fisika" to "https://www.youtube.com/watch?v=jPAz051egM8",
                    "Persilangan monohibrid · LPC Jepara" to "https://www.youtube.com/watch?v=V5OxOK3yyjk",
                ).forEach { (title, url) -> TextButton(onClick = { runCatching { uri.openUri(url) } }) { Text("$title ↗", fontSize = 11.sp) } }
                Text("Android menggunakan respons lokal. AI daring opsional tersedia di web hanya bila akun dan backend telah dikonfigurasi.", color = NaraMuted, fontSize = 10.sp, lineHeight = 15.sp)
            }
        }
        item { Spacer(Modifier.height(8.dp)) }
    }
    if (showForget) AlertDialog(onDismissRequest = { showForget = false }, title = { Text("Hapus memori Nara?") },
        text = { Text("Percakapan dan pilihan profil ini dihapus dari perangkat. Progres latihan tidak ikut dihapus.") },
        confirmButton = { TextButton(onClick = { audio.stop(); profile = store.forget(scope); input = ""; onClearContext(); showForget = false }) { Text("Hapus") } },
        dismissButton = { TextButton(onClick = { showForget = false }) { Text("Batal") } })
    if (showNewChat) AlertDialog(onDismissRequest = { showNewChat = false }, title = { Text("Mulai obrolan baru?") },
        text = { Text("Pesan sebelumnya dihapus; pilihan belajar dan suara tetap ada.") },
        confirmButton = { TextButton(onClick = { audio.stop(); update(profile.copy(messages = NaraProfile().messages)); input = ""; showNewChat = false }) { Text("Mulai") } },
        dismissButton = { TextButton(onClick = { showNewChat = false }) { Text("Batal") } })
}

@Composable
private fun NaraCard(eyebrow: String, title: String, content: @Composable () -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.fillMaxWidth().padding(16.dp)) {
            Text(eyebrow, color = Color(0xFF9A8148), fontSize = 9.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            Text(title, color = NaraInk, fontSize = 15.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 3.dp, bottom = 9.dp))
            content()
        }
    }
}
