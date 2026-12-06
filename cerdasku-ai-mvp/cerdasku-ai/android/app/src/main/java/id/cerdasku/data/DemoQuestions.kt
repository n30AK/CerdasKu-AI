package id.cerdasku.data

import id.cerdasku.ui.ComparisonLink
import id.cerdasku.ui.QuestionTrick

data class DemoQuestion(
    val subject: String,
    val topic: String,
    val prompt: String,
    val options: List<String>,
    val correct: Int,
    val explanation: String,
    val trick: String,
    val trickCondition: String,
    val id: String,
    val general: List<String>,
    val comparisonHow: String,
    val comparisonWhy: String,
    val detailedLinks: List<ComparisonLink>? = null,
) {
    fun asTrick() = QuestionTrick(
        subject = subject, topic = topic, prompt = prompt, steps = listOf(trick), condition = trickCondition,
        origin = "Demo", id = id, general = general, answerText = options.getOrNull(correct),
        links = detailedLinks ?: listOf(ComparisonLink(general.indices.toList(), listOf(0), comparisonHow, comparisonWhy)),
        comparisonDepth = if (detailedLinks == null) "summary" else "detailed",
    )
}

val sampleQuestions = listOf(
    DemoQuestion(
        "Matematika", "Persamaan kuadrat",
        "Akar-akar persamaan x² − 5x + 6 = 0 adalah …",
        listOf("1 dan 6", "2 dan 3", "−2 dan −3", "5 dan 1"), 1,
        "Jumlah akar = 5 dan hasil kali akar = 6. Pasangan yang cocok adalah 2 dan 3.",
        "Cari dua faktor 6 yang jumlahnya 5. Jadi, (x − 2)(x − 3) = 0.",
        "Cara pasangan faktor ini berlaku untuk persamaan berkoefisien utama 1 dan pasangan faktor yang sesuai.",
        "math-quadratic",
        listOf("Faktorkan x² − 5x + 6 menjadi (x − 2)(x − 3) = 0.", "Setiap faktor sama dengan nol; akar-akarnya 2 dan 3."),
        "Cara cepat mencari pasangan faktor yang diperlukan untuk faktorisasi di sisi umum.",
        "Mengalikan (x − 2)(x − 3) menghasilkan x² − (2 + 3)x + 2 × 3; jumlah dan hasil kali pasangan menentukan koefisiennya.",
        detailedLinks = listOf(
            ComparisonLink(listOf(0), listOf(0),
                "Kembangkan faktor yang sama seperti pada cara umum.",
                "(x − 2)(x − 3) = x² − 3x − 2x + 6 = x² − (2 + 3)x + 2 × 3 = x² − 5x + 6.",
                "Mulai dari faktor x dikurangi dua, dikali x dikurangi tiga. Kalikan setiap suku. Hasilnya x kuadrat dikurangi tiga x dikurangi dua x ditambah enam, atau x kuadrat dikurangi lima x ditambah enam. Angka lima berasal dari jumlah dua dan tiga, sedangkan enam berasal dari hasil kalinya."),
            ComparisonLink(listOf(0), listOf(0),
                "Generalisasi pengembangan untuk ax² + bx + c dengan a ≠ 0 dan akar x₁, x₂.",
                "a(x − x₁)(x − x₂) = ax² − a(x₁ + x₂)x + ax₁x₂. Pencocokan koefisien memberi −a(x₁ + x₂) = b dan ax₁x₂ = c, jadi jumlah akar −b/a dan hasil kalinya c/a.",
                "Untuk koefisien utama a tidak nol, bentuk faktor umumnya adalah a kali x dikurangi x satu, kali x dikurangi x dua. Jika dikembangkan, diperoleh a x kuadrat, dikurangi a kali jumlah kedua akar kali x, ditambah a kali hasil kali kedua akar. Samakan dengan a x kuadrat ditambah b x ditambah c. Karena a tidak nol, jumlah akar adalah negatif b dibagi a dan hasil kali akar adalah c dibagi a."),
            ComparisonLink(listOf(1), listOf(0),
                "Gunakan jumlah dan hasil kali itu untuk memilih pasangan dan kembali ke faktor.",
                "Di soal ini a = 1, b = −5, c = 6, maka jumlah = 5 dan hasil kali = 6. Pasangan 2 dan 3 memenuhi keduanya; faktor bernilai nol memberi akar 2 dan 3.",
                "Di soal ini a sama dengan satu, b negatif lima, dan c enam. Jadi jumlah akar lima dan hasil kali akar enam. Pasangan dua dan tiga memenuhi keduanya. Karena x dikurangi dua atau x dikurangi tiga sama dengan nol, akar-akarnya adalah dua dan tiga."),
        ),
    ),
    DemoQuestion(
        "Fisika", "Gerak jatuh bebas",
        "Benda dijatuhkan dari keadaan diam pada ketinggian 45 m. Jika g = 10 m/s² dan hambatan udara diabaikan, waktu jatuhnya …",
        listOf("2 s", "3 s", "4 s", "4,5 s"), 1,
        "Gunakan t = √(2h/g) = √(90/10) = √9 = 3 sekon.",
        "Untuk jatuh dari diam: t = √(2h/g) = √(2 × 45/10) = 3 s. Pastikan satuan tinggi meter.",
        "Benda mulai dari diam, gravitasi dianggap konstan, dan hambatan udara diabaikan.",
        "physics-fall",
        listOf("Dari keadaan diam gunakan h = ½gt².", "45 = 5t², sehingga t² = 9 dan waktu positif t = 3 s."),
        "Cara cepat langsung memakai bentuk t = √(2h/g) dari persamaan gerak di sisi umum.",
        "Menyusun ulang h = ½gt² memberi t² = 2h/g; pilih akar positif karena yang dicari adalah waktu."
    ),
    DemoQuestion(
        "Biologi", "Genetika",
        "Pada persilangan Aa × Aa dengan dominansi penuh, rasio fenotip dominan : resesif adalah …",
        listOf("1 : 1", "2 : 1", "3 : 1", "9 : 3 : 3 : 1"), 2,
        "Kemungkinan genotipe AA, Aa, Aa, aa menghasilkan tiga fenotip dominan dan satu resesif.",
        "Buat kotak Punnett 2 × 2, lalu hitung fenotipnya. Rasio 3 : 1 berlaku untuk asumsi dominansi penuh.",
        "Berlaku untuk Aa × Aa dengan dominansi penuh dan peluang gamet seimbang.",
        "biology-genetics",
        listOf("Masing-masing induk menghasilkan gamet A dan a dengan peluang yang sama.", "Kotak Punnett memberi AA, Aa, Aa, aa: tiga fenotip dominan dan satu resesif."),
        "Cara cepat merangkum pencacahan empat kombinasi ke dalam kotak Punnett.",
        "Dengan dominansi penuh, AA dan Aa berfenotip dominan, sedangkan aa resesif; peluang keempat kombinasi sama."
    ),
    DemoQuestion(
        "Literasi", "Membaca kritis",
        "Sebuah artikel menyebut, “Siswa yang tidur cukup memiliki nilai lebih tinggi.” Apa yang perlu diperiksa sebelum menyimpulkan tidur menyebabkan nilai meningkat?",
        listOf("Warna halaman artikel", "Apakah ada bukti dan faktor lain yang dikendalikan", "Jumlah komentar pembaca", "Panjang judulnya"), 1,
        "Hubungan dua hal belum otomatis membuktikan sebab-akibat. Periksa desain penelitian, bukti, dan faktor lain.",
        "Pisahkan klaim, bukti, dan opini. Tanyakan: siapa penulisnya, datanya dari mana, dan apa penjelasan alternatifnya?",
        "Hubungan dua variabel saja tidak membuktikan sebab-akibat; periksa desain dan faktor lain.",
        "literacy-evidence",
        listOf("Identifikasi klaim tentang hubungan tidur dan nilai serta bukti yang mendukungnya.", "Periksa desain penelitian dan faktor lain sebelum menyimpulkan sebab-akibat."),
        "Cara cepat mengubah pemeriksaan umum menjadi daftar klaim, bukti, sumber, dan alternatif.",
        "Hubungan dalam data dapat dipengaruhi faktor lain atau arah hubungan yang berbeda; korelasi saja tidak membuktikan penyebab."
    )
)
