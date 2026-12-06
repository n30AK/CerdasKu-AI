package id.cerdasku.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.cerdasku.data.PracticeAccountState
import id.cerdasku.data.SessionProgress

private val Ink = Color(0xFF202637)
private val Muted = Color(0xFF69717E)
private val Purple = Color(0xFF514691)

@Composable
fun PracticeAccountScreen(
    account: PracticeAccountState,
    guest: SessionProgress,
    onAuthenticate: (String, String, Boolean) -> Unit,
    onSync: () -> Unit,
    onImport: () -> Unit,
    onSignOut: (Boolean) -> Unit,
    onBack: () -> Unit,
) {
    var signup by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf("") }
    // Passwords are neither saved in instance state nor written to disk.
    var password by remember { mutableStateOf("") }
    var confirmImport by remember { mutableStateOf(false) }
    var confirmLogout by remember { mutableStateOf(false) }
    var clearLocalOnLogout by remember { mutableStateOf(false) }

    if (confirmImport) AlertDialog(
        onDismissRequest = { confirmImport = false }, title = { Text("Impor progres tamu?") },
        text = { Text("Impor hanya sekali per akun. Data tamu sesi ini tetap ada. Karena Android tidak mencatat tanggal pada sesi tamu, tanggal lama tidak dibuat-buat.") },
        confirmButton = { TextButton(onClick = { confirmImport = false; onImport() }) { Text("Impor") } },
        dismissButton = { TextButton(onClick = { confirmImport = false }) { Text("Batal") } },
    )
    if (confirmLogout) AlertDialog(
        onDismissRequest = { confirmLogout = false },
        title = { Text(if (clearLocalOnLogout) "Keluar & hapus data lokal?" else "Keluar dari akun?") },
        text = {
            val cacheNote = if (clearLocalOnLogout)
                "Cache progres dan percakapan Nara akun ini akan dihapus dari perangkat ini. Perubahan yang belum terkirim akan hilang. Akun dan data cloud, profil tamu, serta perangkat lain tidak dihapus."
            else if (account.durable) "Cache tetap tersimpan terpisah di perangkat untuk akun ini; masuk kembali untuk mencoba lagi."
            else "Perubahan mungkin hanya tersimpan di memori aplikasi. Jangan tutup aplikasi; masuk kembali untuk mencoba lagi."
            Text("${account.pending} perubahan menunggu sinkronisasi. $cacheNote")
        },
        confirmButton = { TextButton(onClick = { confirmLogout = false; onSignOut(clearLocalOnLogout) }) { Text("Keluar") } },
        dismissButton = { TextButton(onClick = { confirmLogout = false }) { Text("Batal") } },
    )

    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Column(Modifier.padding(top = 8.dp)) {
                Text("AKUN OPSIONAL", color = Purple, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                Text("Akun & sinkronisasi", color = Ink, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
                Text("Mode tamu tetap tersedia. Progres contoh bukan nilai resmi.", color = Muted, fontSize = 12.sp)
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), shape = RoundedCornerShape(20.dp)) {
                Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (!account.signedIn) {
                        Text(if (signup) "Buat akun belajar" else "Selamat datang kembali", color = Ink, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                        OutlinedTextField(value = email, onValueChange = { email = it.take(254) }, label = { Text("Email") },
                            singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = password, onValueChange = { password = it.take(128) }, label = { Text("Kata sandi") },
                            singleLine = true, visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password), modifier = Modifier.fillMaxWidth())
                        Button(enabled = !account.busy && email.contains('@') && password.length >= (if (signup) 8 else 1),
                            onClick = { val value = password; password = ""; onAuthenticate(email.trim(), value, signup) }, modifier = Modifier.fillMaxWidth()) {
                            Text(if (signup) "Daftar dengan email" else "Masuk")
                        }
                        TextButton(onClick = { signup = !signup; password = "" }) { Text(if (signup) "Sudah punya akun? Masuk" else "Belum punya akun? Daftar", color = Purple) }
                        Text("Verifikasi email mengikuti konfigurasi Supabase. Pengalihan proyek saat ini masih localhost dan SMTP khusus belum disiapkan. Setelah mengeklik tautan, kembali ke aplikasi untuk masuk; admin perlu menyiapkan domain dan email untuk penggunaan umum.", color = Muted, fontSize = 11.sp, lineHeight = 16.sp)
                    } else {
                        Text("Akun terhubung", color = Ink, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                        Text(account.email, color = Muted, fontSize = 12.sp)
                        Text("${account.progress.attempts} jawaban akun · ${account.pending} menunggu sinkron", color = Ink, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        Button(onClick = onSync, enabled = !account.syncing, modifier = Modifier.fillMaxWidth()) { Text(if (account.syncing) "Menyelaraskan…" else "Sinkronkan sekarang") }
                        TextButton(onClick = { clearLocalOnLogout = false; confirmLogout = true }) { Text("Keluar akun", color = Purple) }
                        TextButton(onClick = { clearLocalOnLogout = true; confirmLogout = true }) { Text("Keluar & hapus data lokal", color = Purple) }
                        Text("Keluar biasa menyimpan cache untuk percobaan ulang. Hapus lokal juga menghapus percakapan Nara akun ini, bukan akun atau data cloud. Sesi login hanya di memori.", color = Muted, fontSize = 11.sp, lineHeight = 16.sp)
                    }
                    Text(account.status, color = Ink, fontSize = 12.sp, lineHeight = 18.sp, fontWeight = FontWeight.Medium)
                    if (!account.durable) Text("Penyimpanan perangkat tidak tersedia; jangan tutup aplikasi sebelum tersinkron.", color = Color(0xFF9B4525), fontSize = 11.sp)
                }
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFFFFFAE8)), shape = RoundedCornerShape(20.dp)) {
                Column(Modifier.fillMaxWidth().padding(18.dp)) {
                    Text("Progres tamu", color = Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Spacer(Modifier.height(6.dp))
                    Text("${guest.attempts} jawaban · ${guest.xp} XP dalam sesi tamu. Tidak otomatis dikirim ke akun.", color = Muted, fontSize = 12.sp, lineHeight = 18.sp)
                    if (account.signedIn) TextButton(enabled = account.canImport && guest.questions.isNotEmpty(), onClick = { confirmImport = true }) {
                        Text(if (account.imported) "Progres tamu sudah diimpor" else "Impor progres tamu sekali", color = Purple)
                    }
                    Text("Hanya ID soal, hasil benar/salah, tanggal dan ringkasan impor diselaraskan; pilihan jawaban tidak dikirim. XP dapat dimodifikasi dan berbeda dari penilaian server.", color = Muted, fontSize = 11.sp, lineHeight = 16.sp)
                }
            }
        }
        item { TextButton(onClick = onBack) { Text("← Kembali ke progres", color = Purple) }; Spacer(Modifier.height(12.dp)) }
    }
}
