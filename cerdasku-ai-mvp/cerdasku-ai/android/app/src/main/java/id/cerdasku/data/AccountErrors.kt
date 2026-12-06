package id.cerdasku.data

import java.io.IOException

/** Keep server-provided diagnostics out of the UI, logs and crash messages. */
internal class AccountHttpException(val status: Int, val code: String?) : IOException("Layanan akun mengembalikan HTTP $status")

internal fun accountErrorMessage(error: Throwable): String {
    if (error is AccountHttpException) {
        return when (error.code) {
            "email_not_confirmed" -> "Email belum diverifikasi. Buka tautan verifikasi atau minta kirim ulang."
            "invalid_credentials" -> "Email atau kata sandi tidak cocok. Periksa kembali atau gunakan lupa kata sandi."
            "email_address_invalid" -> "Alamat email tidak diterima. Periksa kembali penulisannya."
            "email_address_not_authorized" -> "Email belum dapat dikirim ke alamat ini. Pengelola perlu mengatur layanan email aplikasi."
            "weak_password" -> "Kata sandi belum memenuhi persyaratan server. Coba kata sandi yang lebih kuat."
            "over_email_send_rate_limit" -> "Batas pengiriman email tercapai. Tunggu beberapa saat sebelum mencoba lagi."
            "over_request_rate_limit" -> "Terlalu banyak permintaan. Tunggu beberapa saat sebelum mencoba lagi."
            else -> when (error.status) {
                429 -> "Terlalu banyak permintaan. Tunggu beberapa saat sebelum mencoba lagi."
                401, 403 -> "Sesi atau kredensial ditolak. Periksa akun atau masuk kembali."
                else -> "Permintaan akun gagal. Periksa koneksi atau konfigurasi layanan email."
            }
        }
    }
    return if (error is IOException) "Koneksi tidak tersedia. Periksa internet dan coba lagi."
    else "Permintaan akun gagal. Periksa koneksi atau konfigurasi layanan email."
}
