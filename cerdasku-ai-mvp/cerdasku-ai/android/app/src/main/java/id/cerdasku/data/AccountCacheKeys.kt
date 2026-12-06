package id.cerdasku.data

/** Account cache namespaces end with a delimiter so one profile cannot clear another. */
internal fun accountCacheKeys(keys: Collection<String>, userId: String): List<String> {
    val prefix = "event:$userId:"
    return keys.filter { it.startsWith(prefix) }
}
