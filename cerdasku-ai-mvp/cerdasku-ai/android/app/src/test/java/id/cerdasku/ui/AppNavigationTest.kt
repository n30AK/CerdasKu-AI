package id.cerdasku.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AppNavigationTest {
    @Test
    fun exploreMenuHasAllSixDistinctWorkingRoutes() {
        assertEquals(
            listOf("PTN / SNBT", "OSN", "Trik", "Baca", "Progres", "Akun"),
            AppNavigation.explore.map { it.label },
        )
        assertEquals(
            listOf("UMPTN", "OSN", "Trik", "Baca", "Progres", "Akun"),
            AppNavigation.explore.map { it.route },
        )
        val routes = AppNavigation.primary.map { it.route } + AppNavigation.explore.map { it.route }
        assertEquals(routes.size, routes.toSet().size)
        AppNavigation.explore.forEach { assertTrue(AppNavigation.isExploreSelected(it.route)) }
        AppNavigation.primary.forEach { assertFalse(AppNavigation.isExploreSelected(it.route)) }
        assertTrue(AppNavigation.isPrimarySelected("Demo", AppNavigation.primary.single { it.route == "Latihan" }))
        assertFalse(AppNavigation.isExploreSelected("Demo"))
    }

    @Test
    fun backClosesTheNavigationPathAndReturningToAnExistingScreenDoesNotCreateALoop() {
        val home = AppNavigationState()
        val reading = home.open("Baca")
        val quiz = reading.open("Demo")
        val trick = quiz.open("Trik")
        assertEquals(quiz, trick.back())
        assertEquals(reading, trick.back().back())
        assertEquals(home, trick.back().back().back())
        assertEquals(home, home.back())
        assertEquals(quiz, trick.open("Demo"))
        assertEquals(reading, trick.open("Baca"))
        assertEquals(home, trick.open("Beranda"))
        assertEquals(trick, trick.open("Trik"))
    }
}
