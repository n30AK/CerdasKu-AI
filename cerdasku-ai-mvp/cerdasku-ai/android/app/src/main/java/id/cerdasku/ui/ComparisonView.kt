package id.cerdasku.ui

import android.animation.ValueAnimator
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

private val CompareInk = Color(0xFF17223B)
private val CompareMuted = Color(0xFF626D84)
private val ComparePurple = Color(0xFF6558E8)
private val CompareGreen = Color(0xFF16875C)

/** Explicit play/pause and manual stepping; system-disabled animations stay manual. */
@Composable
fun ComparisonView(comparison: SolutionComparison, audio: HumanAudioController) {
    val stages = remember(comparison) { comparison.stages() }
    var index by remember(comparison) { mutableIntStateOf(0) }
    var playing by remember(comparison) { mutableStateOf(false) }
    val current = stages[index.coerceIn(stages.indices)]
    val motionEnabled = ValueAnimator.areAnimatorsEnabled()
    val speech = audio.speech

    DisposableEffect(comparison.id, audio) { onDispose { audio.stopFor(comparison.id) } }
    LaunchedEffect(playing, index, stages.size) {
        if (playing) {
            delay(6_000)
            if (!ValueAnimator.areAnimatorsEnabled()) playing = false
            else if (index < stages.lastIndex) {
                index += 1
                if (index == stages.lastIndex) playing = false
            } else playing = false
        }
    }
    LaunchedEffect(comparison, audio.activeKey, audio.playback, motionEnabled) {
        if (audio.playback == RecordingPlayback.LOADING || audio.playback == RecordingPlayback.PLAYING) {
            playing = false
        }
        if (audio.activeKey?.questionId == comparison.id && audio.playback == RecordingPlayback.PLAYING && motionEnabled) {
            while (ValueAnimator.areAnimatorsEnabled()) {
                audio.syncedStage(comparison)?.let { index = it }
                delay(150)
            }
        }
    }
    LaunchedEffect(comparison, speech.activeId, speech.playback, speech.stageIndex, motionEnabled) {
        if (speech.playback == SpeechPlayback.LOADING || speech.playback == SpeechPlayback.PLAYING) playing = false
        if (speech.activeId == comparison.id && motionEnabled && speech.stageIndex in stages.indices) {
            index = speech.stageIndex
        }
    }

    Column(
        Modifier.fillMaxWidth().padding(top = 12.dp)
            .background(Color(0xFFFAFAFF), RoundedCornerShape(18.dp))
            .border(1.dp, Color(0xFFE3E2F3), RoundedCornerShape(18.dp)).padding(10.dp),
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f)) {
                Text("PAHAMI DUA CARA", color = ComparePurple, fontSize = 9.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                Text("Bandingkan langkahnya", color = CompareInk, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                Text("Kiri dan kanan berasal dari ${comparison.scope} yang sama.", color = CompareMuted, fontSize = 10.sp, lineHeight = 15.sp)
            }
            Text("${index + 1} / ${stages.size}", color = ComparePurple, fontWeight = FontWeight.Bold, fontSize = 11.sp, modifier = Modifier.padding(start = 5.dp, top = 4.dp))
        }
        Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            MethodPanel("01 · CARA UMUM", comparison.generalTitle, comparison.general, current.general, false, Modifier.weight(1f))
            MethodPanel("02 · CARA CEPAT", comparison.quickTitle, comparison.quick, current.quick, true, Modifier.weight(1f), comparison.condition)
        }
        ConnectionGraphic(current.linked)
        Text(
            comparison.answerText?.let { "Kunci untuk diperiksa: $it" } ?: "Hubungkan konsep dan batas berlaku",
            color = if (current.linked) ComparePurple else CompareMuted, fontSize = 10.sp, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
        )
        SpeechNarrationControls(comparison, audio)
        DerivationExplanation(comparison, index)
        Column(
            Modifier.fillMaxWidth().padding(top = 10.dp).background(Color.White, RoundedCornerShape(12.dp)).padding(10.dp)
                .semantics { liveRegion = LiveRegionMode.Polite },
        ) {
            Text(current.title, color = ComparePurple, fontWeight = FontWeight.Bold, fontSize = 11.sp)
            Text(current.body, color = CompareInk, fontSize = 11.sp, lineHeight = 17.sp, modifier = Modifier.padding(top = 4.dp))
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton(modifier = Modifier.weight(1f), enabled = index > 0, onClick = { audio.pauseFor(comparison.id); playing = false; index -= 1 }) {
                Text("← Sebelum", fontSize = 10.sp, textAlign = TextAlign.Center)
            }
            TextButton(modifier = Modifier.weight(1f), enabled = motionEnabled, onClick = {
                audio.pause()
                speech.stop()
                if (playing) playing = false else { if (index == stages.lastIndex) index = 0; playing = true }
            }) { Text(if (playing) "Ⅱ Jeda" else if (index == stages.lastIndex) "↻ Ulang" else "▶ Putar", fontSize = 10.sp, textAlign = TextAlign.Center) }
            TextButton(modifier = Modifier.weight(1f), enabled = index < stages.lastIndex, onClick = { audio.pauseFor(comparison.id); playing = false; index += 1 }) {
                Text("Lanjut →", fontSize = 10.sp, textAlign = TextAlign.Center)
            }
        }
        Text(
            if (motionEnabled) "Putar, jeda, atau pindah langkah secara manual." else "Gerak dikurangi aktif. Gunakan Sebelum dan Lanjut untuk mengikuti langkah.",
            color = CompareMuted, fontSize = 10.sp, lineHeight = 15.sp,
        )
        HumanAudioControls(comparison, audio, motionEnabled)
        Text("Hubungan langkah adalah draf pembelajaran dan tetap perlu ditinjau guru.", color = CompareMuted, fontSize = 10.sp, lineHeight = 15.sp, modifier = Modifier.padding(top = 10.dp))
    }
}

@Composable
private fun DerivationExplanation(comparison: SolutionComparison, stageIndex: Int) {
    val links = comparison.validLinks()
    val selectedLink = stageIndex - (1 + comparison.general.size + comparison.quick.size)
    Column(Modifier.fillMaxWidth().padding(top = 12.dp).background(Color.White, RoundedCornerShape(14.dp)).padding(12.dp)) {
        Text(
            if (links.isEmpty()) "Asal trik belum tersedia" else if (comparison.hasDetailedExplanation()) "Asal trik, langkah demi langkah" else "Ringkasan hubungan kedua cara",
            color = Color(0xFF29215F), fontWeight = FontWeight.Bold, fontSize = 12.sp,
        )
        Text(
            if (links.isEmpty()) "Belum ada hubungan khusus yang ditulis. Bandingkan kedua cara dan tanyakan kepada guru."
            else if (comparison.hasDetailedExplanation()) "Ikuti alasan dari langkah umum hingga cara cepat."
            else "Uraian mendalam untuk soal ini belum ditulis; berikut hubungan singkat yang tersedia.",
            color = CompareMuted, fontSize = 10.sp, lineHeight = 15.sp, modifier = Modifier.padding(top = 4.dp),
        )
        links.forEachIndexed { i, link ->
            Column(Modifier.fillMaxWidth().padding(top = 7.dp)
                .background(if (selectedLink == i) Color(0xFFF0EEFF) else Color.Transparent, RoundedCornerShape(9.dp)).padding(6.dp)) {
                Text("${i + 1}. Bagaimana: ${link.how}", color = CompareInk, fontSize = 11.sp, lineHeight = 17.sp)
                Text("Mengapa: ${link.why}", color = CompareInk, fontSize = 11.sp, lineHeight = 17.sp, modifier = Modifier.padding(top = 3.dp))
            }
        }
    }
}

@Composable
private fun MethodPanel(label: String, title: String, steps: List<String>, active: List<Int>, quick: Boolean, modifier: Modifier, condition: String? = null) {
    val accent = if (quick) CompareGreen else ComparePurple
    val background = if (quick) Color(0xFFEFFAF5) else Color(0xFFF4F2FF)
    Column(modifier.background(background, RoundedCornerShape(13.dp))
        .border(if (active.isNotEmpty()) 2.dp else 1.dp, if (active.isNotEmpty()) accent else Color(0xFFE4E3F2), RoundedCornerShape(13.dp)).padding(8.dp)) {
        Text(label, color = accent, fontSize = 8.sp, fontWeight = FontWeight.Bold)
        Text(title, color = CompareInk, fontSize = 11.sp, fontWeight = FontWeight.Bold, lineHeight = 15.sp, modifier = Modifier.padding(top = 5.dp, bottom = 8.dp))
        steps.forEachIndexed { index, step ->
            val highlighted = index in active
            Column(Modifier.fillMaxWidth().padding(bottom = 7.dp)
                .background(if (highlighted) Color.White else Color.Transparent, RoundedCornerShape(9.dp))
                .padding(4.dp)) {
                Box(
                    Modifier.size(21.dp).background(if (highlighted) accent else Color.White, CircleShape)
                        .border(1.dp, accent.copy(alpha = .55f), CircleShape), contentAlignment = Alignment.Center,
                ) { Text("${index + 1}", color = if (highlighted) Color.White else accent, fontSize = 10.sp, fontWeight = FontWeight.Bold) }
                Text(step, color = CompareInk, fontSize = 11.sp, lineHeight = 16.sp, modifier = Modifier.padding(top = 5.dp))
            }
        }
        if (condition != null) {
            Text("Batas berlaku: $condition", color = Color(0xFF795600), fontSize = 10.sp, lineHeight = 15.sp,
                modifier = Modifier.fillMaxWidth().background(Color(0xFFFFF2D6), RoundedCornerShape(9.dp)).padding(7.dp))
        }
    }
}

@Composable
private fun ConnectionGraphic(active: Boolean) {
    val tint by animateColorAsState(if (active) ComparePurple else Color(0xFFB6BBD0), label = "connection color")
    val length by animateFloatAsState(if (active) 1f else .35f, animationSpec = tween(850), label = "connection arrows")
    Canvas(Modifier.fillMaxWidth().height(46.dp)) {
        val midX = size.width / 2f
        val midY = size.height / 2f
        val radius = 17.dp.toPx()
        val width = 2.dp.toPx()
        val left = 8.dp.toPx()
        val right = size.width - left
        val leftEnd = left + (midX - radius - left) * length
        val rightEnd = right - (right - midX - radius) * length
        drawLine(tint, Offset(left, midY), Offset(leftEnd, midY), width)
        drawLine(tint, Offset(right, midY), Offset(rightEnd, midY), width)
        drawCircle(tint, radius, Offset(midX, midY), style = Stroke(width))
        if (active) {
            val wing = 5.dp.toPx()
            drawLine(tint, Offset(leftEnd - wing, midY - wing), Offset(leftEnd, midY), width)
            drawLine(tint, Offset(leftEnd - wing, midY + wing), Offset(leftEnd, midY), width)
            drawLine(tint, Offset(rightEnd + wing, midY - wing), Offset(rightEnd, midY), width)
            drawLine(tint, Offset(rightEnd + wing, midY + wing), Offset(rightEnd, midY), width)
            drawLine(tint, Offset(midX - 8.dp.toPx(), midY), Offset(midX + 8.dp.toPx(), midY), width)
            drawLine(tint, Offset(midX - 8.dp.toPx(), midY), Offset(midX - 3.dp.toPx(), midY - wing), width)
            drawLine(tint, Offset(midX - 8.dp.toPx(), midY), Offset(midX - 3.dp.toPx(), midY + wing), width)
            drawLine(tint, Offset(midX + 8.dp.toPx(), midY), Offset(midX + 3.dp.toPx(), midY - wing), width)
            drawLine(tint, Offset(midX + 8.dp.toPx(), midY), Offset(midX + 3.dp.toPx(), midY + wing), width)
        }
    }
}
