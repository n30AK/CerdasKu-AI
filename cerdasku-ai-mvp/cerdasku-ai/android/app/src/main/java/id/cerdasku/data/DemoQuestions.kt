package id.cerdasku.data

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
) {
    fun asTrick() = QuestionTrick(subject, topic, prompt, listOf(trick), trickCondition, "Demo")
}

val sampleQuestions = listOf(
    DemoQuestion(
        "Matematika", "Persamaan kuadrat",
        "Akar-akar persamaan x² − 5x + 6 = 0 adalah …",
        listOf("1 dan 6", "2 dan 3", "−2 dan −3", "5 dan 1"), 1,
        "Jumlah akar = 5 dan hasil kali akar = 6. Pasangan yang cocok adalah 2 dan 3.",
        "Cari dua faktor 6 yang jumlahnya 5. Jadi, (x − 2)(x − 3) = 0.",
        "Cara pasangan faktor ini berlaku untuk persamaan berkoefisien utama 1 dan pasangan faktor yang sesuai."
    ),
    DemoQuestion(
        "Fisika", "Gerak jatuh bebas",
        "Benda dijatuhkan dari keadaan diam pada ketinggian 45 m. Jika g = 10 m/s² dan hambatan udara diabaikan, waktu jatuhnya …",
        listOf("2 s", "3 s", "4 s", "4,5 s"), 1,
        "Gunakan t = √(2h/g) = √(90/10) = √9 = 3 sekon.",
        "Untuk jatuh dari diam: t = √(2h/g) = √(2 × 45/10) = 3 s. Pastikan satuan tinggi meter.",
        "Benda mulai dari diam, gravitasi dianggap konstan, dan hambatan udara diabaikan."
    ),
    DemoQuestion(
        "Biologi", "Genetika",
        "Pada persilangan Aa × Aa dengan dominansi penuh, rasio fenotip dominan : resesif adalah …",
        listOf("1 : 1", "2 : 1", "3 : 1", "9 : 3 : 3 : 1"), 2,
        "Kemungkinan genotipe AA, Aa, Aa, aa menghasilkan tiga fenotip dominan dan satu resesif.",
        "Buat kotak Punnett 2 × 2, lalu hitung fenotipnya. Rasio 3 : 1 berlaku untuk asumsi dominansi penuh.",
        "Berlaku untuk Aa × Aa dengan dominansi penuh dan peluang gamet seimbang."
    )
)
