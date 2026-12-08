package id.cerdasku

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.Image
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.cerdasku.data.DemoQuestion
import id.cerdasku.data.ReviewSchedule
import id.cerdasku.data.SessionProgress
import id.cerdasku.data.PracticeAccountViewModel
import id.cerdasku.data.sampleQuestions
import id.cerdasku.ui.AppNavigation
import id.cerdasku.ui.AppNavigationState
import id.cerdasku.ui.ComparisonView
import id.cerdasku.ui.ExamCatalogScreen
import id.cerdasku.ui.findCatalogTrick
import id.cerdasku.ui.TrickLibraryScreen
import id.cerdasku.ui.HumanAudioController
import id.cerdasku.ui.NaraMemoryStore
import id.cerdasku.ui.NaraScreen
import id.cerdasku.ui.QuestionTrick
import id.cerdasku.ui.PracticeAccountScreen
import id.cerdasku.ui.rememberHumanAudioController

private val Ink = Color(0xFF202637)
private val Muted = Color(0xFF69717E)
private val Purple = Color(0xFF514691)
private val Pale = Color(0xFFF7F6F1)
private val Mint = Color(0xFFE9F5EB)
private val Amber = Color(0xFFF7CA4D)
private val Navy = Color(0xFF172641)
private val SessionProgressSaver = listSaver<SessionProgress, String>(
    save = { it.saveRows() }, restore = { SessionProgress.restoreRows(it) },
)
private val NavigationStateSaver = listSaver<AppNavigationState, String>(
    save = { listOf(it.current) + it.history },
    restore = { rows -> if (rows.isEmpty()) AppNavigationState() else AppNavigationState(rows.first(), rows.drop(1)) },
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { CerdasKuApp() }
    }
}

@Composable
private fun CerdasKuApp() {
    var navigation by rememberSaveable(stateSaver = NavigationStateSaver) { mutableStateOf(AppNavigationState()) }
    val selectedTab = navigation.current
    val navigate: (String) -> Unit = { route -> navigation = navigation.open(route) }
    var showExploreMenu by rememberSaveable { mutableStateOf(false) }
    BackHandler(enabled = !showExploreMenu && navigation.history.isNotEmpty()) { navigation = navigation.back() }
    var guideVisible by rememberSaveable { mutableStateOf(true) }
    var guideRequested by remember { mutableStateOf(false) }
    var questionIndex by rememberSaveable { mutableIntStateOf(0) }
    var picked by rememberSaveable { mutableIntStateOf(-1) }
    var checked by rememberSaveable { mutableStateOf(false) }
    var guestSession by rememberSaveable(stateSaver = SessionProgressSaver) { mutableStateOf(SessionProgress()) }
    val accountModel: PracticeAccountViewModel = viewModel()
    val account = accountModel.state
    val session = if (account.signedIn) account.progress else guestSession
    val recordAttempt: (String, Boolean) -> Unit = { id, correct ->
        // Guest progress lives only in this session, but the local day is still
        // stored in memory so the 7-day chart and review dates are not invented.
        val today = java.time.LocalDate.now().toString()
        if (accountModel.state.signedIn) accountModel.record(id, correct) else guestSession = guestSession.record(id, correct, today)
    }
    // Never carry a guest's or another account's selected answers into a new identity.
    // A fresh tab holder also drops the previous identity's saved catalogue selections.
    var activeTrick by remember { mutableStateOf<QuestionTrick?>(null) }
    val progressScope = account.userId ?: "guest"
    var previousScope by rememberSaveable { mutableStateOf(progressScope) }
    val tabState = key(progressScope) { rememberSaveableStateHolder() }
    val audio = rememberHumanAudioController()
    val appContext = LocalContext.current.applicationContext
    val naraStore = remember(appContext) { NaraMemoryStore(appContext) }
    LaunchedEffect(progressScope) {
        if (previousScope != progressScope) {
            audio.stop()
            picked = -1; checked = false; activeTrick = null
            previousScope = progressScope
        }
    }
    LaunchedEffect(selectedTab) { audio.stop() }
    val question = sampleQuestions[questionIndex % sampleQuestions.size]
    var requestedLesson by remember { mutableStateOf<Pair<String, String>?>(null) }
    val openLibraryLesson: (String, String) -> Unit = { collection, id ->
        val route = when (collection) { "sma" -> "Latihan"; "ptn" -> "UMPTN"; "osn" -> "OSN"; "literacy" -> "Baca"; else -> null }
        if (route != null) {
            requestedLesson = collection to id
            activeTrick = null
            navigate(route)
        }
    }
    val selectCatalogQuestion: (QuestionTrick) -> Unit = { activeTrick = it }
    val clearCatalogQuestion: () -> Unit = { activeTrick = null }
    val openCatalogTrick: (QuestionTrick) -> Unit = { context ->
        activeTrick = context
        navigate("Trik")
    }
    val openCatalogTutor: (QuestionTrick) -> Unit = { context ->
        activeTrick = context
        navigate("Nara")
    }
    val openShortPractice: (Int) -> Unit = { index ->
        questionIndex = index
        picked = -1
        checked = false
        activeTrick = sampleQuestions[index].asTrick()
        navigate("Demo")
    }

    MaterialTheme(colorScheme = lightColorScheme(
        primary = Purple, onPrimary = Color.White, secondary = Ink,
        background = Pale, onBackground = Ink, surface = Color.White, onSurface = Ink,
    )) {
        Scaffold(
            containerColor = Pale,
            contentWindowInsets = WindowInsets.navigationBars,
            bottomBar = {
                NavigationBar(containerColor = Color.White) {
                    val navColors = NavigationBarItemDefaults.colors(
                        selectedIconColor = Ink, selectedTextColor = Ink,
                        indicatorColor = Color(0xFFFFEAA7),
                        unselectedIconColor = Muted, unselectedTextColor = Muted,
                    )
                    AppNavigation.primary.forEach { item ->
                        NavigationBarItem(
                            selected = AppNavigation.isPrimarySelected(selectedTab, item),
                            onClick = {
                                if (item.route != "Nara") activeTrick = null
                                navigate(item.route)
                            },
                            icon = { Text(item.icon, modifier = Modifier.clearAndSetSemantics { }, fontSize = 19.sp, fontWeight = FontWeight.Bold) },
                            label = { Text(item.label, fontSize = 11.sp, maxLines = 1) },
                            alwaysShowLabel = true,
                            colors = navColors,
                        )
                    }
                    NavigationBarItem(
                        selected = showExploreMenu || AppNavigation.isExploreSelected(selectedTab),
                        onClick = { showExploreMenu = true },
                        modifier = Modifier.testTag("explore-trigger").semantics { stateDescription = if (showExploreMenu) "Terbuka" else "Tertutup" },
                        icon = { Text("☰", modifier = Modifier.clearAndSetSemantics { }, fontSize = 19.sp, fontWeight = FontWeight.Bold) },
                        label = { Text("Lainnya", fontSize = 11.sp, maxLines = 1) },
                        alwaysShowLabel = true,
                        colors = navColors,
                    )
                }
            }
        ) { padding ->
            Column(Modifier.fillMaxSize().padding(padding).background(Pale)) {
                TopBar(xp = session.xp, onGuide = {
                    activeTrick = null
                    guideVisible = true
                    guideRequested = true
                    navigate("Beranda")
                }, onTutor = { navigate("Nara") })
                tabState.SaveableStateProvider(selectedTab) {
                    when (selectedTab) {
                        "Beranda" -> HomeScreen(
                            progress = session,
                            signedIn = account.signedIn,
                            guideVisible = guideVisible,
                            guideRequested = guideRequested,
                            onGuideShown = { guideRequested = false },
                            onDismissGuide = { guideVisible = false },
                            onOpenCatalog = { tab -> activeTrick = null; navigate(tab) },
                            onStart = openShortPractice,
                            onTrick = { navigate("Trik") },
                            onTutor = { activeTrick = null; navigate("Nara") },
                        )
                        "Latihan" -> ExamCatalogScreen(collection = "sma", audio = audio, onContext = selectCatalogQuestion, onClearContext = clearCatalogQuestion, onTrick = openCatalogTrick, onTutor = openCatalogTutor, onAttempt = recordAttempt, progress = session, requestedMaterialId = requestedLesson?.takeIf { it.first == "sma" }?.second, onRequestedMaterialConsumed = { requestedLesson = null })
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
                            onTrick = { activeTrick = question.asTrick(); navigate("Trik") },
                            audio = audio,
                        )
                        "UMPTN" -> ExamCatalogScreen(collection = "ptn", audio = audio, onContext = selectCatalogQuestion, onClearContext = clearCatalogQuestion, onTrick = openCatalogTrick, onTutor = openCatalogTutor, onAttempt = recordAttempt, progress = session, requestedMaterialId = requestedLesson?.takeIf { it.first == "ptn" }?.second, onRequestedMaterialConsumed = { requestedLesson = null })
                        "OSN" -> ExamCatalogScreen(collection = "osn", audio = audio, onContext = selectCatalogQuestion, onClearContext = clearCatalogQuestion, onTrick = openCatalogTrick, onTutor = openCatalogTutor, onAttempt = recordAttempt, progress = session, requestedMaterialId = requestedLesson?.takeIf { it.first == "osn" }?.second, onRequestedMaterialConsumed = { requestedLesson = null })
                        "Trik" -> TrickScreen(
                            context = activeTrick,
                            onBack = { navigate(activeTrick?.origin ?: "Latihan") },
                            onBrowse = { activeTrick = null },
                            onOpenLesson = openLibraryLesson,
                            audio = audio,
                        )
                        "Baca" -> ExamCatalogScreen(collection = "literacy", audio = audio, onContext = selectCatalogQuestion, onClearContext = clearCatalogQuestion, onTrick = openCatalogTrick, onTutor = openCatalogTutor, onAttempt = recordAttempt, progress = session, onFeaturedPractice = { openShortPractice(3) }, requestedMaterialId = requestedLesson?.takeIf { it.first == "literacy" }?.second, onRequestedMaterialConsumed = { requestedLesson = null })
                        "Nara" -> NaraScreen(
                            scope = progressScope, context = if (previousScope == progressScope) activeTrick else null,
                            progress = session, audio = audio, store = naraStore,
                            onPractice = { activeTrick = null; navigate("Latihan") },
                            onTrick = { navigate("Trik") }, onClearContext = { activeTrick = null },
                        )
                        "Akun" -> PracticeAccountScreen(
                            account = account, guest = guestSession,
                            onAuthenticate = accountModel::authenticate, onRecoverPassword = accountModel::recoverPassword,
                            onResendConfirmation = accountModel::resendConfirmation, onSync = accountModel::sync,
                            onImport = { accountModel.importGuest(guestSession) }, onSignOut = { clearLocal ->
                                val naraRemoved = if (clearLocal && account.userId != null) naraStore.forget(account.userId).durable else true
                                accountModel.signOut(clearLocal, naraRemoved)
                            },
                            onBack = { navigate("Progres") },
                        )
                        "Progres" -> ProgressScreen(
                            progress = session, signedIn = account.signedIn,
                            knownIds = accountModel.knownQuestionIds,
                            onStartReview = { id ->
                                // Reopen the short practice when it matches, otherwise
                                // open the same question from the offline catalogue.
                                val index = sampleQuestions.indexOfFirst { it.id == id }
                                if (index >= 0) {
                                    openShortPractice(index)
                                } else {
                                    val catalog = id.let { findCatalogTrick(appContext, it) }
                                    if (catalog != null) {
                                        activeTrick = catalog.first
                                        navigate("Latihan")
                                    }
                                }
                            },
                            onAccount = { navigate("Akun") },
                        )
                        else -> Text("Halaman tidak tersedia. Pilih menu untuk melanjutkan.", modifier = Modifier.padding(18.dp), color = Muted)
                    }
                }
            }
        }
        if (showExploreMenu) {
            ExploreMenuSheet(
                selectedTab = selectedTab,
                onDismiss = { showExploreMenu = false },
                onSelect = { route ->
                    showExploreMenu = false
                    if (route != "Trik") activeTrick = null
                    navigate(route)
                },
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ExploreMenuSheet(selectedTab: String, onDismiss: () -> Unit, onSelect: (String) -> Unit) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val uri = LocalUriHandler.current
    var studioLinkFailed by remember { mutableStateOf(false) }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState, containerColor = Color.White) {
        Column(
            Modifier.testTag("explore-list").fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 18.dp, vertical = 4.dp),
        ) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text("JELAJAHI CERDASKU", color = Color(0xFF846A28), fontWeight = FontWeight.ExtraBold,
                    fontSize = 12.sp, letterSpacing = 1.sp, modifier = Modifier.weight(1f))
                IconButton(onClick = onDismiss, modifier = Modifier.semantics { contentDescription = "Tutup menu Jelajahi CerdasKu" }) {
                    Text("×", color = Muted, fontSize = 25.sp)
                }
            }
            AppNavigation.explore.forEach { item ->
                val current = selectedTab == item.route
                Row(
                    modifier = Modifier.testTag("explore-${item.route}").fillMaxWidth().heightIn(min = 52.dp)
                        .clip(RoundedCornerShape(11.dp))
                        .background(if (current) Color(0xFFFFF4D0) else Color.Transparent)
                        .clickable(role = Role.Button) { onSelect(item.route) }
                        .semantics { selected = current }
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(item.icon, modifier = Modifier.clearAndSetSemantics { }, color = Purple,
                        fontSize = 20.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.width(14.dp))
                    Text(item.label, modifier = Modifier.weight(1f), color = Ink,
                        fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    if (current) Text("✓", modifier = Modifier.clearAndSetSemantics { }, color = Purple, fontWeight = FontWeight.Bold)
                }
            }
            TextButton(modifier = Modifier.testTag("explore-studio").fillMaxWidth(), onClick = {
                studioLinkFailed = runCatching {
                    uri.openUri("https://n30ak.github.io/CerdasKu-AI/cerdasku-ai-mvp/cerdasku-ai/admin-dashboard/")
                }.isFailure
            }) { Text("Studio admin · simulasi ↗", color = Purple, fontSize = 14.sp) }
            Text("Dibuka di browser; perubahan hanya contoh di browser itu, bukan data siswa.", color = Muted, fontSize = 11.sp, lineHeight = 16.sp, modifier = Modifier.padding(horizontal = 14.dp))
            if (studioLinkFailed) Text("Browser tidak tersedia. Buka Studio dari situs CerdasKu.", color = Color(0xFF9B4525), fontSize = 11.sp, modifier = Modifier.padding(horizontal = 14.dp))
            Spacer(Modifier.height(12.dp))
        }
    }
}

@Composable
private fun TopBar(xp: Int, onGuide: () -> Unit, onTutor: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().background(Amber).statusBarsPadding().padding(horizontal = 18.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
            Image(
                painterResource(R.drawable.cerdasku_logo),
                contentDescription = null, // The adjacent application name already identifies the brand.
                contentScale = ContentScale.Crop,
                modifier = Modifier.size(38.dp).clip(RoundedCornerShape(12.dp)),
            )
            Spacer(Modifier.width(9.dp))
            Column {
                Text("CerdasKu AI", color = Ink, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("RUANG UNTUK BERTUMBUH", color = Color(0xFF5C512D), fontSize = 8.sp, letterSpacing = .8.sp, maxLines = 1)
            }
        }
        IconButton(onClick = onTutor, modifier = Modifier.semantics { contentDescription = "Buka tutor Nara" }) {
            Image(painterResource(R.drawable.nara_tutor), contentDescription = null, contentScale = ContentScale.Crop,
                modifier = Modifier.size(33.dp).clip(RoundedCornerShape(11.dp)))
        }
        IconButton(onClick = onGuide, modifier = Modifier.semantics { contentDescription = "Buka panduan CerdasKu" }) {
            Text("?", color = Ink, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
        }
        Surface(color = Ink, shape = RoundedCornerShape(11.dp)) {
            Text("✦ $xp XP", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 11.sp, maxLines = 1, modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp))
        }
    }
}

@Composable
private fun HomeScreen(
    progress: SessionProgress,
    signedIn: Boolean,
    guideVisible: Boolean,
    guideRequested: Boolean,
    onGuideShown: () -> Unit,
    onDismissGuide: () -> Unit,
    onOpenCatalog: (String) -> Unit,
    onStart: (Int) -> Unit,
    onTrick: () -> Unit,
    onTutor: () -> Unit,
) {
    val listState = rememberLazyListState()
    LaunchedEffect(guideRequested, guideVisible) {
        if (guideRequested && guideVisible) {
            listState.scrollToItem(3) // Heading, mission, and session summary precede the guide.
            onGuideShown()
        }
    }
    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize().padding(horizontal = 18.dp),
        verticalArrangement = Arrangement.spacedBy(15.dp),
    ) {
        item {
            Column(Modifier.padding(top = 8.dp)) {
                Text("RUANG BELAJAR CERDASKU", color = Color(0xFF846A28), fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.1.sp)
                Text("Halo, siap belajar hari ini?", color = Ink, fontSize = 24.sp, lineHeight = 29.sp, fontWeight = FontWeight.ExtraBold)
                Text("Selangkah demi selangkah, temukan cara belajarmu.", color = Muted, fontSize = 12.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 5.dp))
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Navy), shape = RoundedCornerShape(22.dp)) {
                Column(Modifier.fillMaxWidth().padding(20.dp)) {
                    Surface(color = Color.White.copy(alpha = .12f), shape = RoundedCornerShape(20.dp)) {
                        Text("✦  MISI BELAJAR", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.sp, modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp))
                    }
                    Spacer(Modifier.height(13.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1.2f)) {
                            Text("Mulai dari satu soal, tumbuh lebih jauh.", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, lineHeight = 27.sp)
                            Spacer(Modifier.height(7.dp))
                            Text("Latihan dan pahami asal triknya, selangkah demi selangkah.", color = Color(0xFFDDE2EB), fontSize = 12.sp, lineHeight = 18.sp)
                        }
                        Spacer(Modifier.width(8.dp))
                        Image(
                            painter = painterResource(id = R.drawable.jelajah_belajar), contentDescription = null,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.weight(.8f).height(140.dp).clip(RoundedCornerShape(14.dp)),
                        )
                    }
                    Spacer(Modifier.height(15.dp))
                    Button(onClick = { onStart(0) }, colors = ButtonDefaults.buttonColors(containerColor = Amber, contentColor = Ink), shape = RoundedCornerShape(11.dp)) {
                        Text("Mulai latihan  →", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                StatCard("${progress.xp}", "XP contoh", "✦", Modifier.weight(1f))
                StatCard(progress.accuracy()?.let { "$it%" } ?: "—", "Akurasi", "◎", Modifier.weight(1f))
                StatCard("${progress.attempts}", "Jawaban", "✓", Modifier.weight(1f))
            }
        }
        if (guideVisible) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFFFFAE8)), shape = RoundedCornerShape(18.dp)) {
                    Column(Modifier.fillMaxWidth().padding(17.dp)) {
                        Row(verticalAlignment = Alignment.Top) {
                            Column(Modifier.weight(1f)) {
                                Text("MULAI DI SINI", color = Color(0xFF846A28), fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.sp)
                                Text("Tiga langkah kecil untuk mulai", color = Ink, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                                Text("Tidak perlu akun untuk mencoba demo lokal.", color = Muted, fontSize = 11.sp)
                            }
                            TextButton(onClick = onDismissGuide) { Text("Tutup", color = Purple, fontSize = 11.sp) }
                        }
                        Spacer(Modifier.height(12.dp))
                        GuideStep("01", "Pilih jalur", "Jelajahi kelas, PTN/SNBT, atau OSN.")
                        GuideStep("02", "Coba soal", "Jawab dulu, lalu periksa hasilnya.")
                        GuideStep("03", "Pahami & ulangi", "Bandingkan dua cara dan dengarkan penjelasannya.")
                        TextButton(onClick = { onOpenCatalog("Latihan") }) { Text("Pilih jalur belajar →", color = Purple, fontWeight = FontWeight.Bold) }
                    }
                }
            }
        }
        item {
            Column {
                Text("PILIH LANGKAHMU", color = Color(0xFF846A28), fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.sp)
                Text("Jelajahi jalur belajar", color = Ink, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PathCard("▤", "Kelas X–XII", Color(0xFFFAE9B4), Modifier.weight(1f)) { onOpenCatalog("Latihan") }
                PathCard("◇", "PTN / SNBT", Color(0xFFEAE6F8), Modifier.weight(1f)) { onOpenCatalog("UMPTN") }
                PathCard("✦", "OSN", Color(0xFFDCEFE5), Modifier.weight(1f)) { onOpenCatalog("OSN") }
            }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("LATIHAN SINGKAT", color = Color(0xFF846A28), fontWeight = FontWeight.Bold, fontSize = 10.sp, letterSpacing = 1.sp)
                    Text("Lanjutkan belajar", color = Ink, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                    Text("Akurasi untuk soal contoh yang tercatat.", color = Muted, fontSize = 11.sp)
                }
                TextButton(onClick = { onOpenCatalog("Latihan") }) { Text("Semua →", color = Purple, fontSize = 12.sp) }
            }
        }
        item { SubjectCard("x²", "Matematika", "Aljabar & persamaan", progress.accuracy("math-quadratic"), Color(0xFFE5DEFA)) { onStart(0) } }
        item { SubjectCard("↗", "Fisika", "Gerak dan gaya", progress.accuracy("physics-fall"), Color(0xFFD6EEF1)) { onStart(1) } }
        item { SubjectCard("✿", "Biologi", "Genetika", progress.accuracy("biology-genetics"), Color(0xFFE3EFCF)) { onStart(2) } }
        item { SubjectCard("“”", "Literasi", "Membaca kritis", progress.accuracy("literacy-evidence"), Color(0xFFF8DED0)) { onStart(3) } }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFF0ECF8)), shape = RoundedCornerShape(18.dp), modifier = Modifier.clickable { onTutor() }) {
                Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Image(painterResource(R.drawable.nara_tutor), contentDescription = null, contentScale = ContentScale.Crop,
                        modifier = Modifier.size(58.dp).clip(RoundedCornerShape(14.dp)))
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Belajar bareng Nara", color = Ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text("Teman belajar dengan suara dan memori lokal.", color = Muted, fontSize = 11.sp)
                    }
                    Text("→", color = Purple, fontSize = 20.sp)
                }
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Mint), shape = RoundedCornerShape(18.dp), modifier = Modifier.clickable { onTrick() }) {
                Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("✦", color = Purple, fontSize = 25.sp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Trik untuk soal aktif", color = Ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text("Pahami cara cepat dan batas berlakunya.", color = Muted, fontSize = 11.sp)
                    }
                    Text("→", color = Purple, fontSize = 20.sp)
                }
            }
        }
        item { Text(if (signedIn) "Progres contoh akun dapat disinkronkan; bukan nilai resmi." else "Progres tamu hanya untuk sesi ini. Akun bersifat opsional.", color = Muted, fontSize = 10.sp, modifier = Modifier.padding(bottom = 8.dp)) }
    }
}

@Composable
private fun GuideStep(number: String, title: String, detail: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
        Text(number, color = Color(0xFF9A751C), fontWeight = FontWeight.Bold, fontSize = 11.sp)
        Spacer(Modifier.width(10.dp))
        Column {
            Text(title, color = Ink, fontWeight = FontWeight.Bold, fontSize = 12.sp)
            Text(detail, color = Muted, fontSize = 11.sp, lineHeight = 16.sp)
        }
    }
}

@Composable
private fun PathCard(symbol: String, title: String, tint: Color, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Card(modifier.clickable { onClick() }, colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(15.dp)) {
        Column(Modifier.fillMaxWidth().padding(12.dp)) {
            Box(Modifier.size(34.dp).background(tint, RoundedCornerShape(10.dp)), contentAlignment = Alignment.Center) {
                Text(symbol, color = Ink, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(8.dp))
            Text(title, color = Ink, fontSize = 11.sp, fontWeight = FontWeight.Bold, lineHeight = 15.sp)
            Text("Contoh soal", color = Muted, fontSize = 9.sp, lineHeight = 13.sp)
        }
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
            Box(Modifier.size(width = 62.dp, height = 74.dp).background(tint, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) { Text(icon, color = Purple, fontSize = 25.sp, fontWeight = FontWeight.ExtraBold) }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(title, color = Ink, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                Text(subtitle, color = Muted, fontSize = 11.sp)
                Text("Akurasi soal contoh", color = Muted, fontSize = 9.sp)
                Spacer(Modifier.height(7.dp))
                LinearProgressIndicator(progress = { (accuracy ?: 0) / 100f }, modifier = Modifier.fillMaxWidth().height(5.dp), color = Color(0xFFE6B631), trackColor = Pale)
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
private fun TrickScreen(context: QuestionTrick?, onBack: () -> Unit, onBrowse: () -> Unit, onOpenLesson: (String, String) -> Unit, audio: HumanAudioController) {
    if (context == null) {
        TrickLibraryScreen(onOpenLesson = onOpenLesson, onPractice = onBack)
        return
    }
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
                    Text("${context.subject} · ${context.topic}", color = Purple, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(9.dp))
                    Text(context.prompt, color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp, lineHeight = 21.sp)
                    TextButton(onClick = onBack) { Text("Kembali ke soal", color = Purple) }
                    TextButton(onClick = onBrowse) { Text("Jelajahi semua trik", color = Purple) }
                    ComparisonView(context.asComparison(), audio)
                }
            }
        }
        item { Spacer(Modifier.height(8.dp)) }
    }
}

@Composable
private fun ProgressScreen(
    progress: SessionProgress,
    signedIn: Boolean,
    knownIds: Set<String>,
    onStartReview: (String) -> Unit,
    onAccount: () -> Unit,
) {
    val today = java.time.LocalDate.now()
    val context = LocalContext.current.applicationContext
    val activity = ReviewSchedule.activity(progress.activity, today)
    val streak = ReviewSchedule.streak(progress.activity, today)
    val queue = ReviewSchedule.dueItems(progress.questions.mapNotNull { (id, counts) -> counts.nextReview?.let { id to it } }.toMap(), knownIds, today, limit = 3)
    // Topic labels come from the bundled catalogue; unknown IDs stay visible.
    val labels = remember(queue) {
        queue.associate { entry ->
            entry.id to (runCatching { findCatalogTrick(context, entry.id)?.second }.getOrNull()
                ?: sampleQuestions.firstOrNull { it.id == entry.id }?.topic
                ?: entry.id)
        }
    }
    val knownAnswers = progress.questions.keys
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
                    Text(if (signedIn) "Hasil latihan akun" else "Hasil sesi tamu", color = Ink, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    Spacer(Modifier.height(10.dp))
                    Text("${progress.correct} benar dari ${progress.attempts} jawaban", color = Ink, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text("Termasuk latihan singkat dan bank soal. Akurasi bukan ukuran penguasaan.", color = Muted, fontSize = 11.sp, lineHeight = 16.sp, modifier = Modifier.padding(top = 4.dp))
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard("${progress.xp}", "XP contoh", "⭐", Modifier.weight(1f))
                StatCard(progress.accuracy()?.let { "$it%" } ?: "—", "Akurasi", "🎯", Modifier.weight(1f))
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard("$streak", "Hari beruntun", "🔥", Modifier.weight(1f))
                StatCard("${activity.total}", "Jawaban 7 hari", "📅", Modifier.weight(1f))
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(22.dp)) {
                Column(Modifier.fillMaxWidth().padding(18.dp)) {
                    Text("Aktivitas 7 hari terakhir", color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Text("Jumlah jawaban per hari menurut tanggal perangkat. Bukan nilai resmi.", color = Muted, fontSize = 10.sp, lineHeight = 15.sp, modifier = Modifier.padding(top = 4.dp))
                    Spacer(Modifier.height(14.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
                        activity.days.forEach { (day, count) ->
                            val isToday = day == today.toString()
                            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(if (count == 0) "·" else "$count", color = Muted, fontSize = 9.sp)
                                Spacer(Modifier.height(4.dp))
                                Box(
                                    Modifier
                                        .fillMaxWidth()
                                        .height((6 + if (activity.max == 0) 0 else (count * 46 / activity.max)).dp)
                                        .background(if (isToday) Purple else Color(0xFFDCD9FF), RoundedCornerShape(6.dp))
                                        .testTag("activity-$day"),
                                )
                                Spacer(Modifier.height(5.dp))
                                Text(shortWeekday(day), color = if (isToday) Purple else Muted, fontSize = 8.sp)
                            }
                        }
                    }
                }
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF8E8)), shape = RoundedCornerShape(20.dp)) {
                Column(Modifier.padding(17.dp)) {
                    Text("🔁 Ulangi yang mulai terlupa", color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    if (queue.isEmpty()) {
                        Text(
                            if (progress.attempts == 0L) "Belum ada soal yang dijadwalkan. Jawab beberapa soal dulu, lalu kembali ke sini."
                            else "Tidak ada soal yang jatuh tempo. Jawaban yang belum tepat dijadwalkan besok, jawaban benar tiga hari kemudian.",
                            color = Muted, fontSize = 11.sp, lineHeight = 17.sp, modifier = Modifier.padding(top = 6.dp),
                        )
                    } else {
                        Text("Maksimal tiga soal. Jatuh tempo diurutkan lebih dulu.", color = Muted, fontSize = 10.sp, modifier = Modifier.padding(top = 4.dp))
                        queue.forEach { entry ->
                            Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(labels[entry.id] ?: entry.id, color = Ink, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                    Text(
                                        if (entry.due) "Jatuh tempo ${entry.dueDate}" else "Dijadwalkan ${entry.dueDate}",
                                        color = Muted, fontSize = 10.sp,
                                    )
                                }
                                TextButton(onClick = { onStartReview(entry.id) }) {
                                    Text(if (entry.due) "Kerjakan →" else "Lihat →", color = Purple, fontSize = 11.sp)
                                }
                            }
                        }
                        if (queue.none { it.due }) {
                            Text("Belum ada yang jatuh tempo hari ini; pratinjau di atas hanya jadwal terdekat.", color = Muted, fontSize = 9.sp, modifier = Modifier.padding(top = 6.dp))
                        }
                    }
                }
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFE7F6F1)), shape = RoundedCornerShape(20.dp)) {
                Column(Modifier.padding(17.dp)) {
                    Text("✨ Catatan untukmu", color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        buildString {
                            append("XP contoh diberikan sekali untuk jawaban benar pertama. ")
                            if (signedIn) append("Jadwal memakai tanggal lokal saat jawaban dicatat; jawaban dari antrean offline memakai tanggal sinkronisasi sehingga urutannya bisa berbeda. ")
                            else append("Progres tamu hanya untuk sesi ini dan dapat hilang saat aplikasi ditutup; jadwal tidak diunggah. ")
                            append("Tanggal dan jumlah percobaan perangkat ini dapat berbeda dengan web. Soal perlu ditinjau guru.")
                        },
                        color = Muted, fontSize = 12.sp, lineHeight = 18.sp,
                    )
                    if (knownAnswers.isEmpty()) Text("Belum ada soal yang dicoba di perangkat ini.", color = Muted, fontSize = 10.sp, modifier = Modifier.padding(top = 6.dp))
                    TextButton(onClick = onAccount) { Text(if (signedIn) "Kelola akun dan sinkronisasi →" else "Masuk atau buat akun (opsional) →", color = Purple) }
                }
            }
        }
        item { Spacer(Modifier.height(8.dp)) }
    }
}

/** Short Indonesian weekday label for a stored yyyy-MM-dd day, without a network call. */
private fun shortWeekday(day: String): String = runCatching {
    java.time.LocalDate.parse(day).dayOfWeek.getDisplayName(java.time.format.TextStyle.SHORT, java.util.Locale("id", "ID"))
}.getOrDefault("·").removeSuffix(".")
