package id.cerdasku.data

import java.net.URI

/** Passwords and tokens are sent only to an HTTPS hosted Supabase project origin. */
internal fun isHostedSupabaseOrigin(value: String): Boolean = runCatching {
    val url = URI(value)
    url.scheme.equals("https", ignoreCase = true) &&
        url.host?.matches(Regex("^[a-z0-9-]+\\.supabase\\.co$", RegexOption.IGNORE_CASE)) == true &&
        url.rawUserInfo == null && url.port in listOf(-1, 443) &&
        (url.rawPath.isNullOrEmpty() || url.rawPath == "/") && url.rawQuery == null && url.rawFragment == null
}.getOrDefault(false)
