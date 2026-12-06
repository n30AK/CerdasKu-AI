package id.cerdasku.data

import org.junit.Assert.assertEquals
import org.junit.Test

class AccountCacheKeysTest {
    @Test fun onlyCurrentAccountEventsAreSelected() {
        val a = "11111111-1111-4111-8111-111111111111"
        val b = "22222222-2222-4222-8222-222222222222"
        val keys = listOf("event:$a:one", "event:$a:two", "event:$b:one", "event:$a-extra:one", "guest", "profile:$a")
        assertEquals(listOf("event:$a:one", "event:$a:two"), accountCacheKeys(keys, a))
        assertEquals(listOf("event:$b:one"), accountCacheKeys(keys, b))
        assertEquals(emptyList<String>(), accountCacheKeys(keys, "other"))
    }
}
