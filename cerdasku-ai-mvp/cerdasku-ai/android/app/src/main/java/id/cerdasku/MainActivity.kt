package id.cerdasku

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.cerdasku.data.DemoQuestion
import id.cerdasku.data.SessionProgress
import id.cerdasku.data.sampleQuestions
import id.cerdasku.ui.ComparisonView
import id.cerdasku.ui.ExamCatalogScreen
import id.cerdasku.ui.HumanAudioController
import id.cerdasku.ui.QuestionTrick
import id.cerdasku.ui.rememberHumanAudioController

private val Ink = Color(0xFF17223B)
private val Muted = Color(0xFF758099)
private val Purple = Color(0xFF6558E8)
private val Pale = Color(0xFFF5F6FC)
private val Mint = Color(0xFFE7F7F1)
private val Amber = Color(0xFFFFF2D6)
private val SessionProgressSaver = listSaver<SessionProgress, String>(
    save = { it.saveRows() }, restore = { SessionProgress.restoreRows(it) },
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { CerdasKuApp() }
    }
}

@Composable
private fun CerdasKuApp() {
    var selectedTab by rememberSaveable { mutableStateOf("Beranda") }
    var questionIndex by rememberSaveable { mutableIntStateOf(0) }
    var picked by rememberSaveable { mutableIntStateOf(-1) }
    var checked by rememberSaveable { mutableStateOf(false) }
    var session by rememberSaveable(stateSaver = SessionProgressSaver) { mutableStateOf(SessionProgress()) }
    val recordAttempt: (String, Boolean) -> Unit = { id, correct -> session = session.record(id, correct) }
    // If the process is recreated, a missing context is safer than showing an unrelated trick.
    var activeTrick by remember { mutableStateOf<QuestionTrick?>(null) }
    val tabState = rememberSaveableStateHolder()
    val audio = rememberHumanAudioController()
    LaunchedEffect(selectedTab) { audio.stop() }
    val question = sampleQuestions[questionIndex % sampleQuestions.size]
    val selectCatalogQuestion: (QuestionTrick) -> Unit = { activeTrick = it }
    val clearCatalogQuestion: () -> Unit = { activeTrick = null }
    val openCatalogTrick: (QuestionTrick) -> Unit = { context ->
        activeTrick = context
        selectedTab = "Trik"
    }

    MaterialTheme {
        Scaffold(
            containerColor = Pale,
            contentWindowInsets = WindowInsets.navigationBars,
            bottomBar = {
                NavigationBar(containerColor = Color.White) {
                    listOf("Beranda" to "⌂", "Latihan" to "✎", "UMPTN" to "▧", "OSN" to "◇", "Trik" to "✦", "Progres" to "↗").forEach { (label, icon) ->
                        NavigationBarItem(
                            selected = selectedTab == label || (selectedTab == "Demo" && label == "Latihan"),
                            onClick = { if (label != "Trik") activeTrick = null; selectedTab = label },
                            icon = { Text(icon, fontSize = 19.sp, fontWeight = FontWeight.Bold) },
                            label = { Text(label, fontSize = 10.sp) },
                            alwaysShowLabel = true,
                        )
                    }
                }
            }
        ) { padding ->
            Column(Modifier.fillMaxSize().padding(padding).background(Pale)) {
                TopBar(xp = session.xp, attempts = session.attempts)
                tabState.SaveableStateProvider(selectedTab) {
                    when (selectedTab) {
                        "Beranda" -> HomeScreen(
                            progress = session,
                            onStart = { index ->
                                questionIndex = index
                                picked = -1
                                checked = false
                                activeTrick = sampleQuestions[index].asTrick()
                                selectedTab = "Demo"
                            },
                            onTrick = { selectedTab = "Trik" },
                        )
                        "Latihan" -> ExamCatalogScreen(collection = "sma", audio = audio, onContext = selectCatalogQuestion, onClearContext = clearCatalogQuestion, onTrick = openCatalogTrick, onAttempt = recordAttempt)
                        "Demo" -> QuizScreen(
                            question = question,
                            number = questionIndex + 1,
                            total = sampleQuestions.size,
                            selected = picked,
                            checked = checked,
                            onSelect = { picked = it },
                            onCheck = {
                                if (picked >= 0 && !checked) {
                                    checked = true
                                    recordAttempt(question.id, picked == question.correct)
                                }
                            },
                            onNext = {
                                questionIndex = (questionIndex + 1) % sampleQuestions.size
                                activeTrick = sampleQuestions[questionIndex].asTrick()
                                picked = -1
                                checked = false
                            },
                            onTrick = { activeTrick = question.asTrick(); selectedTab = "Trik" },
                            audio = audio,
                        )
                        "UMPTN" -> ExamCatalogScreen(collection = "ptn", audio = audio, onContext = selectCatalogQuestion, onClearContext = clearCatalogQuestion, onTrick = openCatalogTrick, onAttempt = recordAttempt)
                        "OSN" -> ExamCatalogScreen(collection = "osn", audio = audio, onContext = selectCatalogQuestion, onClearContext = clearCatalogQuestion, onTrick = openCatalogTrick, onAttempt = recordAttempt)
                        "Trik" -> TrickScreen(
                            context = activeTrick,
                            onBack = { selectedTab = activeTrick?.origin ?: "Latihan" },
                            audio = audio,
                        )
                        else -> ProgressScreen(progress = session)
                    }
                }
            }
        }
    }
}

@Composable
private fun TopBar(xp: Int, attempts: Long) {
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
            Text("✎ $attempts", color = Ink, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Spacer(Modifier.width(12.dp))
            Surface(color = Amber, shape = RoundedCornerShape(14.dp)) {
                Text("✦ $xp XP", color = Color(0xFF9B6900), fontWeight = FontWeight.Bold, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp))
            }
        }
    }
}

@Composable
private fun HomeScreen(progress: SessionProgress, onStart: (Int) -> Unit, onTrick: () -> Unit) {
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
                    Text("Mulai dengan\nsatu soal!", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, lineHeight = 27.sp)
                    Spacer(Modifier.height(7.dp))
                    Text("Pilih soal contoh dan pelajari dua cara penyelesaiannya.", color = Color.White.copy(alpha = .83f), fontSize = 12.sp)
                    Spacer(Modifier.height(16.dp))
                    Button(onClick = { onStart(0) }, colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Purple), shape = RoundedCornerShape(14.dp)) {
                        Text("Mulai misi", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard(progress.accuracy()?.let { "$it%" } ?: "—", "Akurasi sesi", "🎯", Modifier.weight(1f))
                StatCard("${progress.attempts}", "Jawaban sesi", "✎", Modifier.weight(1f))
                StatCard("${progress.xp}", "XP sesi", "⭐", Modifier.weight(1f))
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
            SubjectCard("🔢", "Matematika", "Aljabar & persamaan", progress.accuracy("math-quadratic"), Color(0xFFEDEBFF)) { onStart(0) }
        }
        item { SubjectCard("⚛️", "Fisika", "Gerak dan gaya", progress.accuracy("physics-fall"), Color(0xFFE2F6FA)) { onStart(1) } }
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
private fun SubjectCard(icon: String, title: String, subtitle: String, accuracy: Int?, tint: Color, onClick: () -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(20.dp), modifier = Modifier.clickable { onClick() }) {
        Row(Modifier.fillMaxWidth().padding(15.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(45.dp).background(tint, RoundedCornerShape(15.dp)), contentAlignment = Alignment.Center) { Text(icon, fontSize = 23.sp) }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(title, color = Ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                Text(subtitle, color = Muted, fontSize = 11.sp)
                Text("Akurasi soal contoh sesi ini", color = Muted, fontSize = 9.sp)
                Spacer(Modifier.height(7.dp))
                LinearProgressIndicator(progress = { (accuracy ?: 0) / 100f }, modifier = Modifier.fillMaxWidth().height(5.dp), color = Purple, trackColor = Pale)
            }
            Spacer(Modifier.width(10.dp))
            Text(accuracy?.let { "$it%" } ?: "—", color = Purple, fontWeight = FontWeight.Bold, fontSize = 12.sp)
        }
    }
}

@Composable
private fun QuizScreen(
    question: DemoQuestion,
    number: Int,
    total: Int,
    selected: Int,
    checked: Boolean,
    onSelect: (Int) -> Unit,
    onCheck: () -> Unit,
    onNext: () -> Unit,
    onTrick: () -> Unit,
    audio: HumanAudioController,
) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(18.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("LATIHAN SINGKAT", color = Purple, fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.3.sp)
                Text("Soal pilihan hari ini", color = Ink, fontSize = 21.sp, fontWeight = FontWeight.ExtraBold)
            }
        }
        Spacer(Modifier.height(12.dp))
        LinearProgressIndicator(progress = { number.toFloat() / total }, modifier = Modifier.fillMaxWidth().height(7.dp), color = Purple, trackColor = Color(0xFFE4E6F0))
        Text("$number dari $total soal singkat · ${question.subject} / ${question.topic}", color = Muted, fontSize = 11.sp, modifier = Modifier.padding(top = 8.dp, bottom = 16.dp))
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
        TextButton(onClick = onTrick) { Text("Lihat trik untuk soal ini", color = Purple) }
        if (checked) {
            Spacer(Modifier.height(12.dp))
            Card(colors = CardDefaults.cardColors(containerColor = if (selected == question.correct) Mint else Amber), shape = RoundedCornerShape(18.dp)) {
                Column(Modifier.fillMaxWidth().padding(15.dp)) {
                    Text(if (selected == question.correct) "Tepat sekali! 🎉" else "Belum tepat — kita pahami bareng, ya." , color = Ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
            }
            ComparisonView(question.asTrick().asComparison(), audio)
            Spacer(Modifier.height(10.dp))
            Button(onClick = onNext, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Purple), shape = RoundedCornerShape(14.dp)) {
                Text("Lanjut soal berikutnya", fontWeight = FontWeight.Bold)
            }
        } else {
            Spacer(Modifier.height(12.dp))
            Button(onClick = onCheck, enabled = selected >= 0, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Purple), shape = RoundedCornerShape(14.dp)) {
                Text("Periksa jawaban", fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun TrickScreen(context: QuestionTrick?, onBack: () -> Unit, audio: HumanAudioController) {
    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Column {
                Spacer(Modifier.height(4.dp))
                Text("TRIK UNTUK SOAL AKTIF", color = Purple, fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.3.sp)
                Text("Trik cepat terkait", color = Ink, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
                Text("Pembahasan mengikuti soal yang dipilih, bukan contoh dari topik lain.", color = Muted, fontSize = 12.sp)
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(22.dp)) {
                Column(Modifier.fillMaxWidth().padding(18.dp)) {
                    if (context == null) {
                        Text("Belum ada soal aktif. Pilih soal dari latihan untuk melihat trik yang sesuai.", color = Ink, fontSize = 13.sp, lineHeight = 20.sp)
                    } else {
                        Text("${context.subject} · ${context.topic}", color = Purple, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(9.dp))
                        Text(context.prompt, color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp, lineHeight = 21.sp)
                        ComparisonView(context.asComparison(), audio)
                    }
                    TextButton(onClick = onBack) { Text(if (context == null) "Pilih soal latihan" else "Kembali ke soal", color = Purple) }
                }
            }
        }
        item { Spacer(Modifier.height(8.dp)) }
    }
}

@Composable
private fun ProgressScreen(progress: SessionProgress) {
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
                    Text("Hasil sesi demo", color = Ink, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    Spacer(Modifier.height(10.dp))
                    Text("${progress.correct} benar dari ${progress.attempts} jawaban", color = Ink, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text("Termasuk latihan singkat dan bank soal. Akurasi bukan ukuran penguasaan.", color = Muted, fontSize = 11.sp, lineHeight = 16.sp, modifier = Modifier.padding(top = 4.dp))
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard("${progress.xp}", "XP sesi", "⭐", Modifier.weight(1f))
                StatCard(progress.accuracy()?.let { "$it%" } ?: "—", "Akurasi sesi", "🎯", Modifier.weight(1f))
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFE7F6F1)), shape = RoundedCornerShape(20.dp)) {
                Column(Modifier.padding(17.dp)) {
                    Text("✨ Catatan untukmu", color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Spacer(Modifier.height(6.dp))
                    Text("XP diberikan sekali untuk jawaban benar pertama per soal. Hasil hanya untuk sesi demo dan dapat hilang saat aplikasi ditutup; belum tersinkron ke Supabase. Riwayat harian dan jadwal ulang Android belum tersedia. Soal masih draf dan perlu ditinjau guru.", color = Muted, fontSize = 12.sp, lineHeight = 18.sp)
                }
            }
        }
        item { Spacer(Modifier.height(8.dp)) }
    }
}
