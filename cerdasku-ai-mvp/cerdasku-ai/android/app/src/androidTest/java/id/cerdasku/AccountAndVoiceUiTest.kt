package id.cerdasku

import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** UI only: no real email, credentials, microphone or audible-output assertion. */
@RunWith(AndroidJUnit4::class)
class AccountAndVoiceUiTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()

    @Test fun accountHasPasswordVisibilityRecoveryAndResend() {
        compose.onNodeWithTag("explore-trigger").performClick()
        compose.onNodeWithTag("explore-Akun").performScrollTo().performClick()
        compose.onNodeWithTag("account-email").performScrollTo().performTextInput("learner@example.test")
        compose.onNodeWithTag("account-password").performScrollTo().performTextInput("sample-password")
        compose.onNodeWithTag("account-password-visibility").performScrollTo().assertHasClickAction().performClick()
        compose.onNodeWithContentDescription("Sembunyikan kata sandi").assertExists()
        compose.onNodeWithTag("account-password-visibility").performClick()
        compose.onNodeWithContentDescription("Tampilkan kata sandi").assertExists()
        compose.onNodeWithText("Lupa kata sandi?").performScrollTo().performClick()
        compose.onNodeWithText("Kirim tautan pemulihan").performScrollTo().assertIsDisplayed()
        compose.onNodeWithTag("account-password").assertDoesNotExist()
        compose.onNodeWithTag("account-email").performScrollTo().assertTextContains("learner@example.test")
        compose.onNodeWithText("← Kembali ke masuk").performScrollTo().performClick()
        compose.onNodeWithText("Kirim ulang email verifikasi").performScrollTo().performClick()
        compose.onNodeWithTag("account-password").assertDoesNotExist()
        compose.onNodeWithTag("account-email").performScrollTo().assertTextContains("learner@example.test")
    }

    @Test fun voiceControlsAreVisibleNearNaraAndStudioIsDiscoverable() {
        compose.onNodeWithContentDescription("Buka tutor Nara").performClick()
        compose.onNodeWithTag("nara-screen").performScrollToNode(hasTestTag("nara-voice-toggle"))
        compose.onNodeWithTag("nara-voice-toggle").assertIsDisplayed().assertHasClickAction().performClick()
        compose.onNodeWithTag("nara-voice-preview").performScrollTo().assertIsDisplayed().assertHasClickAction().performClick()
        compose.onNodeWithTag("nara-speech-status").performScrollTo().assertIsDisplayed()
        compose.onNodeWithTag("explore-trigger").performClick()
        compose.onNodeWithTag("explore-studio").performScrollTo().assertIsDisplayed().assertHasClickAction()
        compose.onNodeWithText("Studio admin · simulasi ↗").assertIsDisplayed()
    }
}
