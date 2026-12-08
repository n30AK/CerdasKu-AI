package id.cerdasku.ui

import id.cerdasku.data.SessionProgress

import android.content.Context
import android.net.Uri
import androidx.activity.compose.BackHandler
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
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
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
    val track: String?,
    val subject: String,
    val topic: String,
    val prompt: String,
    val options: List<String>,
    val answer: String,
    val general: List<String>,
    val quick: List<String>,
    val quickCondition: String,
    val conditionSpeech: String?,
    val answerSpeech: String?,
    val links: List<ComparisonLink>,
    val comparisonDepth: String,
    val source: CatalogSource,
)

private data class CatalogMaterial(
    val id: String,
    val collection: String,
    val grade: String?,
    val track: String?,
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
    val lesson: CatalogLesson,
    val practiceIds: List<String>,
    val references: List<String>,
)

private data class LessonSection(val title: String, val paragraphs: List<String>)
private data class CatalogLesson(
    val goals: List<String>, val sections: List<LessonSection>,
    val examplePrompt: String, val exampleExplanation: String, val pitfalls: List<String>,
)
private data class CatalogReference(val id: String, val title: String, val url: String, val note: String)
private data class CurriculumArea(val subject: String, val topics: List<String>)
private data class CatalogCurriculum(
    val id: String, val collection: String, val title: String, val description: String,
    val references: List<String>, val areas: List<CurriculumArea>,
)
private data class ExamCatalog(
    val questions: List<CatalogQuestion>, val materials: List<CatalogMaterial>,
    val references: List<CatalogReference>, val curricula: List<CatalogCurriculum>,
)
private fun CatalogQuestion.linkTarget() = LearningLinkTarget(id, collection, subject, grade, track)
private fun CatalogMaterial.linkTarget() = LearningLinkTarget(id, collection, subject, grade, track)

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
            track = row.optionalText("track"), subject = row.getString("subject"), topic = row.getString("topic"),
            prompt = row.getString("prompt"), options = row.getJSONArray("options").stringList(),
            answer = row.getString("answer"), general = row.getJSONArray("general").stringList(),
            quick = row.getJSONArray("quick").stringList(), quickCondition = row.getString("quickCondition"), conditionSpeech = row.optionalText("conditionSpeech"),
            answerSpeech = row.optionalText("answerSpeech"),
            links = row.comparisonLinks(), comparisonDepth = row.optionalText("comparisonDepth") ?: "summary", source = row.catalogSource(),
        )
    }
    val materialRows = root.getJSONArray("materials")
    val materials = (0 until materialRows.length()).map { index ->
        val row = materialRows.getJSONObject(index)
        val lesson = row.getJSONObject("lesson")
        val sections = lesson.getJSONArray("sections")
        val example = lesson.getJSONObject("example")
        CatalogMaterial(
            id = row.getString("id"), collection = row.getString("collection"), grade = row.optionalText("grade"), track = row.optionalText("track"),
            subject = row.getString("subject"), title = row.getString("title"),
            summary = row.getString("summary"), theory = row.getJSONArray("theory").stringList(),
            quick = row.getJSONArray("quick").stringList(), quickCondition = row.getString("quickCondition"), conditionSpeech = row.optionalText("conditionSpeech"),
            links = row.comparisonLinks(), comparisonDepth = row.optionalText("comparisonDepth") ?: "summary", source = row.catalogSource(),
            lesson = CatalogLesson(
                goals = lesson.getJSONArray("goals").stringList(),
                sections = (0 until sections.length()).map { i -> sections.getJSONObject(i).let { LessonSection(it.getString("title"), it.getJSONArray("paragraphs").stringList()) } },
                examplePrompt = example.getString("prompt"), exampleExplanation = example.getString("explanation"),
                pitfalls = lesson.getJSONArray("pitfalls").stringList(),
            ),
            practiceIds = row.getJSONArray("practiceIds").stringList(), references = row.getJSONArray("references").stringList(),
        )
    }
    val referenceRows = root.getJSONArray("references")
    val references = (0 until referenceRows.length()).map { i -> referenceRows.getJSONObject(i).let {
        CatalogReference(it.getString("id"), it.getString("title"), it.getString("url"), it.getString("note"))
    } }
    val curriculumRows = root.getJSONArray("curricula")
    val curricula = (0 until curriculumRows.length()).map { i ->
        val row = curriculumRows.getJSONObject(i)
        val areas = row.getJSONArray("areas")
        CatalogCurriculum(row.getString("id"), row.getString("collection"), row.getString("title"), row.getString("description"),
            row.getJSONArray("references").stringList(), (0 until areas.length()).map { j -> areas.getJSONObject(j).let {
                CurriculumArea(it.getString("subject"), it.getJSONArray("topics").stringList())
            } })
    }
    return ExamCatalog(questions, materials, references, curricula)
}

@Composable
fun ExamCatalogScreen(
    collection: String,
    audio: HumanAudioController,
    onContext: (QuestionTrick) -> Unit,
    onClearContext: () -> Unit,
    onTrick: (QuestionTrick) -> Unit,
    onTutor: (QuestionTrick) -> Unit,
    onAttempt: (String, Boolean) -> Unit,
    progress: SessionProgress,
    requestedMaterialId: String? = null,
    onRequestedMaterialConsumed: () -> Unit = {},
    onFeaturedPractice: (() -> Unit)? = null,
) {
    val context = LocalContext.current
    val catalog = remember(context) { runCatching { loadExamCatalog(context) }.getOrNull() }
    var subject by rememberSaveable(collection) { mutableStateOf("Semua") }
    var grade by rememberSaveable(collection) { mutableStateOf("Semua kelas") }
    var year by rememberSaveable(collection) { mutableStateOf("Semua tahun") }
    var query by rememberSaveable(collection) { mutableStateOf("") }
    var status by rememberSaveable(collection) { mutableStateOf("Semua soal") }
    var track by rememberSaveable(collection) { mutableStateOf("Semua jalur") }
    var activeMaterialId by rememberSaveable(collection) { mutableStateOf<String?>(null) }
    val listState = rememberLazyListState()
    val scope = rememberCoroutineScope()
    val osn = collection == "osn"
    val school = collection == "sma"
    val ptn = collection == "ptn"
    val reading = collection == "literacy"

    if (catalog == null) {
        Text("Katalog belum tersedia. Pastikan aset exam-bank.json ikut dibangun.", color = CatalogMuted, modifier = Modifier.padding(20.dp))
        return
    }
    // A library selection may target a screen already held in the back stack.
    // Consume it exactly once, even when this catalogue retains earlier filters.
    LaunchedEffect(requestedMaterialId, collection) {
        if (requestedMaterialId != null) {
            if (catalog.materials.any { it.id == requestedMaterialId && it.collection == collection }) {
                activeMaterialId = requestedMaterialId
                subject = "Semua"; grade = "Semua kelas"; year = "Semua tahun"
                track = "Semua jalur"; status = "Semua soal"; query = ""
                listState.scrollToItem(0)
            }
            onRequestedMaterialConsumed()
        }
    }
    val activeMaterial = catalog.materials.find { it.id == activeMaterialId && it.collection == collection }
    fun closeLesson() {
        activeMaterialId = null
        onClearContext()
        scope.launch { listState.scrollToItem(0) }
    }
    BackHandler(enabled = activeMaterial != null) { closeLesson() }
    if (activeMaterial != null) {
        val ids = linkedPracticeIds(activeMaterial.linkTarget(), activeMaterial.practiceIds, catalog.questions.map { it.linkTarget() })
        val questionsById = catalog.questions.associateBy { it.id }
        val related = ids.mapNotNull { questionsById[it] }
        LazyColumn(
            state = listState, modifier = Modifier.fillMaxSize().padding(horizontal = 18.dp).testTag("lesson-list"),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item(key = "lesson-back") { TextButton(onClick = { closeLesson() }) { Text("← Kembali ke daftar materi & soal", color = CatalogPurple, fontWeight = FontWeight.Bold) } }
            item(key = "lesson-body") { CatalogLessonContent(activeMaterial) }
            item(key = "lesson-practice-title") {
                Column {
                    CatalogSectionTitle("02 · Latihan topik ini", "${related.size} soal")
                    Text("Coba dan periksa jawaban. Kunci tertutup sampai diperiksa, kecuali kamu memilih membukanya.", color = CatalogMuted, fontSize = 11.sp, lineHeight = 17.sp)
                }
            }
            if (related.isEmpty()) item(key = "lesson-empty") { CatalogEmpty("Belum ada soal terkait yang valid untuk materi ini.") }
            items(related, key = { "linked-${it.id}" }) { item ->
                CatalogQuestionCard(item, audio, onContext, onTrick, onTutor, onAttempt, progress.questions[item.id]?.attempts ?: 0)
            }
            item(key = "lesson-strategy") { CatalogLessonStrategy(activeMaterial, audio) }
            if (activeMaterial.references.isNotEmpty()) item(key = "lesson-references") {
                Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
                    Column(Modifier.fillMaxWidth().padding(16.dp)) {
                        Text("Rujukan untuk belajar lebih lanjut", color = CatalogInk, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        Text("Rujukan menjelaskan cakupan atau konsep. Sumber dan status setiap soal tercantum pada kartunya.", color = CatalogMuted, fontSize = 11.sp, lineHeight = 17.sp)
                        CatalogReferences(activeMaterial.references, catalog.references)
                    }
                }
            }
            item(key = "lesson-disclaimer") { CatalogEmpty("Periksa sumber dan status tinjauan setiap kartu. Cakupan latihan baru sebagian dan bukan simulasi ujian resmi.") }
        }
        return
    }

    val allQuestions = catalog.questions.filter { it.collection == collection }
    val allMaterials = catalog.materials.filter { it.collection == collection }
    val questionTargets = remember(catalog, collection) { allQuestions.map { it.linkTarget() } }
    val subjects = (allQuestions.filter { (!ptn || catalogTrackMatches(track, it.track)) && (!school || grade == "Semua kelas" || it.grade == grade) }.map { it.subject } +
        allMaterials.filter { (!ptn || catalogTrackMatches(track, it.track)) && (!school || grade == "Semua kelas" || it.grade == grade) }.map { it.subject }).distinct().sorted()
    val years = allQuestions.mapNotNull { it.source.year }.distinct().sortedDescending().map { it.toString() }
    val search = query.trim()
    val filteredQuestions = allQuestions.filter { item ->
        (!ptn || catalogTrackMatches(track, item.track)) &&
            (subject == "Semua" || item.subject == subject) &&
            (!school || grade == "Semua kelas" || item.grade == grade) &&
            (year == "Semua tahun" || (year == "Contoh" && item.source.year == null) || item.source.year?.toString() == year) &&
            (status == "Semua soal" || (status == "Belum dicoba" && (progress.questions[item.id]?.attempts ?: 0) == 0) ||
                (status == "Sudah dicoba" && (progress.questions[item.id]?.attempts ?: 0) > 0)) &&
            (search.isEmpty() || listOf(item.subject, item.topic, item.prompt, item.source.exam.orEmpty(), item.source.year?.toString().orEmpty())
                .any { it.contains(search, ignoreCase = true) })
    }
    val filteredMaterials = allMaterials.filter { item ->
        (!ptn || catalogTrackMatches(track, item.track)) &&
            (subject == "Semua" || item.subject == subject) &&
            (!school || grade == "Semua kelas" || item.grade == grade) &&
            (search.isEmpty() || (listOf(item.subject, item.title, item.summary, item.grade.orEmpty()) + item.lesson.goals +
                item.lesson.sections.flatMap { listOf(it.title) + it.paragraphs }).any { it.contains(search, ignoreCase = true) })
    }
    val curricula = catalog.curricula.filter { it.collection == collection }
    // Header, optional feature, notice, curriculum cards, search and filters precede the material heading.
    val materialHeadingIndex = 2 + curricula.size + 2 + if (reading && onFeaturedPractice != null) 1 else 0
    val questionHeadingIndex = materialHeadingIndex + 1 + maxOf(1, filteredMaterials.size)
    val hasLicensed = allQuestions.any { it.source.kind == "licensed" }

    LazyColumn(
        state = listState, modifier = Modifier.fillMaxSize().padding(horizontal = 18.dp).testTag("catalog-list"),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item(key = "catalog-header") {
            Column {
                Spacer(Modifier.height(6.dp))
                Text(if (reading) "BACA SINGKAT · PAHAM LEBIH DALAM" else if (school) "BELAJAR BERDASARKAN KELAS" else if (osn) "OLIMPIADE SAINS NASIONAL" else "PERSIAPAN SELEKSI MASUK PTN", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 10.sp)
                Text(if (reading) "Ruang literasi" else if (school) "Materi & latihan kelas X, XI & XII" else if (osn) "Materi & soal OSN" else "Persiapan PTN: SNBT & mapel", color = CatalogInk, fontWeight = FontWeight.ExtraBold, fontSize = 22.sp)
                Text(if (reading) "${catalog.materials.count { it.collection == "literacy" }} bacaan contoh · cari topik, baca konsep, lalu coba latihan." else "Pelajari konsep, coba soal terkait, lalu buka pembahasan dan strategi.", color = CatalogMuted, fontSize = 12.sp)
                if (reading) TextButton(onClick = { scope.launch { listState.animateScrollToItem(materialHeadingIndex) } }) {
                    Text("Jelajahi bacaan ↓", color = CatalogPurple, fontWeight = FontWeight.Bold)
                }
            }
        }
        if (reading && onFeaturedPractice != null) item(key = "literacy-featured") {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFFFFAE8)), shape = RoundedCornerShape(20.dp)) {
                Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("CONTOH PEMBUKA", color = Color(0xFF846A28), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    Text("Jangan mudah percaya judul: membaca informasi secara kritis", color = CatalogInk, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    Text("Bedakan klaim, bukti, dan opini. Periksa sumber, data, dan penjelasan alternatif sebelum menyimpulkan.", color = CatalogMuted, fontSize = 12.sp, lineHeight = 19.sp)
                    TextButton(onClick = onFeaturedPractice) { Text("Uji pemahaman", color = CatalogPurple, fontWeight = FontWeight.Bold) }
                }
            }
        }
        item(key = "catalog-notice") {
            val notice = if (reading) {
                "Bacaan dan latihan adalah contoh orisinal draf, belum ditinjau guru. Rujukan adalah bacaan lanjutan, bukan bukti verifikasi. Materi Studio pilot hanya tersedia pada web yang terhubung."
            } else if (school) {
                "Materi dan soal ini contoh orisinal draf, belum ditinjau guru. Cakupan baru sebagian; penempatan kelas dapat berbeda menurut sekolah."
            } else if (ptn) {
                "Subtes SNBT merujuk kerangka 2026. UMPTN historis (1989–2001) berbeda dari SNBT. Latihan mapel umum bukan subtes SNBT 2026. Contoh orisinal bukan soal resmi; periksa sumber dan status tinjauan tiap kartu."
            } else if (hasLicensed) {
                "Setiap soal berlabel sumber dan tahun; contoh orisinal dibedakan dari arsip berizin."
            } else {
                "Peta OSN SMA memakai acuan 2026. Materi dan soal contoh orisinal draf, bukan soal OSN asli; cakupan dan format latihan belum lengkap serta perlu ditinjau guru."
            }
            Text(notice, color = CatalogInk, fontSize = 11.sp, lineHeight = 17.sp,
                modifier = Modifier.fillMaxWidth().background(Color(0xFFFFFAE8), RoundedCornerShape(16.dp)).padding(14.dp))
        }
        items(curricula, key = { "curriculum-${it.id}" }) { item -> CatalogCurriculumCard(item, catalog.references) }
        item(key = "catalog-search") {
            OutlinedTextField(
                value = query, onValueChange = { query = it.take(120); onClearContext() },
                modifier = Modifier.fillMaxWidth().testTag("catalog-search"), singleLine = true,
                label = { Text("Cari materi, topik, atau soal") },
            )
        }
        item(key = "catalog-filters") {
            Column {
                if (ptn) {
                    Text("Jalur PTN", color = CatalogMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    CatalogFilterRow(listOf("Semua jalur", "Subtes SNBT 2026", "Latihan mapel umum"), track) { track = it; subject = "Semua"; onClearContext() }
                }
                if (school) {
                    Text("Kelas", color = CatalogMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    CatalogFilterRow(listOf("Semua kelas", "X", "XI", "XII"), grade) { grade = it; subject = "Semua"; onClearContext() }
                }
                Text(if (reading) "Kategori bacaan" else if (ptn) "Subtes / mata pelajaran" else "Mata pelajaran", color = CatalogMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                CatalogFilterRow(listOf("Semua") + subjects, subject) { subject = it; onClearContext() }
                if (!school && !reading) {
                    Text("Tahun soal", color = CatalogMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    CatalogFilterRow(listOf("Semua tahun", "Contoh") + years, year) { year = it; onClearContext() }
                }
                Text("Status latihan", color = CatalogMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                CatalogFilterRow(listOf("Semua soal", "Belum dicoba", "Sudah dicoba"), status) { status = it; onClearContext() }
                Text(if (reading) "Filter status hanya untuk soal; bacaan mengikuti kategori dan pencarian." else if (school) "Filter status hanya untuk soal; materi mengikuti kelas, mapel dan pencarian." else if (ptn) "Filter tahun dan status hanya untuk soal; materi mengikuti jalur, mapel dan pencarian." else "Filter tahun dan status hanya untuk soal; materi mengikuti mapel dan pencarian.", color = CatalogMuted, fontSize = 10.sp, lineHeight = 15.sp)
                TextButton(onClick = { subject = "Semua"; grade = "Semua kelas"; year = "Semua tahun"; track = "Semua jalur"; status = "Semua soal"; query = ""; onClearContext() }) {
                    Text("Atur ulang filter", color = CatalogPurple, fontSize = 11.sp)
                }
                TextButton(onClick = { scope.launch { listState.animateScrollToItem(questionHeadingIndex) } }) {
                    Text("Langsung ke soal ↓", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                }
            }
        }
        item(key = "material-title") { CatalogSectionTitle(if (reading) "Jelajahi bacaan" else "Materi belajar", if (reading) "${filteredMaterials.size} bacaan" else "${filteredMaterials.size} materi") }
        if (filteredMaterials.isEmpty()) item(key = "material-empty") { CatalogEmpty("Belum ada materi untuk filter ini; soal yang cocok tetap tersedia di bawah.") }
        items(filteredMaterials, key = { "material-${it.id}" }) { item ->
            val linkedCount = linkedPracticeIds(item.linkTarget(), item.practiceIds, questionTargets).size
            CatalogMaterialCard(item, linkedCount) { activeMaterialId = item.id; onClearContext(); scope.launch { listState.scrollToItem(0) } }
        }
        item(key = "question-title") { CatalogSectionTitle(if (osn) "Soal latihan OSN" else "Kumpulan soal", "${filteredQuestions.size} soal · ${filteredQuestions.count { (progress.questions[it.id]?.attempts ?: 0) > 0 }} dicoba") }
        if (filteredQuestions.isEmpty()) item(key = "question-empty") { CatalogEmpty("Belum ada soal untuk filter tersebut. Coba pilihan lain atau tambahkan arsip berizin.") }
        items(filteredQuestions, key = { "question-${it.id}" }) { item -> CatalogQuestionCard(item, audio, onContext, onTrick, onTutor, onAttempt, progress.questions[item.id]?.attempts ?: 0) }
        item(key = "catalog-footer") { Text("Percobaan masuk progres contoh. Progres tamu bersifat sesi; progres akun dapat disinkronkan. Jadwal ulang dan grafik 7 hari ada di halaman Progres dengan tanggal perangkat ini. Contoh perlu review guru.", color = CatalogMuted, fontSize = 10.sp, modifier = Modifier.padding(vertical = 12.dp)) }
    }
}

/** Searchable strategies are anchored to real materials and their practice, not invented answers. */
@Composable
fun TrickLibraryScreen(onOpenLesson: (String, String) -> Unit, onPractice: () -> Unit) {
    val context = LocalContext.current
    val catalog = remember(context) { runCatching { loadExamCatalog(context) }.getOrNull() }
    var query by rememberSaveable { mutableStateOf("") }
    var collection by rememberSaveable { mutableStateOf("Semua jalur") }
    val routes = mapOf("Kelas" to "sma", "PTN / SNBT" to "ptn", "OSN" to "osn", "Baca" to "literacy")
    if (catalog == null) {
        Text("Pustaka trik belum tersedia. Pastikan aset katalog ikut dibangun.", color = CatalogMuted, modifier = Modifier.padding(20.dp))
        return
    }
    val search = query.trim()
    val items = catalog.materials.filter { item ->
        (collection == "Semua jalur" || routes[collection] == item.collection) &&
            (search.isEmpty() || (listOf(item.subject, item.title, item.summary, item.quickCondition) + item.quick)
                .any { it.contains(search, ignoreCase = true) })
    }
    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 18.dp).testTag("trick-list"), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item(key = "tricks-title") {
            Column(Modifier.padding(top = 8.dp)) {
                Text("PUSTAKA STRATEGI", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 10.sp)
                Text("Trik cepat terkait", color = CatalogInk, fontWeight = FontWeight.ExtraBold, fontSize = 23.sp)
                Text("Pilih strategi berdasarkan materi; periksa batas berlakunya. Buka materinya untuk latihan dan TTS jika tersedia.", color = CatalogMuted, fontSize = 12.sp, lineHeight = 18.sp)
                TextButton(onClick = onPractice) { Text("Pilih soal latihan", color = CatalogPurple) }
            }
        }
        item(key = "tricks-search") {
            OutlinedTextField(value = query, onValueChange = { query = it.take(120) }, singleLine = true,
                modifier = Modifier.fillMaxWidth().testTag("trick-search"), label = { Text("Cari konsep atau strategi") })
        }
        item(key = "tricks-filters") {
            Column {
                Text("Jalur", color = CatalogMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                CatalogFilterRow(listOf("Semua jalur") + routes.keys.toList(), collection) { collection = it }
                CatalogSectionTitle("Pustaka strategi & trik", "${items.size} strategi")
            }
        }
        if (items.isEmpty()) item(key = "tricks-empty") { CatalogEmpty("Tidak ada strategi yang cocok. Coba kata atau jalur lain.") }
        items(items, key = { "trick-${it.id}" }) { item ->
            val label = routes.entries.firstOrNull { it.value == item.collection }?.key ?: item.collection
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    Text("$label · ${item.subject}", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                    Text(item.title, color = CatalogInk, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Text(item.quick.joinToString(" "), color = CatalogInk, fontSize = 12.sp, lineHeight = 19.sp)
                    Text("Batas: ${item.quickCondition}", color = Color(0xFF80651B), fontSize = 11.sp, lineHeight = 17.sp)
                    Text(if (item.source.review == "verified") "Materi ditinjau" else "Contoh draf · belum ditinjau guru", color = CatalogMuted, fontSize = 10.sp)
                    TextButton(onClick = { onOpenLesson(item.collection, item.id) }, modifier = Modifier.testTag("trick-${item.id}")) {
                        Text("Buka materi & latihan →", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
            }
        }
        item(key = "tricks-footer") { CatalogEmpty("Strategi perlu disesuaikan dengan soal; contoh orisinal ini bukan soal resmi.") }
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
        Text(title, color = CatalogInk, fontSize = 16.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
        Text(count, color = CatalogMuted, fontSize = 11.sp)
    }
}

@Composable
private fun CatalogEmpty(message: String) {
    Text(message, color = CatalogMuted, fontSize = 12.sp, modifier = Modifier.padding(vertical = 8.dp))
}

private fun sourceLabel(source: CatalogSource, material: Boolean = false): String {
    val review = if (source.review == "verified") "Ditinjau ${source.reviewer.orEmpty()} · ${source.reviewedAt.orEmpty()}" else "Draf · belum ditinjau guru"
    return if (source.kind == "original") "${if (material) "Materi orisinal · bukan naskah resmi" else "Contoh orisinal · bukan soal resmi"} · $review"
    else "${source.exam.orEmpty()} ${source.year ?: ""} · ${source.name} · ${source.license.orEmpty()} · $review"
}

@Composable
private fun CatalogSourceInfo(source: CatalogSource, material: Boolean = false) {
    val uriHandler = LocalUriHandler.current
    Text(sourceLabel(source, material), color = CatalogMuted, fontSize = 10.sp, lineHeight = 15.sp)
    val url = source.url
    if (source.kind == "licensed" && url != null && Uri.parse(url).scheme == "https") {
        TextButton(onClick = { runCatching { uriHandler.openUri(url) } }) { Text("Lihat sumber", color = CatalogPurple, fontSize = 11.sp) }
    }
}

/**
 * Look up one offline catalogue question by ID, for "review this again" links.
 * Returns the question and its short topic label (e.g. "MATEMATIKA · Aljabar").
 */
fun findCatalogTrick(context: Context, id: String): Pair<QuestionTrick, String>? = runCatching {
    loadExamCatalog(context).questions.firstOrNull { it.id == id }?.let { it.asTrick() to "${it.subject} · ${it.topic}" }
}.getOrNull()

private fun CatalogQuestion.asTrick(): QuestionTrick = QuestionTrick(
    subject = subject, topic = topic, prompt = prompt, steps = quick, condition = quickCondition,
    origin = when (collection) { "sma" -> "Latihan"; "ptn" -> "UMPTN"; "literacy" -> "Baca"; else -> "OSN" },
    id = id, general = general, answerText = "$answer. ${options.getOrNull(answer.firstOrNull()?.minus('A') ?: -1).orEmpty()}",
    links = links, comparisonDepth = comparisonDepth, conditionSpeech = conditionSpeech, answerSpeech = answerSpeech,
)

@Composable
private fun CatalogQuestionCard(item: CatalogQuestion, audio: HumanAudioController, onContext: (QuestionTrick) -> Unit, onTrick: (QuestionTrick) -> Unit, onTutor: (QuestionTrick) -> Unit, onAttempt: (String, Boolean) -> Unit, attempts: Int) {
    var expanded by rememberSaveable(item.id) { mutableStateOf(false) }
    var selected by rememberSaveable(item.id) { mutableIntStateOf(-1) }
    var checked by rememberSaveable(item.id) { mutableStateOf(false) }
    val answerIndex = item.answer.firstOrNull()?.minus('A') ?: -1
    Card(modifier = Modifier.testTag("question-${item.id}"), colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.fillMaxWidth().padding(16.dp)) {
            Text("${item.subject}${item.grade?.let { " · Kelas $it" } ?: ""} · ${item.topic}", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 11.sp)
            if (item.collection == "ptn") Text(if (item.track == "snbt-2026") "Latihan subtes SNBT" else "Mapel umum · bukan subtes SNBT 2026", color = CatalogMuted, fontSize = 10.sp)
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
            TextButton(onClick = { onTutor(item.asTrick()) }) { Text("Tanya Nara tentang soal ini", color = CatalogPurple, fontSize = 11.sp) }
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
private fun CatalogMaterialCard(item: CatalogMaterial, linkedCount: Int, onOpen: () -> Unit) {
    val label = when (item.collection) { "osn" -> "OSN"; "ptn" -> if (item.track == "snbt-2026") "SNBT 2026" else "Mapel umum"; "literacy" -> "Bacaan"; else -> "Kelas ${item.grade}" }
    val review = if (item.source.review == "verified") "Ditinjau" else "Draf"
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.fillMaxWidth().padding(16.dp)) {
            Text("${item.subject} · $label", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 11.sp)
            Spacer(Modifier.height(8.dp))
            Text(item.title, color = CatalogInk, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            Text(item.summary, color = CatalogMuted, fontSize = 12.sp, lineHeight = 18.sp)
            Text("Materi belajar · $linkedCount soal terkait · $review", color = CatalogPurple, fontSize = 10.sp, modifier = Modifier.padding(top = 8.dp))
            TextButton(onClick = onOpen, modifier = Modifier.testTag("material-${item.id}")) { Text("Buka materi dan latihan →", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 12.sp) }
        }
    }
}

@Composable
private fun CatalogLessonContent(item: CatalogMaterial) {
    val label = when (item.collection) { "osn" -> "OSN SMA"; "ptn" -> if (item.track == "snbt-2026") "PERSIAPAN SNBT 2026" else "LATIHAN MAPEL UMUM"; "literacy" -> "RUANG BACA"; else -> "KELAS ${item.grade}" }
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.fillMaxWidth().padding(18.dp)) {
            Text("$label · ${item.subject}", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 10.sp)
            Text(item.title, color = CatalogInk, fontWeight = FontWeight.ExtraBold, fontSize = 21.sp, lineHeight = 27.sp)
            Text(item.summary, color = CatalogMuted, fontSize = 12.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 5.dp))
            CatalogSourceInfo(item.source, material = true)
            Text("01 · PAHAMI KONSEPNYA", color = Color(0xFF8A6B16), fontWeight = FontWeight.Bold, fontSize = 10.sp, modifier = Modifier.padding(top = 18.dp))
            Text("Setelah belajar, kamu bisa", color = CatalogInk, fontWeight = FontWeight.Bold, fontSize = 15.sp, modifier = Modifier.padding(top = 6.dp))
            item.lesson.goals.forEach { Text("• $it", color = CatalogInk, fontSize = 12.sp, lineHeight = 19.sp, modifier = Modifier.padding(top = 4.dp)) }
            item.lesson.sections.forEach { section ->
                Text(section.title, color = CatalogInk, fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.padding(top = 18.dp, bottom = 4.dp))
                section.paragraphs.forEach { Text(it, color = CatalogInk, fontSize = 12.sp, lineHeight = 19.sp, modifier = Modifier.padding(top = 6.dp)) }
            }
            Column(Modifier.fillMaxWidth().padding(top = 18.dp).background(Color(0xFFF5F2FB), RoundedCornerShape(14.dp)).padding(14.dp)) {
                Text("CONTOH DIBAHAS · berbeda dari latihan", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 10.sp)
                Text(item.lesson.examplePrompt, color = CatalogInk, fontWeight = FontWeight.Bold, fontSize = 12.sp, lineHeight = 19.sp, modifier = Modifier.padding(top = 6.dp))
                Text(item.lesson.exampleExplanation, color = CatalogInk, fontSize = 12.sp, lineHeight = 19.sp, modifier = Modifier.padding(top = 6.dp))
            }
            Column(Modifier.fillMaxWidth().padding(top = 14.dp).background(Color(0xFFFFFAE8), RoundedCornerShape(14.dp)).padding(14.dp)) {
                Text("Perhatikan", color = CatalogInk, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                item.lesson.pitfalls.forEach { Text("• $it", color = CatalogInk, fontSize = 12.sp, lineHeight = 19.sp, modifier = Modifier.padding(top = 5.dp)) }
            }
        }
    }
}

@Composable
private fun CatalogLessonStrategy(item: CatalogMaterial, audio: HumanAudioController) {
    var expanded by rememberSaveable(item.id) { mutableStateOf(false) }
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.fillMaxWidth().padding(12.dp)) {
            TextButton(onClick = { expanded = !expanded }) {
                Text(if (expanded) "Tutup strategi" else "03 · Buka strategi & asal caranya", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 12.sp)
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

@Composable
private fun CatalogCurriculumCard(curriculum: CatalogCurriculum, references: List<CatalogReference>) {
    var expanded by rememberSaveable(curriculum.id) { mutableStateOf(false) }
    Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.fillMaxWidth().padding(12.dp)) {
            TextButton(onClick = { expanded = !expanded }) {
                Text("${curriculum.title} · ${if (expanded) "Tutup" else "Lihat peta & sumber"}", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
            if (expanded) {
                Text(curriculum.description, color = CatalogMuted, fontSize = 11.sp, lineHeight = 17.sp, modifier = Modifier.padding(horizontal = 4.dp))
                curriculum.areas.forEach { area ->
                    Column(Modifier.fillMaxWidth().padding(top = 8.dp).background(Color(0xFFF8F7F2), RoundedCornerShape(12.dp)).padding(12.dp)) {
                        Text(area.subject, color = CatalogInk, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        Text(area.topics.joinToString(" · "), color = CatalogMuted, fontSize = 11.sp, lineHeight = 17.sp, modifier = Modifier.padding(top = 3.dp))
                    }
                }
                Text("Rujukan & arsip eksternal", color = CatalogInk, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 16.dp))
                CatalogReferences(curriculum.references, references)
                Text("Tautan eksternal memerlukan internet. Peta adalah ringkasan, bukan salinan soal resmi.", color = CatalogMuted, fontSize = 10.sp, lineHeight = 15.sp)
            }
        }
    }
}

@Composable
private fun CatalogReferences(ids: List<String>, references: List<CatalogReference>) {
    val uriHandler = LocalUriHandler.current
    ids.mapNotNull { id -> references.find { it.id == id } }.forEach { ref ->
        Column(Modifier.padding(top = 6.dp)) {
            val uri = Uri.parse(ref.url)
            if (uri.scheme == "https" && !uri.host.isNullOrBlank()) {
                TextButton(onClick = { runCatching { uriHandler.openUri(ref.url) } }) {
                    Text("${ref.title} ↗", color = CatalogPurple, fontWeight = FontWeight.Bold, fontSize = 11.sp, lineHeight = 16.sp)
                }
            } else Text(ref.title, color = CatalogInk, fontSize = 11.sp)
            Text(ref.note, color = CatalogMuted, fontSize = 10.sp, lineHeight = 15.sp, modifier = Modifier.padding(horizontal = 12.dp))
        }
    }
}
