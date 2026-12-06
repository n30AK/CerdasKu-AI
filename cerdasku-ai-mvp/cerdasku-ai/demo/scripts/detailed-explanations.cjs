'use strict';

// The following derivations are authored for these exact six-example templates.
// Spoken text is explicit rather than relying on a TTS engine to interpret symbols.
function detailedTemplate(template, n, general, quick) {
  const supported = ['x-linear', 'x-arithmetic', 'x-system', 'xi-dilution', 'ptn-fall', 'osn-modular-cycle'];
  if (!supported.includes(template)) return undefined;
  if (!Number.isInteger(n) || n < 1 || n > 6 || general.length !== 2 || quick.length !== 1) {
    throw new Error(`${template}: review the detailed derivation after changing the example`);
  }
  const link = (g, how, why, speech) => ({ general: g, quick: [0], how, why, speech });
  let comparison, conditionSpeech;
  if (template === 'x-linear') {
    const a=n+1, x=n+2, c=a*x+2;
    comparison = [
      link([0], 'Kurangi b pada kedua ruas ax + b = c.', 'Operasi yang sama menjaga kedua ruas tetap setara: ax = c − b.', 'Mulai dari a kali x ditambah b sama dengan c. Kurangi b dari kedua ruas. Persamaan tetap setara, dan tersisa a kali x sama dengan c dikurangi b.'),
      link([1], 'Bagi kedua ruas dengan a yang tidak nol.', 'Dari ax = c − b diperoleh x = (c − b)/a. Inilah asal bentuk cepat.', 'Bagi kedua ruas dengan a yang tidak nol. Jadi x sama dengan c dikurangi b, kemudian dibagi a. Itulah asal bentuk singkat pada cara cepat.'),
      link([0,1], `Masukkan a = ${a}, b = 2, dan c = ${c}.`, `x = (${c} − 2)/${a} = ${c-2}/${a} = ${x}; hasil sama dengan langkah umum.`, `Pada soal, a adalah ${a}, b adalah dua, dan c adalah ${c}. Kurangi dua dari ${c}, hasilnya ${c-2}. Bagi dengan ${a}, sehingga x sama dengan ${x}.`),
    ];
    conditionSpeech = 'Koefisien x tidak boleh nol ketika kita membagi. Lakukan operasi yang sama pada kedua ruas.';
  } else if (template === 'x-arithmetic') {
    const a=n+1, value=a+15;
    comparison = [
      link([0], 'Tuliskan beberapa suku dari suku pertama a.', 'U₁ = a, U₂ = a + d, U₃ = a + 2d: jumlah penambahan satu kurang dari nomor suku.', 'Suku pertama adalah a, suku kedua a ditambah d, dan suku ketiga a ditambah dua kali d. Banyak penambahan satu kurang dari nomor suku.'),
      link([0,1], 'Dari pola penambahan, rumuskan suku ke-k.', 'Uₖ = a + (k − 1)d; pada suku keenam ada lima penambahan, bukan enam.', 'Untuk suku ke k, mulai dari suku pertama dan tambahkan beda sebanyak k dikurangi satu kali. Rumusnya a ditambah k dikurangi satu, dikali d. Suku keenam membutuhkan lima penambahan.'),
      link([0,1], `Gunakan a = ${a}, d = 3 dan k = 6.`, `U₆ = ${a} + (6 − 1) × 3 = ${a} + 15 = ${value}.`, `Suku pertamanya ${a} dan bedanya tiga. Suku keenam adalah ${a} ditambah lima kali tiga, yaitu ${value}.`),
    ];
    conditionSpeech = 'Cara ini berlaku jika beda antarsuku tetap dan suku pertama diberi nomor satu.';
  } else if (template === 'x-system') {
    const x=n+2, y=n+1, sum=x+y, diff=x-y;
    comparison = [
      link([0], 'Jumlahkan x + y = S dan x − y = D ruas demi ruas.', '(x + y) + (x − y) = S + D; y dan −y saling meniadakan sehingga 2x = S + D.', 'Jumlahkan persamaan x ditambah y sama dengan S, dan x dikurangi y sama dengan D. Positif y dan negatif y saling menghilangkan, sehingga dua x sama dengan S ditambah D.'),
      link([1], 'Bagi kedua ruas dengan 2.', 'Dari 2x = S + D diperoleh x = (S + D)/2. Itulah asal cara cepat.', 'Bagi kedua ruas dengan dua. Hasilnya x sama dengan jumlah S dan D dibagi dua. Rumus cepat ini adalah hasil eliminasi yang sama, ditulis dalam satu baris.'),
      link([0,1], `Pada soal S = ${sum} dan D = ${diff}.`, `x = (${sum} + ${diff})/2 = ${sum+diff}/2 = ${x}; y = ${y} juga memenuhi kedua persamaan.`, `Masukkan S sama dengan ${sum} dan D sama dengan ${diff}. Jumlah keduanya ${sum+diff}, lalu bagi dua sehingga x sama dengan ${x}. Sebagai pemeriksaan, y sama dengan ${y} memenuhi kedua persamaan.`),
    ];
    conditionSpeech = 'Bentuk singkat ini langsung berlaku untuk pasangan x ditambah y dan x dikurangi y dengan urutan yang sama.';
  } else if (template === 'xi-dilution') {
    const v=10*n, result=2*v;
    comparison = [
      link([0], 'Mulai dari definisi konsentrasi M = n/V.', 'Jumlah mol n = MV. Jika tidak ada zat yang hilang, M₁V₁ = M₂V₂.', 'Konsentrasi molar adalah jumlah mol dibagi volume larutan, sehingga mol sama dengan konsentrasi dikali volume. Jika zat terlarut tidak hilang, jumlah mol sebelum dan sesudah sama. Maka konsentrasi awal kali volume awal sama dengan konsentrasi akhir kali volume akhir.'),
      link([0,1], 'Susun ulang untuk volume akhir dengan M₂ tidak nol.', 'V₂ = (M₁/M₂)V₁. Volume awal dan akhir memakai satuan yang sama.', 'Bagi kedua ruas dengan konsentrasi akhir yang tidak nol. Volume akhir sama dengan rasio konsentrasi awal terhadap konsentrasi akhir, dikali volume awal. Gunakan satuan volume yang sama di kedua sisi.'),
      link([1], `Bandingkan 2 mol/L dan 1 mol/L, lalu masukkan ${v} mL.`, `Konsentrasi menjadi setengah, sehingga V₂ = 2 × ${v} = ${result} mL. Ini volume akhir, bukan volume air tambahan.`, `Konsentrasi akhir setengah dari semula, sehingga volume akhir dua kali volume awal. Dua kali ${v} mililiter adalah ${result} mililiter. Ini volume akhir, bukan volume air yang ditambahkan.`),
    ];
    conditionSpeech = 'Zat terlarut tidak hilang, volume awal dan akhir memakai satuan yang sama, dan yang diminta adalah volume akhir.';
  } else if (template === 'ptn-fall') {
    const h=5*n*n;
    comparison = [
      link([0], 'Mulai dari gerak dipercepat tetap dari keadaan diam.', 'h = ½gt². Mengalikan dua dan membagi g memberi t² = 2h/g.', 'Benda mulai diam dengan percepatan tetap. Jarak jatuh h sama dengan setengah kali g kali t kuadrat. Kalikan kedua ruas dengan dua dan bagi dengan g yang positif. Diperoleh t kuadrat sama dengan dua h dibagi g.'),
      link([0,1], 'Ambil akar nonnegatif karena waktu berlalu tidak negatif.', 't = √(2h/g). Jika g = 10 m/s², bentuk ini menyederhana menjadi t = √(h/5).', 'Karena yang dicari waktu yang telah berlalu, ambil akar yang tidak negatif. Waktu sama dengan akar dari dua h dibagi g. Dengan g sepuluh, dua dibagi sepuluh menjadi seperlima, sehingga waktu adalah akar dari h dibagi lima.'),
      link([0,1], `Substitusikan h = ${h} m dan g = 10 m/s².`, `t = √(${h}/5) = √${n*n} = ${n} s, sama dengan hasil cara umum.`, `Tinggi pada soal ${h} meter. Bagi ${h} dengan lima, hasilnya ${n*n}. Akar tidak negatifnya ${n}, jadi waktu jatuhnya ${n} sekon.`),
    ];
    conditionSpeech = 'Benda mulai diam, percepatan gravitasi tetap dan positif, hambatan udara diabaikan, dan waktu yang dipilih tidak negatif.';
  } else {
    const exponent=n+4, quotient=Math.floor(exponent/3), rem=exponent%3, value=[1,2,4][rem];
    comparison = [
      link([0], 'Buktikan siklus yang dipakai, bukan menebak pola.', '2¹ ≡ 2, 2² ≡ 4, dan 2³ = 8 ≡ 1 (mod 7). Kelompok tiga pangkat dapat dihapus.', 'Pangkat satu dari dua bersisa dua modulo tujuh, pangkat dua bersisa empat, dan pangkat tiga adalah delapan yang bersisa satu. Jadi setiap kelompok tiga pangkat berperan sebagai satu dalam perkalian modulo tujuh.'),
      link([0,1], 'Tulis pangkat sebagai 3q + r dengan r = 0, 1, atau 2.', '2^(3q+r) = (2³)^q × 2^r ≡ 1^q × 2^r (mod 7).', 'Bagi pangkat menjadi tiga kali q ditambah sisa r, dengan r nol, satu, atau dua. Dua pangkat tiga q ditambah r sama dengan dua pangkat tiga, dipangkatkan q, lalu dikali dua pangkat r. Karena dua pangkat tiga kongruen satu modulo tujuh, sisanya sama dengan dua pangkat r modulo tujuh.'),
      link([1], `Bagi ${exponent} dengan 3: ${exponent} = 3 × ${quotient} + ${rem}.`, `Maka 2^${exponent} ≡ 2^${rem} ≡ ${value} (mod 7); untuk r = 0, 2⁰ = 1.`, `Pangkat ${exponent} sama dengan tiga kali ${quotient} ditambah ${rem}. Maka sisanya sama dengan dua pangkat ${rem} modulo tujuh, yaitu ${value}. Jika sisanya nol, dua pangkat nol adalah satu.`),
    ];
    conditionSpeech = 'Periode tiga ini dibuktikan khusus untuk basis dua modulo tujuh; pasangan basis dan modulus lain harus diperiksa lagi.';
  }
  return { comparison, comparisonDepth: 'detailed', conditionSpeech };
}

const materialDetails = {
  'osn-materi-modulo': {
    conditionSpeech: 'Periode bergantung pada basis dan modulus. Buktikan dulu sebelum mereduksi pangkat.',
    comparison: [
      { general:[0,1,2], quick:[0], how:'Buktikan bahwa tiga faktor 2 memberi sisa 1 modulo 7.', why:'2³ = 8 = 7 + 1, sehingga 2³ ≡ 1 (mod 7).', speech:'Delapan sama dengan tujuh ditambah satu, sehingga dua pangkat tiga kongruen satu modulo tujuh. Itulah dasar kelompok tiga pangkat yang digunakan strategi.' },
      { general:[1,2], quick:[0], how:'Uraikan 100 menjadi kelompok berisi tiga pangkat dan sisanya.', why:'100 = 3 × 33 + 1, maka 2¹⁰⁰ = (2³)³³ × 2 ≡ 1³³ × 2 ≡ 2 (mod 7).', speech:'Seratus sama dengan tiga kali tiga puluh tiga ditambah satu. Dua pangkat seratus sama dengan dua pangkat tiga yang dipangkatkan tiga puluh tiga, lalu dikali dua. Modulo tujuh, bagian pertama bersisa satu, jadi sisa akhirnya dua.' },
    ],
  },
  'osn-materi-gerak': {
    conditionSpeech: 'Pola ini mensyaratkan keadaan awal diam, percepatan positif dan konstan, serta selang waktu yang sama.',
    comparison: [
      { general:[0,1], quick:[0], how:'Mulai dari posisi dan ambil selisih untuk selang ke-n.', why:'Untuk v₀ = 0, s(n) − s(n − 1) = ½a[n² − (n − 1)²], dengan panjang selang satu satuan waktu.', speech:'Jika kecepatan awal nol, perpindahan pada selang ke n adalah posisi pada waktu n dikurangi posisi pada waktu n dikurangi satu. Posisi awal saling menghapus, sehingga tersisa setengah a kali selisih n kuadrat dan n dikurangi satu kuadrat.' },
      { general:[0,1], quick:[0], how:'Kembangkan kuadrat dalam selisih posisi.', why:'n² − (n − 1)² = 2n − 1; untuk n = 1, 2, 3 faktornya 1, 3, 5.', speech:'Kembangkan n dikurangi satu kuadrat menjadi n kuadrat dikurangi dua n ditambah satu. Kurangkan dari n kuadrat dan tersisa dua n dikurangi satu. Untuk selang pertama, kedua, dan ketiga faktornya satu, tiga, dan lima. Faktor setengah a sama, sehingga perbandingannya satu banding tiga banding lima.' },
    ],
  },
  'osn-materi-genetika': {
    conditionSpeech:'Perkalian peluang ini mensyaratkan asortasi bebas, dominansi penuh dan peluang gamet normal. Pautan gen dapat mengubah hasil.',
    comparison: [
      { general:[0,1], quick:[0], how:'Hitung tiap peluang dari persilangan satu gen.', why:'Aa × Aa menghasilkan aa = 1/4. Bb × Bb menghasilkan BB atau Bb = 3/4 untuk fenotipe dominan.', speech:'Persilangan A kecil a dengan A kecil a menghasilkan empat kemungkinan yang sama peluangnya: A A, A kecil a, A kecil a, dan kecil a kecil a. Peluang kecil a kecil a adalah satu per empat. Dengan cara serupa, peluang fenotipe dominan pada gen B adalah tiga per empat jika dominansinya penuh.' },
      { general:[2], quick:[0], how:'Gabungkan peluang kedua gen setelah memeriksa independensinya.', why:'Dengan asortasi bebas, P(aa dan B_) = 1/4 × 3/4 = 3/16.', speech:'Jika kedua gen berasortasi bebas, kejadian yang diminta independen. Kalikan peluang kecil a kecil a, satu per empat, dengan peluang fenotipe dominan B, tiga per empat. Hasilnya tiga per enam belas.' },
    ],
  },
};
module.exports = { detailedTemplate, materialDetails };
