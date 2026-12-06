package id.cerdasku.data

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class AccountErrorsTest {
    @Test fun translatesKnownAuthProblemsWithoutExposingServerMessages() {
        assertTrue(accountErrorMessage(AccountHttpException(400, "email_not_confirmed")).contains("belum diverifikasi"))
        assertTrue(accountErrorMessage(AccountHttpException(400, "invalid_credentials")).contains("tidak cocok"))
        assertTrue(accountErrorMessage(AccountHttpException(403, "email_address_not_authorized")).contains("Pengelola"))
        assertTrue(accountErrorMessage(AccountHttpException(429, "over_email_send_rate_limit")).contains("Batas pengiriman"))
        assertTrue(accountErrorMessage(AccountHttpException(429, null)).contains("Terlalu banyak"))
        assertFalse(accountErrorMessage(AccountHttpException(500, "PRIVATE SERVER DETAIL")).contains("PRIVATE"))
        assertFalse(accountErrorMessage(IOException("PRIVATE SERVER DETAIL")).contains("PRIVATE"))
        assertTrue(accountErrorMessage(IOException("offline")).contains("Koneksi"))
    }
}
