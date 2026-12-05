'use strict';

// Draft teaching links authored for the exact templates below. They point to the
// existing steps; they do not infer equivalence merely from step numbers.
// Review these explanations together with the relevant template whenever it changes.
const templateExplanations = {
  'x-linear': ['Cara cepat menggabungkan pengurangan dan pembagian kedua ruas.', 'Dari ax + b = c, kurangi b dan bagi a sehingga x = (c − b)/a, dengan a tidak nol.'],
  'x-arithmetic': ['Rumus langsung menghitung lima penambahan beda dari suku pertama.', 'Suku keenam berada lima langkah setelah suku pertama; setiap langkah menambah beda yang tetap.'],
  'x-system': ['Cara cepat menggabungkan penjumlahan dua persamaan dan pembagian dua.', 'Saat x + y dan x − y dijumlahkan, y saling menghapus sehingga tersisa 2x.'],
  'x-speed': ['Cara cepat langsung membagi jarak dengan waktu.', 'Menyusun ulang s = vt memberi v = s/t; pada soal kelajuan dianggap tetap.'],
  'x-newton': ['Cara cepat langsung mengalikan massa dan percepatan.', 'Perkalian itu adalah substitusi ke hukum II Newton, ΣF = ma, untuk resultan gaya.'],
  'x-kinetic': ['Cara cepat menghitung setengah massa dan kuadrat kelajuan lebih dahulu.', 'Mengelompokkan faktor tidak mengubah hasil ½mv²; kelajuan harus dikuadratkan.'],
  'x-moles': ['Cara cepat langsung membagi massa dengan massa molar yang diberikan.', 'Rumus n = m/M mengubah massa menjadi jumlah mol menggunakan massa per mol zat.'],
  'x-neutrons': ['Cara cepat memakai selisih nomor massa dan nomor atom.', 'Nomor massa menghitung proton dan neutron, sedangkan nomor atom menghitung proton; selisihnya neutron.'],
  'x-molarity': ['Cara cepat langsung membagi mol dengan volume akhir.', 'Molaritas didefinisikan sebagai jumlah mol zat terlarut per liter larutan.'],
  'x-microscope': ['Cara cepat mengganti perkalian sepuluh dengan penambahan satu nol.', 'Okuler 10 kali dan objektif dikalikan; untuk bilangan bulat pada soal, mengalikan 10 menambah satu nol.'],
  'x-population': ['Cara cepat mengelompokkan seluruh perubahan sebelum menambahkannya ke populasi awal.', 'Penjumlahan dan pengurangan kejadian yang sama dapat dikelompokkan sebagai perubahan bersih.'],
  'x-binary': ['Cara cepat memakai pangkat sebagai jumlah nol, lalu menambah satu digit.', 'Representasi 2^k adalah digit 1 diikuti k nol, sehingga panjangnya k + 1.'],
  'x-map': ['Cara cepat mengubah skala menjadi jarak per sentimeter terlebih dahulu.', 'Pada skala 1 : 100.000, 100.000 cm sama dengan 1 km; karena itu 1 cm pada peta mewakili 1 km.'],
  'xi-composition': ['Cara cepat menuliskan nilai fungsi dalam langsung di dalam fungsi luar.', 'Substitusi g(4) ke f menghasilkan ungkapan yang sama dengan menghitung g(4) lebih dahulu.'],
  'xi-geometric': ['Cara cepat mengganti empat perkalian dua dengan satu perkalian 16.', 'Dari suku pertama ke kelima ada empat langkah; rasio 2 dikalikan empat kali menghasilkan 2⁴ = 16.'],
  'xi-circle': ['Cara cepat membagi jari-jari dengan 7 lalu mengalikan 44.', 'Memasukkan π = 22/7 ke K = 2πr memberi K = 44(r/7).'],
  'xi-torque': ['Cara cepat menghilangkan faktor sinus setelah memeriksa sudut.', 'Gaya tegak lurus memberi sin 90° = 1, sehingga τ = rF sin 90° = rF.'],
  'xi-hydrostatic': ['Cara cepat mengubah rumus menjadi tambahan tekanan per meter.', 'Untuk ρ = 1.000 kg/m³ dan g = 10 m/s², ρg = 10.000 Pa/m = 10 kPa/m.'],
  'xi-heat': ['Cara cepat mengubah kalor jenis ke kJ sebelum mengalikan.', '1.000 J setara 1 kJ, sehingga mengubah satuan sebelum atau setelah perhitungan memberi hasil yang sama.'],
  'xi-hess': ['Cara cepat menjumlahkan dua perubahan entalpi bertanda negatif.', 'Hukum Hess menjumlahkan ΔH tahapan yang sudah sesuai arah dan koefisien reaksi target.'],
  'xi-gas': ['Cara cepat memakai perbandingan suhu mutlak dua kali.', 'Pada tekanan dan jumlah mol tetap, V/T tetap sehingga faktor perubahan volume sama dengan faktor perubahan suhu Kelvin.'],
  'xi-dilution': ['Cara cepat memakai kebalikan perubahan konsentrasi.', 'Jika jumlah mol tetap, M₁V₁ = M₂V₂; konsentrasi setengah berarti volume akhir dua kali.'],
  'xi-meiosis': ['Cara cepat langsung mengambil setengah jumlah diploid.', 'Meiosis normal menghasilkan gamet haploid dengan satu dari dua set kromosom.'],
  'xi-photosynthesis': ['Cara cepat langsung membagi mol CO₂ dengan enam.', 'Persamaan setara memberi rasio 6 mol CO₂ untuk setiap 1 mol glukosa.'],
  'xi-break-even': ['Cara cepat memakai margin per unit sebagai penutup biaya tetap.', 'Di titik impas total margin kontribusi sama dengan biaya tetap, sehingga unit = biaya tetap/margin.'],
  'xi-ph': ['Cara cepat membaca pangkat negatif sebagai pH.', 'Untuk konsentrasi H⁺ = 10^−k, definisi −log₁₀[H⁺] menghasilkan k.'],
  'xii-derivative': ['Cara cepat memasukkan x = 2 ke turunan bentuk umum.', 'Turunan ax² + bx adalah 2ax + b; pada x = 2 hasilnya 4a + b.'],
  'xii-integral': ['Cara cepat menghitung luas trapesium, bukan antiturunan secara eksplisit.', 'Integral fungsi linear yang tidak negatif pada interval ini sama dengan luas trapesium di bawah grafiknya.'],
  'xii-permutation': ['Cara cepat menulis hasil pilihan berurutan sebagai faktorial.', 'Perkalian banyak pilihan n × (n − 1) × … × 1 adalah definisi n!.'],
  'xii-coin': ['Cara cepat menghitung penyebut tanpa menuliskan seluruh perkalian pecahan.', 'Perkalian n peluang 1/2 yang independen memberi (1/2)^n = 1/2^n.'],
  'xii-ohm': ['Cara cepat langsung memasukkan arus dan hambatan ke V = IR.', 'Untuk hambatan ohmik, tegangan adalah hasil kali arus dan hambatan.'],
  'xii-parallel': ['Cara cepat mengganti dua hambatan identik dengan setengah salah satunya.', 'Pada dua cabang identik, 1/Rₑ = 1/R + 1/R = 2/R, sehingga Rₑ = R/2.'],
  'xii-half-life': ['Cara cepat mengganti tiga pembagian dua dengan satu pembagian delapan.', 'Tiga kali dikali 1/2 menghasilkan (1/2)³ = 1/8.'],
  'xii-electrons': ['Cara cepat mengalikan mol ion dengan koefisien elektron.', 'Persamaan reaksi yang diberikan membutuhkan dua mol elektron untuk setiap mol Zn²⁺.'],
  'xii-yield': ['Cara cepat mengubah 80% menjadi pecahan 4/5.', 'Massa aktual adalah 80% massa teoretis, dan 80/100 sama dengan 4/5.'],
  'xii-boiling': ['Cara cepat mengambil setengah molalitas.', 'Pada rumus ΔTᵦ = Kᵦm, nilai Kᵦ yang diberikan adalah 0,5 sehingga hasilnya setengah dari m.'],
  'xii-genetics': ['Cara cepat mengambil seperempat dari jumlah keturunan.', 'Nilai harapan jumlah aa adalah jumlah keturunan dikalikan peluang aa, yaitu 1/4 pada soal.'],
  'xii-codon': ['Cara cepat membagi banyak nukleotida dengan tiga.', 'Setiap kodon pengode terdiri dari tiga nukleotida dan pada soal menyandi satu asam amino.'],
  'xii-interest': ['Cara cepat menggabungkan modal awal dan bunga 10% dalam satu faktor.', 'Modal ditambah 10% modal sama dengan (1 + 0,1) kali modal.'],
  'ptn-sum': ['Cara cepat memakai rumus yang diperoleh dari pasangan deret maju dan terbalik.', 'Dua salinan jumlah memberi n pasangan bernilai n + 1, jadi S = n(n + 1)/2.'],
  'ptn-log': ['Cara cepat memakai identitas logaritma pangkat dengan basis sama.', 'Logaritma menanyakan pangkat pada basis; pangkat yang menghasilkan a^k adalah k.'],
  'ptn-root-squares': ['Cara cepat memakai jumlah dan hasil kali akar tanpa mencari setiap akar.', 'Identitas (x₁ + x₂)² − 2x₁x₂ sama dengan x₁² + x₂²; jumlah dan hasil kali dapat dibaca dari koefisien.'],
  'ptn-combination': ['Cara cepat menulis pencacahan berurutan yang dibagi dua sebagai kombinasi.', 'Setiap tim dua orang muncul dua kali jika urutannya dibedakan; membagi dua menghapus duplikasi itu.'],
  'ptn-fall': ['Cara cepat menyederhanakan persamaan gerak untuk g = 10 lalu mengambil akar.', 'h = ½gt² menjadi h = 5t²; menyelesaikannya untuk waktu positif memberi t = √(h/5).'],
  'ptn-parallel-current': ['Cara cepat menghitung arus sumber melalui hambatan pengganti, bukan menjumlahkan arus cabang.', 'Hambatan ekuivalen mempertahankan hubungan tegangan dan arus total pada rangkaian paralel yang sama.'],
  'ptn-spring': ['Cara cepat menyederhanakan ½kx² untuk regangan dua meter.', 'Dengan x = 2, faktor ½ × x² sama dengan 2, sehingga E = 2k.'],
  'ptn-hydrogen': ['Cara cepat menyederhanakan koefisien 2 : 2 menjadi 1 : 1.', 'Perbandingan mol H₂ yang habis dan H₂O yang terbentuk mengikuti koefisien reaksi setara.'],
  'ptn-neutral': ['Cara cepat langsung mengurangi mol asam dengan mol basa.', 'Reaksi setara 1 : 1 menghabiskan satu mol HCl untuk setiap mol NaOH; basa membatasi pada soal.'],
  'ptn-testcross': ['Cara cepat memakai peluang seperempat yang sudah diperoleh dari gamet.', 'Nilai harapan jumlah keturunan adalah jumlah keturunan dikali peluang genotipe yang diminta.'],
  'ptn-profit': ['Cara cepat menggabungkan harga dan biaya variabel sebagai margin per unit.', 'Pendapatan dikurangi biaya variabel adalah (harga − biaya variabel) × jumlah, lalu dikurangi biaya tetap.'],
  'ptn-circle-permutation': ['Cara cepat memakai faktorial setelah satu posisi dipatok.', 'Mematok satu orang menghilangkan penghitungan ulang susunan yang hanya berbeda karena rotasi.'],
  'osn-modular-cycle': ['Cara cepat mereduksi pangkat berdasarkan periode yang telah ditunjukkan.', 'Karena 2³ bersisa 1 modulo 7, setiap tambahan tiga pangkat tidak mengubah sisa.'],
  'osn-grid-paths': ['Cara cepat memakai kombinasi untuk memilih posisi langkah atas.', 'Setiap pilihan posisi langkah atas menentukan satu urutan lintasan; posisi lain otomatis langkah kanan.'],
  'osn-friction': ['Cara cepat mengurangi energi awal sebesar usaha gesek per meter.', 'Usaha gesek konstan adalah −f × jarak, sehingga energi kinetik berkurang sebesar f × jarak.'],
  'osn-buffer': ['Cara cepat mengganti logaritma rasio 10 dengan 1.', 'Pada persamaan yang diberikan, log₁₀(10) = 1 sehingga pH satu satuan di atas pKₐ.'],
  'osn-genetic-expectation': ['Cara cepat menggunakan tiga per enam belas sebagai faktor nilai harapan.', 'Peluang bersama 3/16 dikalikan jumlah individu; mengelompokkan per 16 tidak mengubah perkalian.'],
  'osn-binary-comparisons': ['Cara cepat memakai tinggi pohon pencarian untuk 2^k − 1 elemen.', 'Pencarian biner pada susunan tersebut memiliki k tingkat ketika setiap langkah memilih elemen tengah.'],
  'osn-flux-distance': ['Cara cepat mengkuadratkan faktor perubahan jarak untuk penyebut fluks.', 'Hukum kuadrat terbalik memberi F jauh/F dekat = 1/faktor jarak² untuk luminositas sama.'],
  'osn-revenue': ['Cara cepat memakai rumus titik puncak parabola pendapatan.', 'Dari R = aQ − bQ², titik puncaknya terjadi saat Q = a/(2b) untuk b positif.'],
  'osn-map-distance': ['Cara cepat mengubah satu sentimeter peta menjadi kilometer, lalu mengalikannya.', 'Konversi cm ke km dapat dilakukan pada skala per sentimeter sebelum menghitung seluruh jarak.'],
  'osn-seismic': ['Cara cepat memakai faktor enam yang diperoleh dari selisih waktu tempuh.', 'Dengan laju 3 dan 6 km/s, Δt = d/3 − d/6 = d/6, maka d = 6Δt.'],
  'osn-hardy-weinberg': ['Cara cepat menggabungkan kuadrat frekuensi dan jumlah individu dalam satu operasi.', 'Frekuensi aa adalah q² dan nilai harapan adalah jumlah individu dikali frekuensi tersebut.'],
  'osn-positive-solutions': ['Cara cepat memakai jumlah pilihan x yang sudah dihitung sebagai S − 1.', 'Untuk x positif dan y = S − x positif, x dapat bernilai 1 sampai S − 1; tiap x menentukan satu y.'],
  'osn-limiting': ['Cara cepat menggunakan O₂ yang telah diperiksa sebagai pembatas.', 'Setiap mol O₂ menghasilkan dua mol H₂O menurut koefisien setara, setelah jumlah H₂ dipastikan cukup.'],
};

// These links were written for the named examples, not inferred for new records.
const curatedExplanations = {
  'kurasi-x-ide-pokok': ['Cara cepat mencari gagasan yang mencakup kedua kalimat.', 'Keduanya membicarakan kompos dari sisa sayur dan manfaatnya, sehingga ringkasan harus mencakup keduanya.'],
  'kurasi-x-fakta': ['Cara cepat memilih pernyataan yang dapat diuji dalam kondisi tertentu.', 'Titik didih air pada tekanan yang disebutkan dapat diukur; penilaian keindahan atau kesenangan bersifat subjektif.'],
  'kurasi-x-efektif': ['Cara cepat mempertahankan satu penanda jamak.', 'Kata “para” sudah menandai jamak, sehingga pengulangan bentuk siswa-siswa dalam pilihan tersebut berlebihan.'],
  'kurasi-x-present': ['Cara cepat mengenali kebiasaan dan subjek orang ketiga tunggal.', 'Pada kalimat positif simple present, subjek Dini memakai bentuk kata kerja orang ketiga tunggal “goes”.'],
  'kurasi-x-agreement': ['Cara cepat membaca “books” sebagai subjek jamak.', 'Dalam present tense, bentuk be untuk subjek jamak adalah “are”.'],
  'kurasi-x-reading': ['Cara cepat membedakan perkiraan dari kejadian yang pasti.', 'Predicted menyatakan ramalan, sehingga kalimat mendukung adanya prediksi hujan, bukan kepastian hujan terjadi.'],
  'kurasi-x-sumber': ['Cara cepat memilih dokumen yang dibuat saksi pada masa kejadian.', 'Surat saksi adalah sumber langsung untuk kesaksian penulisnya, meskipun isinya masih perlu diperiksa.'],
  'kurasi-x-kronologi': ['Cara cepat mengaitkan kronologi dengan urutan waktu.', 'Menata waktu membantu menganalisis rangkaian kejadian, tetapi urutan saja tidak membuktikan sebab-akibat.'],
  'kurasi-x-musyawarah': ['Cara cepat menghubungkan musyawarah dengan sila keempat.', 'Keputusan bersama melalui permusyawaratan mencerminkan nilai kerakyatan dan permusyawaratan pada sila tersebut.'],
  'kurasi-x-hukum': ['Cara cepat memilih perlakuan berdasarkan aturan untuk semua.', 'Kesetaraan di depan hukum menolak keistimewaan sewenang-wenang berdasarkan kedudukan seseorang.'],
  'kurasi-x-interaksi': ['Cara cepat mencari tindakan dan tanggapan timbal balik.', 'Dua siswa yang saling menanggapi dalam diskusi menunjukkan hubungan sosial dua arah.'],
  'kurasi-x-kontur': ['Cara cepat membandingkan jarak garis kontur dengan kecuraman.', 'Dengan interval dan skala sama, beda tinggi yang sama dalam jarak horizontal lebih pendek berarti kemiringan lebih besar.'],
  'kurasi-xi-deduksi': ['Cara cepat menuliskan pola modus ponens dengan simbol.', 'Jika P mengharuskan Q dan P benar, Q mengikuti; di soal Q adalah lampu berkedip.'],
  'kurasi-xi-argumen': ['Cara cepat mencari data suhu dan lokasi pembanding.', 'Pengukuran yang relevan dan pembanding membantu menilai perubahan, meski faktor lain masih perlu dikendalikan.'],
  'kurasi-xi-sebab': ['Cara cepat menelusuri rujukan “karena itu”.', 'Frasa tersebut mengacu pada jalan tergenang sebagai alasan penggunaan jalur alternatif.'],
  'kurasi-xi-passive': ['Cara cepat menggabungkan subjek jamak, waktu rutin, dan bentuk pasif.', 'Samples menerima tindakan; present passive untuk subjek jamak memakai are + past participle.'],
  'kurasi-xi-conditional': ['Cara cepat mengenali pola first conditional pada kedua klausa.', 'Klausa if memakai present simple, sedangkan klausa utama memakai will dan kata kerja dasar.'],
  'kurasi-xi-since': ['Cara cepat mengenali 2020 sebagai titik awal.', 'Since menandai kapan suatu keadaan dimulai; for dipakai untuk lama durasinya.'],
  'kurasi-xi-mobilitas': ['Cara cepat melihat perubahan kedudukan ke tingkat lebih tinggi.', 'Promosi mengubah posisi sosial ke atas sehingga termasuk mobilitas vertikal naik.'],
  'kurasi-xi-sosialisasi': ['Cara cepat menghubungkan teman sebaya dengan pembelajaran norma.', 'Kelompok sebaya berperan sebagai agen sosialisasi ketika norma dipelajari melalui interaksi dengannya.'],
  'kurasi-xi-verifikasi': ['Cara cepat merangkum kritik sumber sebagai pemeriksaan asal dan silang informasi.', 'Asal, konteks, dan sumber pembanding membantu menilai keandalan dokumen sebelum menarik kesimpulan.'],
  'kurasi-xi-peluang-biaya': ['Cara cepat mencari alternatif terbaik yang dilepas.', 'Biaya peluang adalah manfaat dari alternatif terbaik yang tidak dipilih, bukan seluruh alternatif yang mungkin.'],
  'kurasi-xi-atom': ['Cara cepat mengalikan koefisien dengan indeks atom H.', 'Setiap molekul NH₃ mengandung tiga H; dua molekul berarti 2 × 3 atom H.'],
  'kurasi-xi-katup': ['Cara cepat menyebut dampak katup pada arah aliran.', 'Perbedaan tekanan membuka atau menutup katup sehingga aliran balik dibatasi.'],
  'kurasi-xii-korelasi': ['Cara cepat menolak kesimpulan sebab dari korelasi saja.', 'Hubungan pada survei bisa dipengaruhi faktor lain atau arah hubungan yang berbeda, sehingga memerlukan pengujian lanjutan.'],
  'kurasi-xii-sumber': ['Cara cepat memilih data dengan waktu dan metode yang dapat ditelusuri.', 'Informasi sumber dan metode memungkinkan orang lain memeriksa dasar klaim kuantitatif.'],
  'kurasi-xii-generalisasi': ['Cara cepat membatasi kesimpulan pada pengamatan yang tersedia.', 'Dua pengamatan saja tidak cukup untuk memastikan sifat seluruh siswa di sekolah.'],
  'kurasi-xii-past-passive': ['Cara cepat menggabungkan subjek tunggal dan petunjuk waktu lampau.', 'Experiment menerima tindakan pada waktu lampau, sehingga bentuk pasifnya was + past participle.'],
  'kurasi-xii-reading': ['Cara cepat mengurangkan yang menyerahkan dari jumlah keseluruhan.', 'Setiap siswa termasuk sudah atau belum menyerahkan; jumlah yang belum adalah pelengkap dari jumlah yang sudah.'],
  'kurasi-xii-second-conditional': ['Cara cepat memakai pola if + past dan would + kata kerja dasar.', 'Pola second conditional menyatakan situasi hipotetis dan akibatnya, bukan laporan kejadian lampau biasa.'],
  'kurasi-xii-pendapat': ['Cara cepat memilih kritik yang menghormati hak orang lain.', 'Kebebasan berpendapat tetap perlu dijalankan dengan menghormati hak orang lain dan ketentuan hukum.'],
  'kurasi-xii-checks': ['Cara cepat merangkum checks and balances sebagai pengawasan antar-kewenangan.', 'Pembagian kewenangan dan mekanisme saling mengawasi membantu membatasi penyalahgunaan kekuasaan.'],
  'kurasi-xii-inflasi': ['Cara cepat memeriksa dua unsur definisi inflasi.', 'Inflasi adalah kenaikan tingkat harga umum secara berkelanjutan; kenaikan satu barang saja belum cukup.'],
  'kurasi-xii-seleksi': ['Cara cepat menghubungkan variasi ketahanan dengan keberhasilan reproduksi.', 'Varian tahan dapat bertahan dan bereproduksi lebih banyak sehingga proporsinya meningkat pada generasi berikutnya.'],
  'kurasi-xii-asam-basa': ['Cara cepat membaca rasio langsung dari koefisien.', 'Dalam persamaan setara, koefisien HCl dan NaOH sama-sama 1 sehingga mol yang bereaksi berbanding 1 : 1.'],
  'kurasi-xii-bencana': ['Cara cepat mengenali persiapan sebelum bencana sebagai mitigasi.', 'Pemetaan bahaya, jalur, dan latihan evakuasi mengurangi risiko sebelum kejadian.'],
  'kurasi-ptn-premis': ['Cara cepat mengikuti hubungan sebagian anggota kelas ke klub lalu ke pembaca jurnal.', 'Siswa yang termasuk klub juga termasuk pembaca jurnal karena semua anggota klub membaca jurnal.'],
  'kurasi-ptn-sesat': ['Cara cepat memeriksa apakah implikasi dibalik.', 'P → Q tidak berarti Q → P; Q bisa terjadi karena kondisi selain P.'],
  'kurasi-ptn-persen': ['Cara cepat mengalikan faktor kenaikan dan penurunan.', 'Naik 20% mengalikan 1,2; turun 20% dari harga baru mengalikan 0,8, sehingga hasilnya 0,96 harga awal.'],
  'kurasi-ptn-koin': ['Cara cepat menghitung hasil yang cocok dibanding semua hasil sama peluang.', 'Tepat satu gambar muncul pada GA dan AG dari empat hasil koin seimbang yang sama peluang.'],
  'kurasi-ptn-rata': ['Cara cepat memakai jumlah data lalu membagi banyak data.', 'Rata-rata aritmetika didefinisikan sebagai jumlah seluruh nilai dibagi jumlah nilai.'],
  'kurasi-ptn-percepatan': ['Cara cepat langsung memasukkan perubahan kecepatan dan waktu.', 'Percepatan rata-rata adalah Δv/Δt; kecepatan awal nol membuat perubahan kecepatan sama dengan kecepatan akhir.'],
  'kurasi-ptn-pengenceran': ['Cara cepat menyoroti besaran yang tetap selama pengenceran.', 'Menambah pelarut mengubah volume, tetapi tidak menambah atau menghilangkan zat terlarut pada asumsi soal.'],
  'kurasi-ptn-respirasi': ['Cara cepat menamai peran O₂ pada akhir rantai transpor elektron.', 'O₂ menerima elektron di akhir rantai dan bersama proton membentuk air.'],
  'kurasi-ptn-english': ['Cara cepat memisahkan informasi tempat dan waktu.', 'Moved indoors mengubah tempat; still began at 4 menyatakan waktu mulai tetap.'],
  'kurasi-ptn-pilihan': ['Cara cepat mencari manfaat alternatif terbaik yang dilepas.', 'Memilih satu pekerjaan mengorbankan manfaat pekerjaan alternatif terbaik yang tidak dipilih.'],
  'kurasi-ptn-bukti': ['Cara cepat memilih ukuran pemahaman dan kelompok pembanding.', 'Keduanya menyediakan data yang relevan untuk membandingkan perubahan serta mempertimbangkan pengaruh lain.'],
  'kurasi-ptn-inferensi': ['Cara cepat menolak tambahan informasi yang tidak dinyatakan.', 'Jadwal Senin–Jumat dan fakta bahwa hari ini Sabtu tidak menjelaskan apakah ada jadwal khusus Sabtu.'],
  'kurasi-osn-modulo': ['Cara cepat mereduksi pangkat 100 menggunakan periode enam.', 'Karena 3⁶ ≡ 1 modulo 7 dan 100 bersisa 4 modulo 6, sisanya sama dengan 3⁴ modulo 7.'],
  'kurasi-osn-stars-bars': ['Cara cepat memakai rumus kombinasi yang merangkum susunan bintang dan sekat.', 'Lima bintang dan dua sekat dapat disusun dengan memilih dua posisi sekat dari tujuh posisi.'],
  'kurasi-osn-arus': ['Cara cepat langsung mengganti dua hambatan identik paralel dengan setengahnya.', 'Dua 6 Ω paralel setara 3 Ω; hambatan itu seri dengan 2 Ω dan hukum Ohm memberi arus total.'],
  'kurasi-osn-proyektil': ['Cara cepat membandingkan kuadrat faktor perubahan kecepatan.', 'Pada sudut dan gravitasi sama, tinggi maksimum berbanding v² sehingga kecepatan dua kali memberi tinggi empat kali.'],
  'kurasi-osn-alumina': ['Cara cepat mengenali jumlah pereaksi sebagai satu paket koefisien.', 'Empat mol Al dan tiga mol O₂ sesuai koefisien reaksi setara dan menghasilkan dua mol Al₂O₃ jika reaksi sempurna.'],
  'kurasi-osn-rekombinasi': ['Cara cepat membagi total rekombinan ke dua kelas yang sama besar.', 'Dengan asumsi kedua kelas sama peluang, masing-masing memperoleh setengah dari total frekuensi rekombinasi.'],
  'kurasi-osn-tree': ['Cara cepat memakai sifat jumlah sisi pada pohon.', 'Graf terhubung tanpa siklus adalah pohon, dan setiap pohon dengan n simpul memiliki n − 1 sisi.'],
  'kurasi-osn-kepler': ['Cara cepat mengubah T² ∝ a³ menjadi T ∝ a^(3/2).', 'Untuk bintang pusat yang sama, mengambil akar positif memberi rasio periode √(4³) = 8.'],
  'kurasi-osn-elastisitas': ['Cara cepat membandingkan nilai mutlak dua persentase perubahan.', 'Elastisitas adalah rasio persentase perubahan kuantitas terhadap harga; nilai mutlak −3%/2% adalah 1,5.'],
  'kurasi-osn-slope': ['Cara cepat mengubah rasio beda tinggi terhadap jarak menjadi persen.', 'Kemiringan persen adalah beda tinggi dibagi jarak horizontal lalu dikali 100%.'],
  'kurasi-osn-gempa': ['Cara cepat menggunakan faktor delapan dari selisih waktu tempuh.', 'Dengan laju 4 dan 8 km/s, Δt = d/4 − d/8 = d/8, sehingga d = 8Δt.'],
  'kurasi-osn-hardy': ['Cara cepat memasukkan p = 1 − q langsung ke rumus heterozigot.', 'Frekuensi heterozigot adalah 2pq dan p + q = 1, sehingga dapat ditulis 2q(1 − q).'],
};
const curatedIds = new Set(Object.keys(curatedExplanations));

// A worked derivation for these exact monic, positive-integer root examples.
// `speech` is authored separately so the TTS engine need not guess how to read
// subscripts, superscripts and mathematical operators. Both representations
// must be reviewed together with the question and its two solution methods.
function rootSquaresComparison(first, second, squareQuickIndex = 0) {
  if (![first, second].every(n => Number.isSafeInteger(n) && n > 0) || ![0, 1].includes(squareQuickIndex)) {
    throw new Error('root-squares derivation requires two positive integer roots and a valid quick step');
  }
  const sum = first + second, product = first * second, answer = first ** 2 + second ** 2;
  return [
    {
      general: [0], quick: [0],
      how: `Kembangkan faktor pada cara umum: (x − ${first})(x − ${second}) = x² − ${second}x − ${first}x + ${product}.`,
      why: `Gabungkan suku x: x² − (${first} + ${second})x + ${first} × ${second} = x² − ${sum}x + ${product}. Koefisien x memuat jumlah akar; konstanta memuat hasil kalinya.`,
      speech: `Mulai dari faktor pada cara umum, x dikurangi ${first}, dikali x dikurangi ${second}. Kalikan suku demi suku. Hasilnya x kuadrat, dikurangi ${second} x, dikurangi ${first} x, ditambah ${product}. Gabungkan suku x menjadi x kuadrat dikurangi ${sum} x ditambah ${product}. Angka ${sum} berasal dari jumlah ${first} dan ${second}; angka ${product} berasal dari hasil kali keduanya.`,
    },
    {
      general: [0], quick: [0],
      how: 'Lakukan pengembangan yang sama untuk kedua akar x₁, x₂ dan koefisien utama a ≠ 0.',
      why: 'a(x − x₁)(x − x₂) = a[x² − (x₁ + x₂)x + x₁x₂] = ax² − a(x₁ + x₂)x + ax₁x₂.',
      speech: 'Sekarang lakukan hal yang sama untuk persamaan umum dengan koefisien utama a tidak nol dan akar x satu serta x dua. Bentuk faktornya adalah a dikali x dikurangi x satu, dikali x dikurangi x dua. Setelah dikembangkan, diperoleh a x kuadrat, dikurangi a kali jumlah kedua akar kali x, ditambah a kali hasil kali kedua akar.',
    },
    {
      general: [0], quick: [0],
      how: 'Cocokkan koefisien hasil pengembangan dengan ax² + bx + c.',
      why: `Dari −a(x₁ + x₂) = b dan ax₁x₂ = c, bagi dengan a ≠ 0: x₁ + x₂ = −b/a dan x₁x₂ = c/a. Di soal ini a = 1, b = −${sum}, c = ${product}; jumlah = ${sum}, hasil kali = ${product}.`,
      speech: `Bandingkan dengan a x kuadrat ditambah b x ditambah c. Koefisien x memberi negatif a kali jumlah akar sama dengan b. Konstanta memberi a kali hasil kali akar sama dengan c. Karena a tidak nol, jumlah akar adalah negatif b dibagi a, sedangkan hasil kali akar adalah c dibagi a. Di soal ini a adalah satu, b adalah negatif ${sum}, dan c adalah ${product}. Maka jumlah akar ${sum} dan hasil kali akar ${product}.`,
    },
    {
      general: [1], quick: [squareQuickIndex],
      how: 'Ubah penjumlahan kuadrat pada cara umum menjadi operasi atas jumlah dan hasil kali akar.',
      why: '(x₁ + x₂)² = x₁² + 2x₁x₂ + x₂², sehingga x₁² + x₂² = (x₁ + x₂)² − 2x₁x₂.',
      speech: 'Mengapa jumlah dan hasil kali akar cukup? Kuadrat dari jumlah kedua akar sama dengan kuadrat akar pertama, ditambah dua kali hasil kali kedua akar, ditambah kuadrat akar kedua. Kurangi dua kali hasil kali akar di kedua ruas. Tersisa jumlah kuadrat akar yang ditanyakan.',
    },
    {
      general: [1], quick: [squareQuickIndex],
      how: `Masukkan jumlah ${sum} dan hasil kali ${product} ke identitas tersebut.`,
      why: `x₁² + x₂² = ${sum}² − 2 × ${product} = ${sum ** 2} − ${2 * product} = ${answer}; sama dengan ${first}² + ${second}² pada cara umum.`,
      speech: `Masukkan jumlah akar ${sum} dan hasil kali akar ${product}. Jumlah kuadrat akar sama dengan ${sum} kuadrat dikurangi dua kali ${product}, yaitu ${sum ** 2} dikurangi ${2 * product}, hasilnya ${answer}. Ini sama dengan ${first} kuadrat ditambah ${second} kuadrat pada cara umum.`,
    },
  ];
}

function templateComparison(template, general, quick) {
  const explanation = templateExplanations[template];
  if (!explanation) return undefined;
  if (general.length !== 2 || quick.length !== 1) throw new Error(`${template}: review the comparison after changing steps`);
  return [{ general: [0, 1], quick: [0], how: explanation[0], why: explanation[1] }];
}

function curatedComparison(item) {
  if (!curatedIds.has(item.id)) return undefined;
  if (item.general.length !== 1 || item.quick.length !== 1) throw new Error(`${item.id}: review the comparison after changing steps`);
  const [how, why] = curatedExplanations[item.id];
  return [{ general: [0], quick: [0], how, why }];
}

module.exports = { templateComparison, curatedComparison, rootSquaresComparison, templateExplanations, curatedIds };
