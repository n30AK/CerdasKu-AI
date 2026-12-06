package id.cerdasku.data

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AccountEndpointPolicyTest {
    @Test fun acceptsOnlyHostedProjectOrigins() {
        assertTrue(isHostedSupabaseOrigin("https://project.supabase.co"))
        assertTrue(isHostedSupabaseOrigin("https://project.supabase.co:443/"))
        for (url in listOf(
            "http://project.supabase.co", "https://other.example", "https://project.supabase.co.evil.test",
            "https://nested.project.supabase.co", "https://user@project.supabase.co", "https://project.supabase.co:444",
            "https://project.supabase.co/path", "https://project.supabase.co?redirect=other", "https://project.supabase.co#fragment", "broken",
        )) assertFalse(url, isHostedSupabaseOrigin(url))
    }
}
