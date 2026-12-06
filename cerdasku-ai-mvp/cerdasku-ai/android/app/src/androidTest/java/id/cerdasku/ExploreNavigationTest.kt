package id.cerdasku

import android.content.pm.ActivityInfo
import android.content.res.Configuration
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.espresso.Espresso.pressBack
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ExploreNavigationTest {
    @get:Rule
    val compose = createAndroidComposeRule<MainActivity>()

    private fun openMenu() {
        compose.onNodeWithTag("explore-trigger").assertIsDisplayed().assertHasClickAction().performClick()
        compose.onNodeWithText("JELAJAHI CERDASKU").assertIsDisplayed()
    }

    private fun choose(route: String) {
        compose.onNodeWithTag("explore-$route").performScrollTo().assertIsDisplayed().performClick()
    }

    @Test
    fun everyExploreDestinationOpensTheCorrespondingScreen() {
        val destinations = listOf(
            "UMPTN" to "Persiapan PTN: SNBT & mapel",
            "OSN" to "Materi & soal OSN",
            "Trik" to "Trik cepat terkait",
            "Baca" to "Ruang literasi",
            "Progres" to "Kamu sedang bertumbuh 🌱",
            "Akun" to "Akun & sinkronisasi",
        )
        destinations.forEach { (route, heading) ->
            openMenu()
            choose(route)
            compose.onNodeWithText("JELAJAHI CERDASKU").assertDoesNotExist()
            compose.onNodeWithText(heading).assertIsDisplayed()
            compose.onNodeWithTag("explore-trigger").assertIsSelected()
        }
        openMenu()
        compose.onNodeWithTag("explore-Akun").performScrollTo().assertIsSelected()
        compose.onNodeWithContentDescription("Tutup menu Jelajahi CerdasKu").performScrollTo().performClick()
        compose.onNodeWithText("JELAJAHI CERDASKU").assertDoesNotExist()
    }

    @Test
    fun readingLeadsToAnAnswerableLiteracyQuestionAndBackReturnsToReading() {
        openMenu()
        choose("Baca")
        compose.onNodeWithText("Ruang literasi").assertIsDisplayed()
        compose.onNodeWithText("Uji pemahaman").performScrollTo().performClick()
        compose.onNodeWithText("Siswa yang tidur cukup", substring = true).assertIsDisplayed()
        compose.onNodeWithText("Apakah ada bukti dan faktor lain yang dikendalikan").performScrollTo().performClick()
        compose.onNodeWithText("Periksa jawaban").performScrollTo().performClick()
        compose.onNodeWithText("Tepat sekali! 🎉").performScrollTo().assertIsDisplayed()
        pressBack()
        // Returning restores the reading page's previous scroll position.
        compose.onNodeWithText("Ruang literasi").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun shortLandscapeMenuScrollsAndSystemBackDismissesItBeforeNavigatingBack() {
        openMenu()
        compose.activityRule.scenario.onActivity { it.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE }
        compose.waitUntil(timeoutMillis = 15_000) {
            compose.activity.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
        }
        compose.onNodeWithText("JELAJAHI CERDASKU").assertIsDisplayed()
        compose.onNodeWithTag("explore-Akun").performScrollTo().assertIsDisplayed()
        pressBack()
        compose.onNodeWithText("JELAJAHI CERDASKU").assertDoesNotExist()
        openMenu()
        choose("Akun")
        compose.onNodeWithText("Akun & sinkronisasi").assertIsDisplayed()
        pressBack()
        compose.onNodeWithText("Halo, siap belajar hari ini?").assertIsDisplayed()
    }
}
