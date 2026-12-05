package id.cerdasku

import android.os.Bundle
import android.speech.tts.TextToSpeech
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.cerdasku.ui.ExamCatalogScreen
import java.util.Locale

private val Ink = Color(0xFF17223B)
private val Muted = Color(0xFF758099)
private val Purple = Color(0xFF6558E8)
private val Pale = Color(0xFFF5F6FC)
private val Mint = Color(0xFFE7F7F1)
private val Amber = Color(0xFFFFF2D6)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { CerdasKuApp() }
    }
}

private data class DemoQuestion(
    val subject: String,
    val topic: String,
    val prompt: String,
    val options: List<String>,
    val correct: Int,
    val explanation: String,
    val trick: String,
)

private val sampleQuestions = listOf(
    DemoQuestion(
        "Matematika", "Persamaan kuadrat",
        "Akar-akar persamaan x² − 5x + 6 = 0 adalah …",
        listOf("1 dan 6", "2 dan 3", "−2 dan −3", "5 dan 1"), 1,
        "Jumlah akar = 5 dan hasil kali akar = 6. Pasangan yang cocok adalah 2 dan 3.",
        "Cari dua faktor 6 yang jumlahnya 5. Jadi, (x − 2)(x − 3) = 0."
    ),
    DemoQuestion(
        "Fisika", "Gerak jatuh bebas",
        "Benda jatuh dari ketinggian 45 m. Jika g = 10 m/s², waktu jatuhnya …",
        listOf("2 s", "3 s", "4 s", "4,5 s"), 1,
        "Gunakan t = √(2h/g) = √(90/10) = √9 = 3 sekon.",
        "Untuk jatuh dari diam: t = √(2h/g). Pastikan satuan tinggi meter."
    ),
    DemoQuestion(
        "Biologi", "Genetika",
        "Pada persilangan Aa × Aa dengan dominansi penuh, rasio fenotip dominan : resesif adalah …",
        listOf("1 : 1", "2 : 1", "3 : 1", "9 : 3 : 3 : 1"), 2,
        "Kemungkinan genotipe AA, Aa, Aa, aa menghasilkan tiga fenotip dominan dan satu resesif.",
        "Buat kotak Punnett 2 × 2, lalu hitung fenotipnya. Rasio 3 : 1 berlaku untuk asumsi dominansi penuh."
    )
)

@Composable
private fun CerdasKuApp() {
    var selectedTab by rememberSaveable { mutableStateOf("Beranda") }
    var questionIndex by rememberSaveable { mutableIntStateOf(0) }
    var picked by rememberSaveable { mutableIntStateOf(-1) }
    var checked by rememberSaveable { mutableStateOf(false) }
    var xp by rememberSaveable { mutableIntStateOf(240) }
    var correctCount by rememberSaveable { mutableIntStateOf(0) }
    val speak = rememberIndonesianSpeaker()
    val question = sampleQuestions[questionIndex % sampleQuestions.size]

    MaterialTheme {
        Scaffold(
            containerColor = Pale,
            contentWindowInsets = WindowInsets.navigationBars,
            bottomBar = {
                NavigationBar(containerColor = Color.White) {
                    listOf("Beranda" to "⌂", "Latihan" to "✎", "UMPTN" to "▧", "OSN" to "◇", "Trik" to "✦", "Progres" to "↗").forEach { (label, icon) ->
                        NavigationBarItem(
                            selected = selectedTab == label,
                            onClick = { selectedTab = label },
                            icon = { Text(icon, fontSize = 19.sp, fontWeight = FontWeight.Bold) },
                            label = { Text(label, fontSize = 10.sp) },
                            alwaysShowLabel = true,
                        )
                    }
                }
            }
        ) { padding ->
            Column(Modifier.fillMaxSize().padding(padding).background(Pale)) {
                TopBar(xp = xp)
                when (selectedTab) {
                    "Beranda" -> HomeScreen(
                        xp = xp,
                        onStart = { selectedTab = "Latihan"; picked = -1; checked = false },
                        onTrick = { selectedTab = "Trik" },
                    )
                    "Latihan" -> QuizScreen(
                        question = question,
                        selected = picked,
                        checked = checked,
                        onSelect = { picked = it },
                        onCheck = {
                            if (picked >= 0 && !checked) {
                                checked = true
                                if (picked == question.correct) { correctCount += 1; xp += 10 }
                            }
                        },
                        onNext = {
                            questionIndex = (questionIndex + 1) % sampleQuestions.size
                            picked = -1
                            checked = false
                        },
                        onSpeak = { speak(question.prompt + " " + question.explanation) },
                    )
                    "UMPTN" -> ExamCatalogScreen(collection = "ptn")
                    "OSN" -> ExamCatalogScreen(collection = "osn")
                    "Trik" -> TrickScreen(onSpeak = { speak("Untuk persamaan kuadrat, jumlah akar adalah minus b per a dan hasil kali akar adalah c per a.") })
                    else -> ProgressScreen(correctCount = correctCount, xp = xp)
                }
            }
        }
    }
}

@Composable
private fun TopBar(xp: Int) {
    Row(
        Modifier.fillMaxWidth().background(Color.White).padding(horizontal = 20.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(36.dp).background(Purple, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
                Text("C", color = Color.White, fontWeight = FontWeight.Black, fontSize = 21.sp)
            }
            Spacer(Modifier.width(9.dp))
            Column {
                Text("CerdasKu", color = Ink, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp)
                Text("BELAJAR JADI MENYENANGKAN", color = Muted, fontSize = 8.sp, letterSpacing = 1.sp)
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("🔥 6", color = Ink, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Spacer(Modifier.width(12.dp))
            Surface(color = Amber, shape = RoundedCornerShape(14.dp)) {
                Text("✦ $xp XP", color = Color(0xFF9B6900), fontWeight = FontWeight.Bold, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp))
            }
        }
    }
}

@Composable
private fun HomeScreen(xp: Int, onStart: () -> Unit, onTrick: () -> Unit) {
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 18.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item { Spacer(Modifier.height(2.dp)) }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Selamat belajar,", color = Muted, fontSize = 14.sp)
                    Text("Raka! ✨", color = Ink, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold)
                    Text("Satu langkah kecil hari ini, ya.", color = Muted, fontSize = 13.sp)
                }
                Box(Modifier.size(58.dp).background(Color(0xFFE8E7FF), CircleShape), contentAlignment = Alignment.Center) {
                    Text("🧑‍🚀", fontSize = 30.sp)
                }
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Purple), shape = RoundedCornerShape(24.dp)) {
                Column(Modifier.fillMaxWidth().padding(20.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Surface(color = Color.White.copy(alpha = .18f), shape = RoundedCornerShape(20.dp)) {
                            Text("MISI HARI INI", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.sp, modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp))
                        }
                        Spacer(Modifier.weight(1f))
                        Text("⚡ 10 menit", color = Color.White.copy(alpha = .9f), fontSize = 12.sp)
                    }
                    Spacer(Modifier.height(14.dp))
                    Text("Tuntaskan 5 soal\nuntuk naik level!", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, lineHeight = 27.sp)
                    Spacer(Modifier.height(7.dp))
                    Text("Latihan disesuaikan dengan topik yang ingin kamu kuasai.", color = Color.White.copy(alpha = .83f), fontSize = 12.sp)
                    Spacer(Modifier.height(16.dp))
                    Button(onClick = onStart, colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Purple), shape = RoundedCornerShape(14.dp)) {
                        Text("Mulai misi", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard("72%", "Penguasaan", "🎯", Modifier.weight(1f))
                StatCard("6 hari", "Streak", "🔥", Modifier.weight(1f))
                StatCard("$xp", "Total XP", "⭐", Modifier.weight(1f))
            }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Lanjutkan belajar", color = Ink, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.weight(1f))
                Text("Lihat semua  ›", color = Purple, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
        }
        item {
            SubjectCard("🔢", "Matematika", "Aljabar & persamaan", 0.74f, Color(0xFFEDEBFF), onStart)
        }
        item { SubjectCard("⚛️", "Fisika", "Gerak dan gaya", 0.52f, Color(0xFFE2F6FA), onStart) }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Mint), shape = RoundedCornerShape(20.dp), modifier = Modifier.clickable { onTrick() }) {
                Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("💡", fontSize = 27.sp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Trik 30 detik", color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        Text("Lihat cara cepat tanpa menghafal panjang", color = Muted, fontSize = 11.sp)
                    }
                    Text("›", color = Purple, fontSize = 24.sp)
                }
            }
        }
        item { Spacer(Modifier.height(8.dp)) }
    }
}

@Composable
private fun StatCard(value: String, label: String, icon: String, modifier: Modifier = Modifier) {
    Card(modifier, colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.fillMaxWidth().padding(12.dp)) {
            Text(icon, fontSize = 17.sp)
            Spacer(Modifier.height(8.dp))
            Text(value, color = Ink, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
            Text(label, color = Muted, fontSize = 10.sp)
        }
    }
}

@Composable
private fun SubjectCard(icon: String, title: String, subtitle: String, progress: Float, tint: Color, onClick: () -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(20.dp), modifier = Modifier.clickable { onClick() }) {
        Row(Modifier.fillMaxWidth().padding(15.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(45.dp).background(tint, RoundedCornerShape(15.dp)), contentAlignment = Alignment.Center) { Text(icon, fontSize = 23.sp) }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(title, color = Ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                Text(subtitle, color = Muted, fontSize = 11.sp)
                Spacer(Modifier.height(7.dp))
                LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth().height(5.dp), color = Purple, trackColor = Pale)
            }
            Spacer(Modifier.width(10.dp))
            Text("${(progress * 100).toInt()}%", color = Purple, fontWeight = FontWeight.Bold, fontSize = 12.sp)
        }
    }
}

@Composable
private fun QuizScreen(
    question: DemoQuestion,
    selected: Int,
    checked: Boolean,
    onSelect: (Int) -> Unit,
    onCheck: () -> Unit,
    onNext: () -> Unit,
    onSpeak: () -> Unit,
) {
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("LATIHAN ADAPTIF", color = Purple, fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.3.sp)
                Text("Soal pilihan hari ini", color = Ink, fontSize = 21.sp, fontWeight = FontWeight.ExtraBold)
            }
            TextButton(onClick = onSpeak) { Text("🔊 Dengarkan", color = Purple, fontSize = 12.sp) }
        }
        Spacer(Modifier.height(12.dp))
        LinearProgressIndicator(progress = { .4f }, modifier = Modifier.fillMaxWidth().height(7.dp), color = Purple, trackColor = Color(0xFFE4E6F0))
        Text("2 dari 5 soal · ${question.subject} / ${question.topic}", color = Muted, fontSize = 11.sp, modifier = Modifier.padding(top = 8.dp, bottom = 16.dp))
        Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(22.dp)) {
            Column(Modifier.fillMaxWidth().padding(18.dp)) {
                Text(question.subject.uppercase(), color = Purple, fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.sp)
                Spacer(Modifier.height(8.dp))
                Text(question.prompt, color = Ink, fontSize = 18.sp, fontWeight = FontWeight.Bold, lineHeight = 25.sp)
                Spacer(Modifier.height(16.dp))
                question.options.forEachIndexed { index, option ->
                    val isSelected = selected == index
                    val right = checked && index == question.correct
                    val wrong = checked && isSelected && index != question.correct
                    val background = when { right -> Mint; wrong -> Color(0xFFFFEBE9); isSelected -> Color(0xFFEDEBFF); else -> Pale }
                    val border = when { right -> Color(0xFF32A879); wrong -> Color(0xFFE27269); isSelected -> Purple; else -> Color.Transparent }
                    Surface(
                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp).clickable(enabled = !checked) { onSelect(index) },
                        shape = RoundedCornerShape(13.dp), color = background, border = androidx.compose.foundation.BorderStroke(1.dp, border)
                    ) {
                        Row(Modifier.padding(horizontal = 12.dp, vertical = 13.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("${'A' + index}", color = if (isSelected || right) Purple else Muted, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Spacer(Modifier.width(10.dp))
                            Text(option, color = Ink, fontSize = 13.sp, modifier = Modifier.weight(1f))
                            if (right) Text("✓", color = Color(0xFF16875C), fontWeight = FontWeight.Bold)
                            if (wrong) Text("×", color = Color(0xFFC44E45), fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
        if (checked) {
            Spacer(Modifier.height(12.dp))
            Card(colors = CardDefaults.cardColors(containerColor = if (selected == question.correct) Mint else Amber), shape = RoundedCornerShape(18.dp)) {
                Column(Modifier.fillMaxWidth().padding(15.dp)) {
                    Text(if (selected == question.correct) "Tepat sekali! 🎉" else "Belum tepat — kita pahami bareng, ya." , color = Ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Spacer(Modifier.height(6.dp))
                    Text(question.explanation, color = Ink, fontSize = 12.sp, lineHeight = 18.sp)
                    Spacer(Modifier.height(7.dp))
                    Text("⚡ Trik: ${question.trick}", color = Ink, fontSize = 11.sp, lineHeight = 16.sp)
                }
            }
            Spacer(Modifier.height(10.dp))
            Button(onClick = onNext, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Purple), shape = RoundedCornerShape(14.dp)) {
                Text("Lanjut soal berikutnya", fontWeight = FontWeight.Bold)
            }
        } else {
            Spacer(Modifier.weight(1f))
            Button(onClick = onCheck, enabled = selected >= 0, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Purple), shape = RoundedCornerShape(14.dp)) {
                Text("Periksa jawaban", fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun TrickScreen(onSpeak: () -> Unit) {
    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Column {
                Spacer(Modifier.height(4.dp))
                Text("TRIK CEPAT", color = Purple, fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.3.sp)
                Text("Paham konsepnya,\nlebih cepat caranya.", color = Ink, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold, lineHeight = 28.sp)
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(22.dp)) {
                Column(Modifier.fillMaxWidth().padding(18.dp)) {
                    Text("🔢  MATEMATIKA · ALJABAR", color = Purple, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = .6.sp)
                    Spacer(Modifier.height(11.dp))
                    Text("Jumlah & hasil kali akar", color = Ink, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
                    Text("Persamaan kuadrat · 30 detik", color = Muted, fontSize = 12.sp)
                    Spacer(Modifier.height(15.dp))
                    Surface(color = Color(0xFFF2F0FF), shape = RoundedCornerShape(16.dp)) {
                        Column(Modifier.fillMaxWidth().padding(15.dp)) {
                            Text("ax² + bx + c = 0", color = Ink, fontWeight = FontWeight.Bold, fontSize = 18.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                            Spacer(Modifier.height(8.dp))
                            Text("Jumlah akar  =  −b/a\nHasil kali       =   c/a", color = Purple, fontWeight = FontWeight.Bold, fontSize = 15.sp, lineHeight = 23.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    Text("Contoh: x² − 5x + 6 = 0", color = Ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Text("Jumlah akar 5, hasil kali 6. Cari pasangan faktor 6 yang jumlahnya 5 → 2 dan 3.", color = Muted, fontSize = 12.sp, lineHeight = 18.sp)
                    Spacer(Modifier.height(11.dp))
                    Text("⚠️ Cek tanda: jumlah akar memakai −b/a. Trik ini membantu memeriksa akar, bukan menggantikan semua metode.", color = Color(0xFF795600), fontSize = 11.sp, lineHeight = 16.sp)
                    TextButton(onClick = onSpeak) { Text("🔊 Dengarkan penjelasan", color = Purple) }
                }
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Mint), shape = RoundedCornerShape(18.dp)) {
                Column(Modifier.padding(16.dp)) {
                    Text("🧠 Kenapa trik ini bekerja?", color = Ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Spacer(Modifier.height(6.dp))
                    Text("Karena koefisien persamaan kuadrat menyimpan hubungan langsung dengan kedua akar. Pahami polanya, lalu gunakan untuk cek jawaban.", color = Muted, fontSize = 12.sp, lineHeight = 18.sp)
                }
            }
        }
        item { Spacer(Modifier.height(8.dp)) }
    }
}

@Composable
private fun ProgressScreen(correctCount: Int, xp: Int) {
    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Column {
                Spacer(Modifier.height(4.dp))
                Text("PROGRES BELAJAR", color = Purple, fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.3.sp)
                Text("Kamu sedang bertumbuh 🌱", color = Ink, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
                Text("Yang penting konsisten, bukan sempurna.", color = Muted, fontSize = 12.sp)
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(22.dp)) {
                Column(Modifier.fillMaxWidth().padding(18.dp)) {
                    Text("Minggu ini", color = Ink, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    Spacer(Modifier.height(14.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Bottom) {
                        listOf("S" to .35f, "S" to .62f, "R" to .47f, "K" to .82f, "J" to .56f, "S" to .72f, "M" to .25f).forEachIndexed { i, (day, value) ->
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(Modifier.width(22.dp).height((78 * value).dp).background(if (i == 3) Purple else Color(0xFFDCD9FF), RoundedCornerShape(8.dp)))
                                Spacer(Modifier.height(6.dp))
                                Text(day, color = Muted, fontSize = 10.sp)
                            }
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    Text("4 hari aktif · 32 soal dicoba · $correctCount benar di sesi ini", color = Muted, fontSize = 11.sp)
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard("$xp", "XP terkumpul", "⭐", Modifier.weight(1f))
                StatCard("${if (correctCount == 0) 72 else 78}%", "Penguasaan", "🎯", Modifier.weight(1f))
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFE7F6F1)), shape = RoundedCornerShape(20.dp)) {
                Column(Modifier.padding(17.dp)) {
                    Text("✨ Catatan untukmu", color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Spacer(Modifier.height(6.dp))
                    Text("Kesalahan adalah petunjuk topik mana yang perlu dilatih lagi. Coba ulangi satu soal besok — progresmu sudah tercatat di demo ini.", color = Muted, fontSize = 12.sp, lineHeight = 18.sp)
                }
            }
        }
    }
}

@Composable
private fun rememberIndonesianSpeaker(): (String) -> Unit {
    val context = LocalContext.current
    val speaker = remember(context) { IndonesianSpeaker(context) }
    DisposableEffect(speaker) { onDispose { speaker.close() } }
    return remember(speaker) { { text -> speaker.speak(text) } }
}

private class IndonesianSpeaker(context: android.content.Context) : TextToSpeech.OnInitListener {
    private var ready = false
    private val engine = TextToSpeech(context.applicationContext, this)
    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            ready = engine.setLanguage(Locale("id", "ID")) >= TextToSpeech.LANG_AVAILABLE
        }
    }
    fun speak(text: String) {
        if (ready) engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "cerdasku-${System.currentTimeMillis()}")
    }
    fun close() { engine.stop(); engine.shutdown() }
}
