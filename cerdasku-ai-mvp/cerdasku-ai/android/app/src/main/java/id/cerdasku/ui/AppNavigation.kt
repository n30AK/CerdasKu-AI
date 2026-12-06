package id.cerdasku.ui

/** Route IDs keep the existing catalogue/quiz state keys stable across the new menu. */
data class NavigationDestination(val route: String, val label: String, val icon: String)

object AppNavigation {
    val primary = listOf(
        NavigationDestination("Beranda", "Beranda", "⌂"),
        NavigationDestination("Latihan", "Latihan", "✎"),
        NavigationDestination("Nara", "Nara", "✧"),
    )
    val explore = listOf(
        NavigationDestination("UMPTN", "PTN / SNBT", "▧"),
        NavigationDestination("OSN", "OSN", "◇"),
        NavigationDestination("Trik", "Trik", "✦"),
        NavigationDestination("Baca", "Baca", "▤"),
        NavigationDestination("Progres", "Progres", "↗"),
        NavigationDestination("Akun", "Akun", "♙"),
    )

    fun isPrimarySelected(route: String, item: NavigationDestination): Boolean =
        route == item.route || (route == "Demo" && item.route == "Latihan")

    fun isExploreSelected(route: String): Boolean = explore.any { it.route == route }
}

/** A small, de-duplicated back stack; opening an existing screen returns to it. */
data class AppNavigationState(
    val current: String = "Beranda",
    val history: List<String> = emptyList(),
) {
    fun open(route: String): AppNavigationState {
        if (route == current) return this
        val previous = history.indexOfLast { it == route }
        return if (previous >= 0) AppNavigationState(route, history.take(previous))
        else AppNavigationState(route, history + current)
    }

    fun back(): AppNavigationState =
        if (history.isEmpty()) this else AppNavigationState(history.last(), history.dropLast(1))
}
