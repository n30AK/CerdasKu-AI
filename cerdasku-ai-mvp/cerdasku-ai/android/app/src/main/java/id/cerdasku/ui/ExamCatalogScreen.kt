package id.cerdasku.ui

import id.cerdasku.data.SessionProgress

import android.content.Context
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject

private val CatalogInk = Color(0xFF202637)
private val CatalogMuted = Color(0xFF69717E)
private val CatalogPurple = Color(0xFF514691)

private data class CatalogSource(
    val kind: String,
    val exam: String?,
    val year: Int?,
    val name: String,
    val url: String?,
    val license: String?,
    val review: String,
    val reviewer: String?,
    val reviewedAt: String?,
)

private data class CatalogQuestion(
    val id: String,
    val collection: String,
    val grade: String?,
    val subject: String,
    val topic: String,
    val prompt: String,
    val options: List<String>,
    val answer: String,
    val general: List<String>,
    val quick: List<String>,
    val quickCondition: String,
    val conditionSpeech: String?,
    val links: List<ComparisonLink>,
    val comparisonDepth: String,
    val source: CatalogSource,
)

private data class CatalogMaterial(
    val id: String,
    val collection: String,
    val subject: String,
    val title: String,
    val summary: String,
    val theory: List<String>,
    val quick: List<String>,
    val quickCondition: String,
    val conditionSpeech: String?,
    val links: List<ComparisonLink>,
    val comparisonDepth: String,
    val source: CatalogSource,
)

private data class ExamCatalog(val questions: List<CatalogQuestion>, val materials: List<CatalogMaterial>)

private fun JSONArray.stringList(): List<String> = (0 until length()).map { getString(it) }
private fun JSONArray.intList(): List<Int> = (0 until length()).map { getInt(it) }
private fun JSONObject.optionalText(key: String): String? = if (!has(key) || isNull(key)) null else getString(key)

private fun JSONObject.comparisonLinks(): List<ComparisonLink> {
    val rows = optJSONArray("comparison") ?: return emptyList()
    // A malformed row must not turn an incomplete derivation into a claimed detailed one.
    return runCatching {
        (0 until rows.length()).map { index ->
            val link = rows.getJSONObject(index)
            ComparisonLink(link.getJSONArray("general").intList(), link.getJSONArray("quick").intList(), link.getString("how"), link.getString("why"), link.optionalText("speech"))
        }
    }.getOrDefault(emptyList())
}

private fun JSONObject.catalogSource(): CatalogSource {
    val obj = getJSONObject("source")
    return CatalogSource(
        kind = obj.getString("kind"),
        exam = obj.optionalText("exam"),
        year = if (obj.isNull("year")) null else obj.getInt("year"),
        name = obj.getString("name"),
        url = obj.optionalText("url"),
        license = obj.optionalText("license"),
        review = obj.getString("review"),
        reviewer = obj.optionalText("reviewer"),
        reviewedAt = obj.optionalText("reviewedAt"),
    )
}

/** The same checked-in JSON is bundled as an Android asset and generated into the web demo. */
private fun loadExamCatalog(context: Context): ExamCatalog {
    val json = context.assets.open("exam-bank.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
    val root = JSONObject(json)
    require(root.getInt("schemaVersion") == 1) { "Versi katalog tidak didukung" }
    val questionRows = root.getJSONArray("questions")
    val questions = (0 until questionRows.length()).map { index ->
        val row = questionRows.getJSONObject(index)
        CatalogQuestion(
            id = row.getString("id"), collection = row.getString("collection"), grade = row.optionalText("grade"),
            subject = row.getString("subject"), topic = row.getString("topic"),
            prompt = row.getString("prompt"), options = row.getJSONArray("options").stringList(),
            answer = row.getString("answer"), general = row.getJSONArray("general").stringList(),
            quick = row.getJSONArray("quick").stringList(), quickCondition = row.getString("quickCondition"), conditionSpeech = row.optionalText("conditionSpeech"),
            links = row.comparisonLinks(), comparisonDepth = row.optionalText("comparisonDepth") ?: "summary", source = row.catalogSource(),
        )
    }
    val materialRows = root.getJSONArray("materials")
    val materials = (0 until materialRows.length()).map { index ->
        val row = materialRows.getJSONObject(index)
        CatalogMaterial(
            id = row.getString("id"), collection = row.getString("collection"),
            subject = row.getString("subject"), title = row.getString("title"),
            summary = row.getString("summary"), theory = row.getJSONArray("theory").stringList(),
            quick = row.getJSONArray("quick").stringList(), quickCondition = row.getString("quickCondition"), conditionSpeech = row.optionalText("conditionSpeech"),
            links = row.comparisonLinks(), comparisonDepth = row.optionalText("comparisonDepth") ?: "summary", source = row.catalogSource(),
        )
    }
    return ExamCatalog(questions, materials)
}

@Composable
fun ExamCatalogScreen(
    collection: String,
    audio: HumanAudioController,
    onContext: (QuestionTrick) -> Unit,
    onClearContext: () -> Unit,
    onTrick: (QuestionTrick) -> Unit,
    onAttempt: (String, Boolean) -> Unit,
    progress: SessionProgress,
) {
    val context = LocalContext.current
    val catalog = remember(context) { runCatching { loadExamCatalog(context) }.getOrNull() }
    var subject by rememberSaveable(collection) { mutableStateOf("Semua") }
    var grade by rememberSaveable(collection) { mutableStateOf("Semua kelas") }
    var year by rememberSaveable(collection) { mutableStateOf("Semua tahun") }
    var query by rememberSaveable(collection) { mutableStateOf("") }
    var status by rememberSaveable(collection) { mutableStateOf("Semua soal") }
    val osn = collection == "osn"
    val school = collection == "sma"

    if (catalog == null) {
        Text("Katalog belum tersedia. Pastikan aset exam-bank.json ikut dibangun.", color = CatalogMuted, modifier = Modifier.padding(20.dp))
        return
    }

    val allQuestions = catalog.questions.filter { it.collection == collection }
    val allMaterials = catalog.materials.filter { it.collection == collection }
    val subjects = (allQuestions.map { it.subject } + allMaterials.map { it.subject }).distinct().sorted()
    val years = allQuestions.mapNotNull { it.source.year }.distinct().sortedDescending().map { it.toString() }
    val search = query.trim()
    val filteredQuestions = allQuestions.filter { item ->
        (subject == "Semua" || item.subject == subject) &&
            (!school || grade == "Semua kelas" || item.grade == grade) &&
            (year == "Semua tahun" || (year == "Contoh" && item.source.year == null) || item.source.year?.toString() == year) &&
            (status == "Semua soal" || (status == "Belum dicoba" && (progress.questions[item.id]?.attempts ?: 0) == 0) ||
                (status == "Sudah dicoba" && (progress.questions[item.id]?.attempts ?: 0) > 0)) &&
            (search.isEmpty() || listOf(item.subject, item.topic, item.prompt, item.source.exam.orEmpty(), item.source.year?.toString().orEmpty())
                .any { it.contains(search, ignoreCase = true) })
    }
    val filteredMaterials = allMaterials.filter { item ->
        (subject == "Semua" || item.subject == subject) &&
            (search.isEmpty() || listOf(item.subject, item.title, item.summary).any { it.contains(search, ignoreCase = true) })
    }
    val hasLicensed = allQuestions.any { it.source.kind == "licensed" }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column {
                Spacer(Modifier.height(6.dp))
                Text(if (school) "LATIHAN BERDASARKAN KELAS" else if (osn) "OLIMPIADE SAINS NASIONAL" else "PERSIAPAN SELEKSI MASUK PTN", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 10.sp)
                Text(if (school) "Latihan kelas X, XI & XII" else if (osn) "Materi & soal OSN" else "Bank soal UMPTN & PTN", color = CatalogInk, fontWeight = FontWeight.ExtraBold, fontSize = 22.sp)
                Text("Pilih jawaban, periksa, lalu pelajari dua cara penyelesaian dan batas berlakunya.", color = CatalogMuted, fontSize = 12.sp)
            }
        }
        item {
            val notice = if (school) {
                "Latihan ini contoh orisinal dan variasi angka, masih draf dan perlu ditinjau guru. Penempatan kelas dapat berbeda menurut kurikulum sekolah."
            } else if (hasLicensed) {
                "Setiap soal berlabel sumber dan tahun; contoh orisinal dibedakan dari arsip berizin."
            } else {
                "Arsip soal resmi per tahun belum tersedia. Ini contoh orisinal, bukan soal UMPTN/OSN asli; semuanya draf dan perlu ditinjau guru."
            }
            Text(notice, color = CatalogInk, fontSize = 11.sp, lineHeight = 17.sp,
                modifier = Modifier.fillMaxWidth().background(Color(0xFFFFFAE8), RoundedCornerShape(16.dp)).padding(14.dp))
        }
        item {
            OutlinedTextField(
                value = query, onValueChange = { query = it.take(120); onClearContext() },
                modifier = Modifier.fillMaxWidth(), singleLine = true,
                label = { Text("Cari topik atau soal") },
            )
        }
        item {
            Column {
                if (school) {
                    Text("Kelas", color = CatalogMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    CatalogFilterRow(listOf("Semua kelas", "X", "XI", "XII"), grade) { grade = it; subject = "Semua"; onClearContext() }
                }
                Text("Mata pelajaran", color = CatalogMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                CatalogFilterRow(listOf("Semua") + subjects, subject) { subject = it; onClearContext() }
                if (!school) {
                    Text("Tahun soal", color = CatalogMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    CatalogFilterRow(listOf("Semua tahun", "Contoh") + years, year) { year = it; onClearContext() }
                }
                Text("Status latihan", color = CatalogMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                CatalogFilterRow(listOf("Semua soal", "Belum dicoba", "Sudah dicoba"), status) { status = it; onClearContext() }
                TextButton(onClick = { subject = "Semua"; grade = "Semua kelas"; year = "Semua tahun"; status = "Semua soal"; query = ""; onClearContext() }) {
                    Text("Atur ulang filter", color = CatalogPurple, fontSize = 11.sp)
                }
            }
        }
        if (osn) {
            item { CatalogSectionTitle("Materi OSN", "${filteredMaterials.size} materi") }
            if (filteredMaterials.isEmpty()) item { CatalogEmpty("Tidak ada materi yang cocok dengan pencarian atau mapel ini.") }
            items(filteredMaterials, key = { "material-${it.id}" }) { item -> CatalogMaterialCard(item, audio) }
        }
        item { CatalogSectionTitle(if (osn) "Soal latihan OSN" else "Kumpulan soal", "${filteredQuestions.size} soal · ${filteredQuestions.count { (progress.questions[it.id]?.attempts ?: 0) > 0 }} dicoba") }
        if (filteredQuestions.isEmpty()) item { CatalogEmpty("Belum ada soal untuk filter tersebut. Coba pilihan lain atau tambahkan arsip berizin.") }
        items(filteredQuestions, key = { "question-${it.id}" }) { item -> CatalogQuestionCard(item, audio, onContext, onTrick, onAttempt, progress.questions[item.id]?.attempts ?: 0) }
        item { Text("Percobaan masuk progres contoh. Progres tamu bersifat sesi; progres akun dapat disinkronkan. Jadwal ulang belum ditampilkan di Android. Contoh perlu review guru.", color = CatalogMuted, fontSize = 10.sp, modifier = Modifier.padding(vertical = 12.dp)) }
    }
}

@Composable
private fun CatalogFilterRow(options: List<String>, current: String, onSelect: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        options.forEach { option ->
            val active = current == option
            TextButton(
                onClick = { onSelect(option) },
                modifier = Modifier.background(if (active) Color(0xFFFFEAA7) else Color.Transparent, RoundedCornerShape(14.dp))
                    .semantics { selected = active },
            ) {
                Text(option, color = if (active) CatalogInk else CatalogMuted, fontWeight = if (active) FontWeight.Bold else FontWeight.Normal, fontSize = 11.sp)
            }
        }
    }
}

@Composable
private fun CatalogSectionTitle(title: String, count: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(title, color = CatalogInk, fontSize = 16.sp, fontWeight = FontWeight.Bold)
        Text(count, color = CatalogMuted, fontSize = 11.sp)
    }
}

@Composable
private fun CatalogEmpty(message: String) {
    Text(message, color = CatalogMuted, fontSize = 12.sp, modifier = Modifier.padding(vertical = 8.dp))
}

private fun sourceLabel(source: CatalogSource): String {
    val review = if (source.review == "verified") "Ditinjau ${source.reviewer.orEmpty()} · ${source.reviewedAt.orEmpty()}" else "Draf · belum ditinjau guru"
    return if (source.kind == "original") "Contoh orisinal · bukan soal resmi · $review"
    else "${source.exam.orEmpty()} ${source.year ?: ""} · ${source.name} · ${source.license.orEmpty()} · $review"
}

@Composable
private fun CatalogSourceInfo(source: CatalogSource) {
    val uriHandler = LocalUriHandler.current
    Text(sourceLabel(source), color = CatalogMuted, fontSize = 10.sp, lineHeight = 15.sp)
    val url = source.url
    if (source.kind == "licensed" && url != null && Uri.parse(url).scheme == "https") {
        TextButton(onClick = { runCatching { uriHandler.openUri(url) } }) { Text("Lihat sumber", color = CatalogPurple, fontSize = 11.sp) }
    }
}

private fun CatalogQuestion.asTrick(): QuestionTrick = QuestionTrick(
    subject = subject, topic = topic, prompt = prompt, steps = quick, condition = quickCondition,
    origin = when (collection) { "sma" -> "Latihan"; "ptn" -> "UMPTN"; else -> "OSN" },
    id = id, general = general, answerText = "$answer. ${options.getOrNull(answer.firstOrNull()?.minus('A') ?: -1).orEmpty()}",
    links = links, comparisonDepth = comparisonDepth, conditionSpeech = conditionSpeech,
)

@Composable
private fun CatalogQuestionCard(item: CatalogQuestion, audio: HumanAudioController, onContext: (QuestionTrick) -> Unit, onTrick: (QuestionTrick) -> Unit, onAttempt: (String, Boolean) -> Unit, attempts: Int) {
    var expanded by rememberSaveable(item.id) { mutableStateOf(false) }
    var selected by rememberSaveable(item.id) { mutableIntStateOf(-1) }
    var checked by rememberSaveable(item.id) { mutableStateOf(false) }
    val answerIndex = item.answer.firstOrNull()?.minus('A') ?: -1
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.fillMaxWidth().padding(16.dp)) {
            Text("${item.subject}${item.grade?.let { " · Kelas $it" } ?: ""} · ${item.topic}", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 11.sp)
            Spacer(Modifier.height(5.dp))
            CatalogSourceInfo(item.source)
            Text(if (attempts > 0) "$attempts kali dicoba" else "Belum dicoba", color = CatalogMuted, fontSize = 10.sp)
            Spacer(Modifier.height(10.dp))
            Text(item.prompt, color = CatalogInk, fontWeight = FontWeight.Bold, fontSize = 14.sp, lineHeight = 20.sp)
            Spacer(Modifier.height(8.dp))
            item.options.forEachIndexed { index, option ->
                val tint = when {
                    checked && index == answerIndex -> Color(0xFFE7F7F1)
                    checked && index == selected && index != answerIndex -> Color(0xFFFFEBE9)
                    index == selected -> Color(0xFFEDEBFF)
                    else -> Color(0xFFF5F6FC)
                }
                Surface(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp).clickable(enabled = !checked) {
                        selected = index
                        onContext(item.asTrick())
                    },
                    shape = RoundedCornerShape(12.dp), color = tint,
                ) {
                    Text("${'A' + index}. $option", color = CatalogInk, fontSize = 12.sp, lineHeight = 20.sp, modifier = Modifier.padding(10.dp))
                }
            }
            TextButton(
                enabled = selected >= 0,
                onClick = {
                    if (checked) { selected = -1; checked = false; expanded = false }
                    else { checked = true; expanded = true; onAttempt(item.id, selected == answerIndex) }
                    onContext(item.asTrick())
                },
            ) { Text(if (checked) "Coba lagi" else "Periksa jawaban", color = if (selected >= 0) CatalogPurple else CatalogMuted, fontWeight = FontWeight.Bold, fontSize = 11.sp) }
            TextButton(onClick = { onTrick(item.asTrick()) }) { Text("Lihat trik untuk soal ini", color = CatalogPurple, fontSize = 11.sp) }
            if (checked) {
                Text(if (selected == answerIndex) "Tepat!" else "Belum tepat.", color = CatalogInk, fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
            TextButton(onClick = { expanded = !expanded }) {
                Text(if (expanded) "Tutup pembahasan" else "Lihat kunci dan dua cara penyelesaian", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 11.sp)
            }
            if (expanded) {
                Text("Kunci: ${item.answer}. ${item.options.getOrNull(answerIndex).orEmpty()}", color = Color(0xFF16875C), fontWeight = FontWeight.Bold, fontSize = 12.sp)
                ComparisonView(item.asTrick().asComparison(), audio)
            }
        }
    }
}

@Composable
private fun CatalogMaterialCard(item: CatalogMaterial, audio: HumanAudioController) {
    var expanded by rememberSaveable(item.id) { mutableStateOf(false) }
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.fillMaxWidth().padding(16.dp)) {
            Text("${item.subject} · Materi OSN", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 11.sp)
            Spacer(Modifier.height(5.dp))
            CatalogSourceInfo(item.source)
            Spacer(Modifier.height(10.dp))
            Text(item.title, color = CatalogInk, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            Text(item.summary, color = CatalogMuted, fontSize = 12.sp, lineHeight = 18.sp)
            Text("${item.theory.size} landasan teori · ${item.quick.size} strategi · ${if (item.comparisonDepth == "detailed") "asal trik rinci" else "hubungan ringkas"}", color = CatalogPurple, fontSize = 10.sp, modifier = Modifier.padding(top = 8.dp))
            TextButton(onClick = { expanded = !expanded }) {
                Text(if (expanded) "Tutup materi" else "Buka materi dan strategi", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 11.sp)
            }
            if (expanded) {
                ComparisonView(SolutionComparison(
                    id = item.id, general = item.theory, quick = item.quick, condition = item.quickCondition, links = item.links,
                    generalTitle = "Landasan teori", quickTitle = "Strategi ringkas", scope = "materi",
                    comparisonDepth = item.comparisonDepth, conditionSpeech = item.conditionSpeech,
                ), audio)
            }
        }
    }
}
