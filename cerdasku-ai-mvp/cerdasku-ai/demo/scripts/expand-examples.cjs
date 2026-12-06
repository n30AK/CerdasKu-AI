'use strict';

// Reproducible, original practice variants. Never synthesise an exam year or claim
// that these are official questions. The checked-in JSON is the source of truth.
const fs = require('node:fs');
const path = require('node:path');
const { preserveReview } = require('./review-preservation.cjs');
const { detailedTemplate, materialDetails } = require('./detailed-explanations.cjs');
const { templateComparison, curatedComparison, rootSquaresComparison } = require('./comparison-explanations.cjs');
const file = path.resolve(__dirname, '../../content/exam-bank.json');
const catalog = JSON.parse(fs.readFileSync(file, 'utf8'));
const generated = [];
const source = { kind: 'original', exam: null, year: null, name: 'Contoh orisinal CerdasKu AI', url: null, license: null, rights: null, review: 'draft' };

function add(collection, grade, template, subject, topic, build) {
  for (let n = 1; n <= 6; n++) {
    const { prompt, value, general, quick, quickCondition } = build(n);
    if (template === 'ptn-root-squares' && (general.length !== 2 || quick.length !== 1)) {
      throw new Error(`${template}: review the detailed derivation after changing steps`);
    }
    const detailed = detailedTemplate(template, n, general, quick);
    const comparison = template === 'ptn-root-squares'
      ? rootSquaresComparison(n, n + 1)
      : detailed?.comparison || templateComparison(template, general, quick);
    if (!Number.isSafeInteger(value)) throw new Error(`${template}: expected an integer answer`);
    // Rotate plausible neighbouring numeric distractors so the key is not fixed.
    const candidates = [value, value - 1, value + 1, value + 2];
    const rotation = (n + [...template].reduce((sum, c) => sum + c.charCodeAt(0), 0)) % candidates.length;
    const choices = candidates.slice(rotation).concat(candidates.slice(0, rotation));
    generated.push({
      id: `latihan-${collection}-${grade ? grade.toLowerCase() + '-' : ''}${template}-${n}`,
      collection, ...(grade ? { grade } : {}), subject, topic, prompt,
      options: choices.map(String), answer: String.fromCharCode(65 + choices.indexOf(value)),
      general, quick, quickCondition, ...(comparison ? { comparison } : {}),
      ...(detailed ? { comparisonDepth: detailed.comparisonDepth, conditionSpeech: detailed.conditionSpeech } : {}),
      ...(template === 'ptn-root-squares' ? {
        comparisonDepth: 'detailed',
        conditionSpeech: 'Untuk persamaan kuadrat, koefisien utama a harus tidak nol. Gunakan tanda negatif b pada rumus jumlah akar dan c pada rumus hasil kali. Akar pada contoh ini real.',
      } : {}), source: { ...source },
      generation: { set: 'original-variants-v1', template, variant: n },
    });
  }
}

// Kelas X — 13 konsep, 6 variasi angka untuk setiap konsep.
add('sma', 'X', 'x-linear', 'Matematika', 'Persamaan linear', n => {
  const a=n+1, b=2, x=n+2, c=a*x+b;
  return { prompt:`Jika ${a}x + ${b} = ${c}, nilai x adalah …`, value:x,
    general:[`Kurangi kedua ruas dengan ${b}: ${a}x = ${c-b}.`, `Bagi kedua ruas dengan ${a}: x = ${x}.`],
    quick:[`Gunakan x = (c − b)/a: (${c} − ${b})/${a} = ${x}.`], quickCondition:'Koefisien x tidak boleh nol; operasi yang sama harus dilakukan pada kedua ruas.' };
});
add('sma', 'X', 'x-arithmetic', 'Matematika', 'Barisan aritmetika', n => {
  const a=n+1, d=3, value=a+5*d;
  return { prompt:`Suku pertama barisan aritmetika adalah ${a} dan bedanya ${d}. Berapa suku keenam?`, value,
    general:[`Tambahkan beda lima kali setelah suku pertama: ${a} + 5 × ${d}.`, `Suku keenam = ${value}.`],
    quick:[`U₆ = a + (6 − 1)d = ${a} + 5 × ${d} = ${value}.`], quickCondition:'Rumus ini berlaku untuk barisan dengan beda tetap; suku pertama memiliki indeks 1.' };
});
add('sma', 'X', 'x-system', 'Matematika', 'Sistem persamaan linear', n => {
  const x=n+2,y=n+1,s=x+y,d=x-y;
  return { prompt:`Diketahui x + y = ${s} dan x − y = ${d}. Nilai x adalah …`, value:x,
    general:[`Jumlahkan kedua persamaan sehingga 2x = ${s+d}.`, `Bagi dua: x = ${x}.`],
    quick:[`x = (jumlah + selisih)/2 = (${s} + ${d})/2 = ${x}.`], quickCondition:'Bentuk singkat ini hanya langsung berlaku pada pasangan x + y dan x − y.' };
});
add('sma', 'X', 'x-speed', 'Fisika', 'Gerak lurus beraturan', n => {
  const v=n+4, t=6, s=v*t;
  return { prompt:`Mobil bergerak lurus dengan kelajuan tetap dan menempuh ${s} m dalam ${t} s. Kelajuannya dalam m/s adalah …`, value:v,
    general:[`Pada kelajuan tetap, jarak s = v × t.`, `v = s/t = ${s}/${t} = ${v} m/s.`],
    quick:[`Bagi jarak dengan waktu: ${s}/${t} = ${v} m/s.`], quickCondition:'Rumus jarak/waktu menghasilkan kelajuan rata-rata; pada soal kelajuan diasumsikan tetap.' };
});
add('sma', 'X', 'x-newton', 'Fisika', 'Hukum II Newton', n => {
  const m=n+1,a=n+2,value=m*a;
  return { prompt:`Benda bermassa ${m} kg mengalami percepatan ${a} m/s². Besar resultan gaya dalam N adalah …`, value,
    general:[`Hukum II Newton menyatakan resultan gaya ΣF = ma.`, `ΣF = ${m} × ${a} = ${value} N.`],
    quick:[`Kalikan massa dan percepatan: ${m} × ${a} = ${value} N.`], quickCondition:'Yang dihitung adalah resultan semua gaya, bukan otomatis salah satu gaya penyusunnya.' };
});
add('sma', 'X', 'x-kinetic', 'Fisika', 'Energi kinetik', n => {
  const m=2*n,v=4,value=16*n;
  return { prompt:`Benda bermassa ${m} kg bergerak ${v} m/s. Energi kinetiknya dalam J adalah …`, value,
    general:[`Gunakan Eₖ = ½mv².`, `Eₖ = ½ × ${m} × ${v}² = ${value} J.`],
    quick:[`Karena ½ × ${m} = ${n}, hitung ${n} × 16 = ${value} J.`], quickCondition:'Massa dalam kg, kelajuan dalam m/s, dan energi yang diminta adalah energi kinetik translasi.' };
});
add('sma', 'X', 'x-moles', 'Kimia', 'Konsep mol', n => {
  const mass=40*n;
  return { prompt:`Sampel zat murni bermassa ${mass} g memiliki massa molar 40 g/mol. Jumlah zatnya dalam mol adalah …`, value:n,
    general:[`Hubungan massa dengan jumlah zat adalah n = m/M.`, `n = ${mass}/40 = ${n} mol.`],
    quick:[`Bagi massa dengan 40: ${mass}/40 = ${n} mol.`], quickCondition:'Massa molar yang dipakai harus sesuai dengan zat murni yang dimaksud.' };
});
add('sma', 'X', 'x-neutrons', 'Kimia', 'Struktur atom', n => {
  const z=n+6,a=2*z;
  return { prompt:`Suatu atom netral memiliki nomor atom ${z} dan nomor massa ${a}. Jumlah neutronnya adalah …`, value:z,
    general:[`Nomor massa = jumlah proton + jumlah neutron; nomor atom adalah jumlah proton.`, `Jumlah neutron = ${a} − ${z} = ${z}.`],
    quick:[`Neutron = A − Z = ${a} − ${z} = ${z}.`], quickCondition:'Nomor massa merupakan jumlah proton dan neutron; muatan atom tidak mengubah jumlah neutron.' };
});
add('sma', 'X', 'x-molarity', 'Kimia', 'Konsentrasi larutan', n => {
  const mol=2*n;
  return { prompt:`Larutan mengandung ${mol} mol zat terlarut dalam volume akhir 2 L. Molaritasnya dalam mol/L adalah …`, value:n,
    general:[`Molaritas M = jumlah mol zat terlarut/volume larutan dalam liter.`, `M = ${mol}/2 = ${n} mol/L.`],
    quick:[`Bagi mol dengan volume akhir: ${mol}/2 = ${n} mol/L.`], quickCondition:'Gunakan volume akhir larutan, bukan volume pelarut yang ditambahkan.' };
});
add('sma', 'X', 'x-microscope', 'Biologi', 'Mikroskop', n => {
  const obj=10*n,value=100*n;
  return { prompt:`Mikroskop menggunakan lensa okuler 10× dan objektif ${obj}×. Perbesaran totalnya adalah … kali.`, value,
    general:[`Perbesaran total adalah hasil kali perbesaran okuler dan objektif.`, `10 × ${obj} = ${value} kali.`],
    quick:[`Tambahkan satu nol pada ${obj}: 10 × ${obj} = ${value} kali.`], quickCondition:'Ini perbesaran optik total, bukan ukuran objek sebenarnya atau daya pisah mikroskop.' };
});
add('sma', 'X', 'x-population', 'Biologi', 'Dinamika populasi', n => {
  const start=100+10*n,birth=2*n,death=n,value=start+n+2;
  return { prompt:`Populasi awal ${start} individu. Terjadi ${birth} kelahiran, ${death} kematian, 5 imigrasi, dan 3 emigrasi. Populasi akhir adalah … individu.`, value,
    general:[`Tambahkan kelahiran dan imigrasi, kurangi kematian dan emigrasi.`, `${start} + ${birth} + 5 − ${death} − 3 = ${value} individu.`],
    quick:[`Perubahan bersih ${birth} − ${death} + 5 − 3 = ${n+2}; ${start} + ${n+2} = ${value} individu.`], quickCondition:'Keempat kejadian dihitung sekali dalam periode yang sama; tidak ada perubahan lain.' };
});
add('sma', 'X', 'x-binary', 'Informatika', 'Representasi bilangan biner', n => {
  const power=2**n,value=n+1;
  return { prompt:`Berapa banyak digit dalam representasi biner tanpa nol di depan untuk bilangan desimal ${power}?`, value,
    general:[`${power} = 2^${n}; representasinya adalah 1 diikuti ${n} nol.`, `Jumlah digit = ${value}.`],
    quick:[`Untuk 2^k, jumlah digit biner = k + 1, sehingga ${n} + 1 = ${value}.`], quickCondition:'Aturan k + 1 ini khusus untuk bilangan berbentuk 2^k dengan k bilangan bulat tak negatif.' };
});
add('sma', 'X', 'x-map', 'Geografi', 'Skala peta', n => {
  return { prompt:`Jarak dua tempat pada peta berskala 1 : 100.000 adalah ${n} cm. Jarak sebenarnya dalam km adalah …`, value:n,
    general:[`Kalikan jarak pada peta dengan penyebut skala: ${n} × 100.000 cm.`, `Karena 100.000 cm = 1 km, jarak = ${n} km.`],
    quick:[`Pada skala ini 1 cm mewakili 1 km, jadi ${n} cm = ${n} km.`], quickCondition:'Hanya langsung berlaku untuk skala 1 : 100.000 dan jarak peta dalam sentimeter.' };
});

// Kelas XI.
add('sma', 'XI', 'xi-composition', 'Matematika', 'Komposisi fungsi', n => {
  const value=2*(4+n)+3;
  return { prompt:`Diketahui f(x) = 2x + 3 dan g(x) = x + ${n}. Nilai f(g(4)) adalah …`, value,
    general:[`Hitung fungsi dalam: g(4) = 4 + ${n} = ${4+n}.`, `Masukkan ke f: f(${4+n}) = 2 × ${4+n} + 3 = ${value}.`],
    quick:[`f(g(4)) = 2(4 + ${n}) + 3 = ${value}.`], quickCondition:'Urutan komposisi penting: kerjakan g terlebih dahulu, lalu f.' };
});
add('sma', 'XI', 'xi-geometric', 'Matematika', 'Barisan geometri', n => {
  const value=16*n;
  return { prompt:`Barisan geometri memiliki suku pertama ${n} dan rasio 2. Suku kelimanya adalah …`, value,
    general:[`Dari suku pertama ke kelima terdapat empat perkalian dengan rasio.`, `U₅ = ${n} × 2⁴ = ${value}.`],
    quick:[`Kalikan suku pertama dengan 16: ${n} × 16 = ${value}.`], quickCondition:'Rasio harus tetap dan indeks suku pertama adalah 1.' };
});
add('sma', 'XI', 'xi-circle', 'Matematika', 'Lingkaran', n => {
  const r=7*n,value=44*n;
  return { prompt:`Jari-jari sebuah lingkaran ${r} cm. Gunakan π = 22/7. Keliling lingkaran dalam cm adalah …`, value,
    general:[`Keliling lingkaran K = 2πr.`, `K = 2 × 22/7 × ${r} = ${value} cm.`],
    quick:[`r/7 = ${n}, sehingga K = 44 × ${n} = ${value} cm.`], quickCondition:'Hasil ini memakai pendekatan π = 22/7 yang ditetapkan pada soal.' };
});
add('sma', 'XI', 'xi-torque', 'Fisika', 'Momen gaya', n => {
  const f=5*n,value=10*n;
  return { prompt:`Gaya ${f} N bekerja tegak lurus pada lengan gaya sepanjang 2 m. Besar momen gaya dalam N m adalah …`, value,
    general:[`Momen gaya τ = rF sin θ, dengan θ = 90° sehingga sin θ = 1.`, `τ = 2 × ${f} = ${value} N m.`],
    quick:[`Karena gaya tegak lurus, τ = rF = 2 × ${f} = ${value} N m.`], quickCondition:'Perkalian rF tanpa faktor sinus hanya berlaku jika gaya tegak lurus lengan gaya.' };
});
add('sma', 'XI', 'xi-hydrostatic', 'Fisika', 'Tekanan hidrostatis', n => {
  const value=10*n;
  return { prompt:`Air bermassa jenis 1.000 kg/m³ dan g = 10 m/s². Tekanan hidrostatis pada kedalaman ${n} m, tidak termasuk tekanan atmosfer, dalam kPa adalah …`, value,
    general:[`Tekanan hidrostatis p = ρgh = 1.000 × 10 × ${n} Pa.`, `Ubah Pa ke kPa: p = ${value} kPa.`],
    quick:[`Setiap meter air menambah 10 kPa untuk g = 10; ${n} × 10 = ${value} kPa.`], quickCondition:'Ini tekanan akibat kolom air saja; tekanan atmosfer belum ditambahkan.' };
});
add('sma', 'XI', 'xi-heat', 'Fisika', 'Kalor', n => {
  const value=10*n;
  return { prompt:`Benda bermassa ${n} kg dengan kalor jenis konstan 1.000 J/(kg °C) naik suhu 10 °C tanpa perubahan wujud atau kehilangan kalor. Kalor yang diserap dalam kJ adalah …`, value,
    general:[`Gunakan Q = mcΔT = ${n} × 1.000 × 10 J.`, `Bagi dengan 1.000 untuk mengubah ke kJ: Q = ${value} kJ.`],
    quick:[`Karena kalor jenisnya 1 kJ/(kg °C), Q = ${n} × 1 × 10 = ${value} kJ.`], quickCondition:'Tidak terjadi perubahan wujud atau kehilangan kalor dan kalor jenis dianggap konstan.' };
});
add('sma', 'XI', 'xi-hess', 'Kimia', 'Hukum Hess', n => {
  const a=-10*n,b=-20,value=a+b;
  return { prompt:`Dua tahap reaksi jika dijumlahkan menghasilkan reaksi target. ΔH tahap pertama ${a} kJ dan tahap kedua ${b} kJ. ΔH reaksi target dalam kJ adalah …`, value,
    general:[`Menurut Hukum Hess, jumlahkan ΔH untuk tahap-tahap yang ditulis searah dan dengan koefisien sesuai.`, `ΔH = (${a}) + (${b}) = ${value} kJ.`],
    quick:[`Kedua tahap melepas kalor, jadi jumlahkan nilainya: ${a} − 20 = ${value} kJ.`], quickCondition:'Tahap reaksi sudah searah dan koefisiennya sesuai; membalik reaksi membalik tanda ΔH.' };
});
add('sma', 'XI', 'xi-gas', 'Kimia', 'Hukum gas ideal', n => {
  const value=2*n;
  return { prompt:`Gas ideal mula-mula bervolume ${n} L pada 300 K. Pada tekanan dan jumlah mol tetap, suhu dinaikkan menjadi 600 K. Volume akhir dalam L adalah …`, value,
    general:[`Pada tekanan tetap, V₁/T₁ = V₂/T₂.`, `V₂ = ${n} × 600/300 = ${value} L.`],
    quick:[`Suhu mutlak menjadi dua kali lipat, maka volume juga dua kali: 2 × ${n} = ${value} L.`], quickCondition:'Gunakan suhu Kelvin dan anggap tekanan serta jumlah mol tetap.' };
});
add('sma', 'XI', 'xi-dilution', 'Kimia', 'Pengenceran larutan', n => {
  const v=10*n,value=2*v;
  return { prompt:`Sebanyak ${v} mL larutan 2 mol/L diencerkan menjadi 1 mol/L. Volume akhir larutan dalam mL adalah …`, value,
    general:[`Mol zat terlarut tetap, sehingga M₁V₁ = M₂V₂.`, `V₂ = 2 × ${v}/1 = ${value} mL.`],
    quick:[`Konsentrasi menjadi setengah, maka volume akhir menjadi dua kali: 2 × ${v} = ${value} mL.`], quickCondition:'Tidak ada zat terlarut yang hilang; yang ditanya volume akhir, bukan volume air tambahan.' };
});
add('sma', 'XI', 'xi-meiosis', 'Biologi', 'Pembelahan meiosis', n => {
  const diploid=12*n,value=6*n;
  return { prompt:`Suatu spesies memiliki 2n = ${diploid} kromosom. Berapa jumlah kromosom dalam gamet haploid normalnya?`, value,
    general:[`Gamet haploid memiliki setengah jumlah kromosom sel diploid.`, `n = ${diploid}/2 = ${value} kromosom.`],
    quick:[`Bagi jumlah diploid dengan 2: ${diploid}/2 = ${value}.`], quickCondition:'Diasumsikan meiosis berlangsung normal tanpa gagal berpisah kromosom.' };
});
add('sma', 'XI', 'xi-photosynthesis', 'Biologi', 'Fotosintesis', n => {
  const co2=6*n;
  return { prompt:`Menurut persamaan fotosintesis 6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂, ${co2} mol CO₂ habis bereaksi. Glukosa terbentuk dalam mol adalah …`, value:n,
    general:[`Perbandingan koefisien CO₂ : glukosa adalah 6 : 1.`, `${co2} mol CO₂ menghasilkan ${co2}/6 = ${n} mol glukosa.`],
    quick:[`Bagi mol CO₂ dengan 6: ${co2}/6 = ${n} mol.`], quickCondition:'Air dan energi cahaya cukup, dan konversi sesuai persamaan ideal yang diberikan.' };
});
add('sma', 'XI', 'xi-break-even', 'Ekonomi', 'Titik impas', n => {
  const fixed=100*n,value=10*n;
  return { prompt:`Biaya tetap ${fixed} ribu rupiah, harga jual 30 ribu dan biaya variabel 20 ribu rupiah per unit. Titik impas dalam unit adalah …`, value,
    general:[`Margin kontribusi per unit = 30 − 20 = 10 ribu rupiah.`, `Titik impas = biaya tetap/margin = ${fixed}/10 = ${value} unit.`],
    quick:[`Setiap unit menutup 10 ribu biaya tetap: ${fixed}/10 = ${value} unit.`], quickCondition:'Harga dan biaya per unit tetap, semua unit terjual, serta margin kontribusi positif.' };
});
add('sma', 'XI', 'xi-ph', 'Kimia', 'Asam kuat dan pH', n => {
  return { prompt:`Larutan asam kuat monoprotik terionisasi sempurna dengan konsentrasi 10^−${n} mol/L. Abaikan ionisasi air. pH-nya adalah …`, value:n,
    general:[`Untuk asam kuat monoprotik ini, [H⁺] = 10^−${n} mol/L.`, `pH = −log₁₀[H⁺] = ${n}.`],
    quick:[`pH dari 10^−${n} mol/L adalah ${n}.`], quickCondition:'Asam terionisasi sempurna dan kontribusi ionisasi air diabaikan sesuai asumsi soal.' };
});

// Kelas XII.
add('sma', 'XII', 'xii-derivative', 'Matematika', 'Turunan fungsi', n => {
  const value=4*n+3;
  return { prompt:`Jika f(x) = ${n}x² + 3x, nilai f′(2) adalah …`, value,
    general:[`Turunkan setiap suku: f′(x) = ${2*n}x + 3.`, `Substitusi x = 2: f′(2) = ${2*n} × 2 + 3 = ${value}.`],
    quick:[`Turunan ax² + bx pada x = 2 adalah 4a + b; 4 × ${n} + 3 = ${value}.`], quickCondition:'Turunkan fungsi sebelum memasukkan nilai x; aturan ini untuk polinom yang diberikan.' };
});
add('sma', 'XII', 'xii-integral', 'Matematika', 'Integral tentu', n => {
  const value=2*n+4;
  return { prompt:`Nilai integral tentu ∫₀² (${n}x + 2) dx adalah …`, value,
    general:[`Antiturunannya adalah (${n}/2)x² + 2x.`, `Nilai pada batas atas dikurangi batas bawah: 2 × ${n} + 4 = ${value}.`],
    quick:[`Luas trapesium di bawah garis pada 0 ≤ x ≤ 2 adalah ((2 + ${2*n+2})/2) × 2 = ${value}.`], quickCondition:'Cara luas trapesium langsung dipakai karena fungsi positif pada interval ini.' };
});
add('sma', 'XII', 'xii-permutation', 'Matematika', 'Permutasi', n => {
  const size=n+3; let value=1; for(let i=2;i<=size;i++) value*=i;
  return { prompt:`Sebanyak ${size} siswa berbeda duduk berderet pada ${size} kursi berbeda. Banyak susunan yang mungkin adalah …`, value,
    general:[`Ada ${size} pilihan untuk kursi pertama, lalu satu pilihan lebih sedikit pada setiap kursi berikutnya.`, `Banyak susunan = ${size}! = ${value}.`],
    quick:[`Semua objek berbeda dan disusun seluruhnya: ${size}! = ${value}.`], quickCondition:'Semua siswa dan kursi dibedakan; posisi memengaruhi susunan.' };
});
add('sma', 'XII', 'xii-coin', 'Matematika', 'Peluang kejadian independen', n => {
  const value=2**n;
  return { prompt:`Koin seimbang dilempar ${n} kali secara independen. Peluang semuanya gambar adalah 1/k. Nilai k adalah …`, value,
    general:[`Peluang gambar pada setiap lemparan adalah 1/2.`, `Kalikan ${n} peluang independen: (1/2)^${n} = 1/${value}, jadi k = ${value}.`],
    quick:[`Penyebutnya 2^${n} = ${value}.`], quickCondition:'Lemparan independen dan koin seimbang; yang diminta penyebut k, bukan peluang dalam persen.' };
});
add('sma', 'XII', 'xii-ohm', 'Fisika', 'Hukum Ohm', n => {
  const r=n+2,value=2*r;
  return { prompt:`Hambatan ${r} Ω dialiri arus 2 A. Tegangan di ujung hambatan dalam V adalah …`, value,
    general:[`Hukum Ohm untuk hambatan ohmik adalah V = IR.`, `V = 2 × ${r} = ${value} V.`],
    quick:[`Dua ampere melalui ${r} ohm menghasilkan 2 × ${r} = ${value} V.`], quickCondition:'Hambatan dianggap ohmik pada kondisi yang diberikan.' };
});
add('sma', 'XII', 'xii-parallel', 'Fisika', 'Rangkaian paralel', n => {
  const r=2*n;
  return { prompt:`Dua hambatan identik masing-masing ${r} Ω dipasang paralel. Hambatan penggantinya dalam Ω adalah …`, value:n,
    general:[`Untuk dua hambatan paralel, 1/Rₑ = 1/R₁ + 1/R₂.`, `1/Rₑ = 2/${r}, sehingga Rₑ = ${n} Ω.`],
    quick:[`Dua hambatan sama yang paralel memiliki hambatan setengahnya: ${r}/2 = ${n} Ω.`], quickCondition:'R/2 hanya untuk dua hambatan yang nilainya sama dan terhubung paralel.' };
});
add('sma', 'XII', 'xii-half-life', 'Fisika', 'Peluruhan radioaktif', n => {
  const initial=64*n,value=8*n;
  return { prompt:`Massa isotop radioaktif awal adalah ${initial} g. Setelah tepat tiga waktu paruh, massa isotop awal yang belum meluruh dalam g adalah …`, value,
    general:[`Setiap waktu paruh mengurangi massa isotop yang belum meluruh menjadi setengahnya.`, `Massa akhir = ${initial} × (1/2)³ = ${value} g.`],
    quick:[`Tiga waktu paruh berarti bagi delapan: ${initial}/8 = ${value} g.`], quickCondition:'Massa yang ditanyakan adalah isotop awal yang tersisa dan waktu paruh dianggap tetap.' };
});
add('sma', 'XII', 'xii-electrons', 'Kimia', 'Reaksi redoks', n => {
  const value=2*n;
  return { prompt:`Pada reduksi Zn²⁺ + 2e⁻ → Zn, berapa mol elektron yang diperlukan untuk mereduksi ${n} mol Zn²⁺?`, value,
    general:[`Satu mol Zn²⁺ membutuhkan dua mol elektron sesuai koefisien reaksi.`, `Elektron yang diperlukan = ${n} × 2 = ${value} mol.`],
    quick:[`Kalikan mol ion dengan 2: ${n} × 2 = ${value} mol elektron.`], quickCondition:'Semua Zn²⁺ yang disebut mengalami reaksi tersebut tanpa reaksi samping.' };
});
add('sma', 'XII', 'xii-yield', 'Kimia', 'Rendemen reaksi', n => {
  const theory=5*n,value=4*n;
  return { prompt:`Massa produk teoritis ${theory} g dan rendemen reaksi 80%. Massa produk aktual dalam g adalah …`, value,
    general:[`Rendemen = massa aktual/massa teoritis × 100%.`, `Massa aktual = 0,8 × ${theory} = ${value} g.`],
    quick:[`80% = 4/5, jadi (4/5) × ${theory} = ${value} g.`], quickCondition:'Rendemen 80% dihitung terhadap massa produk teoritis yang sama.' };
});
add('sma', 'XII', 'xii-boiling', 'Kimia', 'Sifat koligatif larutan', n => {
  const molality=2*n;
  return { prompt:`Larutan nonelektrolit ideal bermolalitas ${molality} mol/kg memiliki Kb pelarut 0,5 °C kg/mol. Kenaikan titik didihnya dalam °C adalah …`, value:n,
    general:[`Untuk nonelektrolit ideal, ΔTᵦ = Kᵦm.`, `ΔTᵦ = 0,5 × ${molality} = ${n} °C.`],
    quick:[`Setengah dari ${molality} adalah ${n} °C.`], quickCondition:'Larutan ideal dan zat terlarut nonelektrolit; nilai yang diminta adalah kenaikan, bukan titik didih akhir.' };
});
add('sma', 'XII', 'xii-genetics', 'Biologi', 'Peluang genetika Mendel', n => {
  const children=4*n;
  return { prompt:`Pada persilangan Aa × Aa, peluang genotipe aa adalah 1/4. Dari ${children} keturunan, nilai harapan jumlah aa adalah …`, value:n,
    general:[`Nilai harapan banyak individu = jumlah keturunan × peluang setiap individu aa.`, `${children} × 1/4 = ${n} individu.`],
    quick:[`Ambil seperempat dari ${children}: ${children}/4 = ${n}.`], quickCondition:'Ini nilai harapan, bukan jaminan jumlah tepat pada setiap kelompok keturunan.' };
});
add('sma', 'XII', 'xii-codon', 'Biologi', 'Kode genetik', n => {
  const bases=3*n;
  return { prompt:`Suatu bagian mRNA memiliki ${bases} nukleotida dalam kodon lengkap tanpa kodon stop. Jika setiap kodon menyandi satu asam amino, jumlah asam aminonya adalah …`, value:n,
    general:[`Satu kodon terdiri dari tiga nukleotida.`, `Jumlah kodon pengode = ${bases}/3 = ${n}, sehingga ada ${n} asam amino.`],
    quick:[`Bagi jumlah nukleotida dengan 3: ${bases}/3 = ${n}.`], quickCondition:'Bagian dimulai pada kerangka baca yang benar dan tidak mengandung kodon stop, sesuai soal.' };
});
add('sma', 'XII', 'xii-interest', 'Ekonomi', 'Bunga tunggal', n => {
  const principal=100*n,value=110*n;
  return { prompt:`Modal ${principal} ribu rupiah memperoleh bunga tunggal 10% selama satu tahun tanpa biaya. Jumlah akhir dalam ribu rupiah adalah …`, value,
    general:[`Bunga satu tahun = 10% × ${principal} = ${10*n} ribu rupiah.`, `Jumlah akhir = ${principal} + ${10*n} = ${value} ribu rupiah.`],
    quick:[`Kalikan modal dengan 1,1: 1,1 × ${principal} = ${value} ribu rupiah.`], quickCondition:'Suku bunga berlaku setahun, tidak ada biaya, dan bunga tidak dimajemukkan dalam periode itu.' };
});

// Contoh persiapan PTN; tidak mengklaim tahun/ujian resmi.
add('ptn', null, 'ptn-sum', 'Matematika', 'Jumlah deret bilangan', n => {
  const size=n+5,value=size*(size+1)/2;
  return { prompt:`Jumlah bilangan bulat dari 1 sampai ${size} adalah …`, value,
    general:[`Tulis jumlah dua kali, sekali dari 1 ke ${size} dan sekali dalam urutan terbalik. Setiap pasangan berjumlah ${size+1}.`, `Maka 2S = ${size} × ${size+1}, sehingga S = ${value}.`],
    quick:[`Sₙ = n(n + 1)/2 = ${size} × ${size+1}/2 = ${value}.`], quickCondition:'Deret mencakup setiap bilangan bulat dari 1 sampai batas yang disebut.' };
});
add('ptn', null, 'ptn-log', 'Matematika', 'Logaritma', n => {
  const exponent=n+2,value=exponent;
  return { prompt:`Nilai log₂(2^${exponent}) adalah …`, value,
    general:[`Logaritma basis 2 menanyakan pangkat 2 yang menghasilkan 2^${exponent}.`, `Pangkat tersebut adalah ${value}.`],
    quick:[`Gunakan logₐ(aᵏ) = k: log₂(2^${exponent}) = ${value}.`], quickCondition:'Basis logaritma positif dan tidak sama dengan 1.' };
});
add('ptn', null, 'ptn-root-squares', 'Matematika', 'Akar persamaan kuadrat', n => {
  const a=n,b=n+1,s=a+b,p=a*b,value=a*a+b*b;
  return { prompt:`Akar x² − ${s}x + ${p} = 0 adalah x₁ dan x₂. Nilai x₁² + x₂² adalah …`, value,
    general:[`Faktorkan sebagai (x − ${a})(x − ${b}) = 0, sehingga akarnya ${a} dan ${b}.`, `x₁² + x₂² = ${a}² + ${b}² = ${value}.`],
    quick:[`Jumlah akar ${s} dan hasil kali ${p}; x₁² + x₂² = ${s}² − 2 × ${p} = ${value}.`], quickCondition:'Untuk ax² + bx + c = 0, a ≠ 0; gunakan tanda koefisien yang benar. Kedua akar pada contoh ini real.' };
});
add('ptn', null, 'ptn-combination', 'Matematika', 'Kombinasi', n => {
  const size=n+4,value=size*(size-1)/2;
  return { prompt:`Dari ${size} siswa berbeda dipilih dua orang sebagai tim tanpa jabatan. Banyak tim berbeda adalah …`, value,
    general:[`Jika urutan diperhitungkan ada ${size} × ${size-1} pilihan; setiap tim terhitung dua kali.`, `Banyak tim = ${size} × ${size-1}/2 = ${value}.`],
    quick:[`C(${size}, 2) = ${size} × ${size-1}/2 = ${value}.`], quickCondition:'Kedua posisi tidak dibedakan dan satu orang tidak bisa dipilih dua kali.' };
});
add('ptn', null, 'ptn-fall', 'Fisika', 'Gerak jatuh bebas', n => {
  const h=5*n*n;
  return { prompt:`Benda dijatuhkan dari keadaan diam dari ketinggian ${h} m. Abaikan hambatan udara, g = 10 m/s². Waktu jatuh dalam s adalah …`, value:n,
    general:[`Dari h = ½gt², diperoleh t² = 2h/g = 2 × ${h}/10 = ${n*n}.`, `Waktu bernilai positif, jadi t = ${n} s.`],
    quick:[`Dengan g = 10, h = 5t²; t = √(${h}/5) = ${n} s.`], quickCondition:'Benda mulai dari diam, g konstan, dan hambatan udara diabaikan.' };
});
add('ptn', null, 'ptn-parallel-current', 'Fisika', 'Arus rangkaian paralel', n => {
  const voltage=12*n,value=6*n;
  return { prompt:`Hambatan 6 Ω dan 3 Ω dipasang paralel pada sumber ideal ${voltage} V. Arus total dalam A adalah …`, value,
    general:[`Tegangan setiap cabang sama: I₁ = ${voltage}/6 = ${2*n} A dan I₂ = ${voltage}/3 = ${4*n} A.`, `Arus total = ${2*n} + ${4*n} = ${value} A.`],
    quick:[`Hambatan pengganti 6 Ω paralel 3 Ω adalah 2 Ω; I = ${voltage}/2 = ${value} A.`], quickCondition:'Kedua hambatan benar-benar paralel pada sumber tegangan ideal yang sama.' };
});
add('ptn', null, 'ptn-spring', 'Fisika', 'Energi potensial pegas', n => {
  const k=2*n,value=4*n;
  return { prompt:`Pegas ideal dengan konstanta ${k} N/m diregangkan 2 m dari panjang alami. Energi potensial elastis dalam J adalah …`, value,
    general:[`Energi pegas E = ½kx².`, `E = ½ × ${k} × 2² = ${value} J.`],
    quick:[`Untuk x = 2 m, E = 2k = 2 × ${k} = ${value} J.`], quickCondition:'Pegas dianggap ideal dan panjang regangan diukur dari panjang alami.' };
});
add('ptn', null, 'ptn-hydrogen', 'Kimia', 'Stoikiometri reaksi', n => {
  const h=2*n;
  return { prompt:`Reaksi 2 H₂ + O₂ → 2 H₂O berlangsung sempurna dengan O₂ berlebih. Jika ${h} mol H₂ habis, H₂O yang terbentuk dalam mol adalah …`, value:h,
    general:[`Koefisien H₂ : H₂O pada reaksi setara adalah 2 : 2.`, `Maka ${h} mol H₂ menghasilkan ${h} mol H₂O.`],
    quick:[`Perbandingan mol H₂ : H₂O = 1 : 1, jadi hasil = ${h} mol.`], quickCondition:'O₂ berlebih dan reaksi sempurna; jumlah dinyatakan dalam mol, bukan massa.' };
});
add('ptn', null, 'ptn-neutral', 'Kimia', 'Pereaksi pembatas netralisasi', n => {
  const acid=2*n;
  return { prompt:`Sebanyak ${acid} mmol HCl dicampur dengan ${n} mmol NaOH. Reaksi 1 : 1 berlangsung sempurna. Sisa HCl dalam mmol adalah …`, value:n,
    general:[`HCl + NaOH bereaksi dengan perbandingan mol 1 : 1; NaOH membatasi reaksi.`, `Sisa HCl = ${acid} − ${n} = ${n} mmol.`],
    quick:[`Kurangi mol asam dengan mol basa: ${acid} − ${n} = ${n} mmol.`], quickCondition:'Hanya menghitung jumlah zat tersisa setelah reaksi sempurna, bukan pH larutan.' };
});
add('ptn', null, 'ptn-testcross', 'Biologi', 'Persilangan dua gen', n => {
  const count=4*n;
  return { prompt:`Persilangan AaBb × aabb memiliki peluang genotipe Aabb sebesar 1/4. Dari ${count} keturunan, nilai harapan jumlah Aabb adalah …`, value:n,
    general:[`Aabb terjadi bila gamet Ab dari individu AaBb bertemu gamet ab, dengan peluang 1/4.`, `Nilai harapan = ${count} × 1/4 = ${n} individu.`],
    quick:[`Seperempat dari ${count} = ${n} individu.`], quickCondition:'Gen bersegregasi bebas dan individu AaBb menghasilkan empat jenis gamet sama peluang; ini nilai harapan.' };
});
add('ptn', null, 'ptn-profit', 'Ekonomi', 'Keuntungan usaha', n => {
  const q=n+10,value=8*q-40;
  return { prompt:`Penjualan ${q} unit: harga per unit 20 ribu rupiah, biaya variabel 12 ribu per unit, biaya tetap 40 ribu. Keuntungan dalam ribu rupiah adalah …`, value,
    general:[`Pendapatan = 20 × ${q}; biaya total = 12 × ${q} + 40 (ribu rupiah).`, `Keuntungan = (20 − 12) × ${q} − 40 = ${value} ribu rupiah.`],
    quick:[`Margin per unit 8 ribu, sehingga 8 × ${q} − 40 = ${value} ribu rupiah.`], quickCondition:'Semua unit terjual; harga dan biaya per unit konstan dan tidak ada biaya lain.' };
});
add('ptn', null, 'ptn-circle-permutation', 'Matematika', 'Permutasi melingkar', n => {
  const size=n+3; let value=1; for(let i=2;i<size;i++) value*=i;
  return { prompt:`${size} orang berbeda duduk mengelilingi meja bundar. Susunan yang hanya berbeda karena rotasi dianggap sama. Banyak susunannya adalah …`, value,
    general:[`Tetapkan satu orang untuk menghilangkan kesamaan akibat rotasi.`, `Susun ${size-1} orang lainnya: (${size} − 1)! = ${value}.`],
    quick:[`Permutasi melingkar = (${size} − 1)! = ${value}.`], quickCondition:'Rotasi dianggap sama, tetapi susunan cermin tidak dianggap sama.' };
});

// Persiapan OSN pengantar, mencakup sembilan bidang.
add('osn', null, 'osn-modular-cycle', 'Matematika', 'Siklus modulo', n => {
  const exponent=n+4, value=Number(2n**BigInt(exponent)%7n), rem=exponent%3;
  return { prompt:`Sisa pembagian 2^${exponent} oleh 7 adalah …`, value,
    general:[`Hitung berulang modulo 7: 2, 4, 1, lalu pola berulang karena 2³ ≡ 1 (mod 7).`, `${exponent} bersisa ${rem} saat dibagi 3; sisa 2^${exponent} modulo 7 = ${value}.`],
    quick:[`Reduksi pangkat modulo 3 karena 2³ ≡ 1 (mod 7); sisanya = ${value}.`], quickCondition:'Siklus ini khusus basis 2 modulo 7; periode harus dibuktikan untuk pasangan lain.' };
});
add('osn', null, 'osn-grid-paths', 'Matematika', 'Kombinatorika lintasan', n => {
  const total=n+2,value=total*(total-1)/2;
  return { prompt:`Dari titik (0,0) ke (${n},2), setiap langkah hanya boleh satu satuan ke kanan atau ke atas. Banyak lintasan terpendek adalah …`, value,
    general:[`Setiap lintasan terdiri dari ${n} langkah kanan dan 2 langkah atas, total ${total}.`, `Pilih 2 posisi untuk langkah atas: C(${total},2) = ${value}.`],
    quick:[`C(${n}+2,2) = ${total} × ${total-1}/2 = ${value}.`], quickCondition:'Langkah hanya ke kanan atau atas dan tidak ada titik atau sisi yang dilarang.' };
});
add('osn', null, 'osn-friction', 'Fisika', 'Usaha dan energi dengan gesekan', n => {
  const work=4*n,value=100-work;
  return { prompt:`Balok 2 kg bergerak 10 m/s di bidang datar kasar. Jika μₖ = 0,2 dan g = 10 m/s², energi kinetiknya setelah menempuh ${n} m dalam J adalah …`, value,
    general:[`Energi awal ½mv² = 100 J; gaya gesek μₖmg = 4 N.`, `Gesekan melakukan usaha −4 × ${n} = −${work} J, maka Eₖ akhir = 100 − ${work} = ${value} J.`],
    quick:[`Kurangi energi awal dengan 4 J per meter: 100 − 4 × ${n} = ${value} J.`], quickCondition:'Bidang datar, gesekan konstan, tidak ada gaya lain yang melakukan usaha, dan balok belum berhenti.' };
});
add('osn', null, 'osn-buffer', 'Kimia', 'Larutan penyangga', n => {
  const pka=n+3,value=pka+1;
  return { prompt:`Larutan penyangga ideal memiliki pKₐ = ${pka} dan rasio [A⁻]/[HA] = 10. Gunakan pH = pKₐ + log₁₀([A⁻]/[HA]). pH larutan adalah …`, value,
    general:[`Substitusi rasio ke persamaan yang diberikan: pH = ${pka} + log₁₀(10).`, `Karena log₁₀(10) = 1, pH = ${value}.`],
    quick:[`Rasio basa/asam 10 menambah 1 dari pKₐ: ${pka} + 1 = ${value}.`], quickCondition:'Pakai asumsi larutan penyangga ideal dan persamaan Henderson–Hasselbalch yang diberikan.' };
});
add('osn', null, 'osn-genetic-expectation', 'Biologi', 'Peluang dihibrid', n => {
  const count=16*n,value=3*n;
  return { prompt:`Pada persilangan AaBb × AaBb dengan gen bebas dan dominansi penuh, peluang fenotipe A_ bb adalah 3/16. Dari ${count} keturunan, nilai harapan jumlah A_ bb adalah …`, value,
    general:[`Peluang A_ = 3/4 dan bb = 1/4, sehingga peluang bersama = 3/16.`, `Nilai harapan = ${count} × 3/16 = ${value} individu.`],
    quick:[`Setiap 16 nilai harapan memberi 3 individu; ${count}/16 × 3 = ${value}.`], quickCondition:'Gen bersegregasi bebas; nilai harapan tidak menjamin jumlah tepat dalam sampel nyata.' };
});
add('osn', null, 'osn-binary-comparisons', 'Informatika', 'Pencarian biner', n => {
  const power=n+1,size=2**power-1;
  return { prompt:`Pencarian biner standar pada ${size} elemen berbeda yang terurut memeriksa satu elemen tengah pada setiap iterasi. Berapa jumlah maksimum pemeriksaan elemen untuk mencari elemen yang ada?`, value:power,
    general:[`Setiap pemeriksaan membagi ruang pencarian menjadi dua bagian.`, `Karena ${size} = 2^${power} − 1, tinggi pohon pencarian adalah ${power} pemeriksaan.`],
    quick:[`Untuk 2^k − 1 elemen, maksimum pemeriksaan elemen yang ada adalah k = ${power}.`], quickCondition:'Array terurut, pemilihan tengah standar, dan yang dihitung jumlah elemen yang diperiksa.' };
});
add('osn', null, 'osn-flux-distance', 'Astronomi', 'Fluks dan jarak', n => {
  const factor=n+1,value=factor*factor;
  return { prompt:`Dua bintang identik memancarkan cahaya isotropik dan memiliki jarak masing-masing d dan ${factor}d. Abaikan penyerapan cahaya. Fluks bintang yang lebih jauh adalah 1/k kali fluks yang dekat. Nilai k adalah …`, value,
    general:[`Untuk luminositas sama, fluks F berbanding terbalik dengan kuadrat jarak.`, `F jauh/F dekat = (d/${factor}d)² = 1/${value}; jadi k = ${value}.`],
    quick:[`Kuadratkan faktor jarak: k = ${factor}² = ${value}.`], quickCondition:'Luminositas intrinsik sama dan penyerapan cahaya diabaikan.' };
});
add('osn', null, 'osn-revenue', 'Ekonomi', 'Optimasi pendapatan', n => {
  const a=4*n+8,value=n+2;
  return { prompt:`Permintaan suatu barang mengikuti P = ${a} − 2Q. Untuk Q ≥ 0 dan P ≥ 0, pada Q berapa pendapatan total PQ maksimum?`, value,
    general:[`Pendapatan R(Q) = (${a} − 2Q)Q = ${a}Q − 2Q².`, `Titik puncak parabola berada di Q = ${a}/4 = ${value}.`],
    quick:[`Untuk P = a − bQ, pendapatan maksimum di Q = a/(2b); ${a}/4 = ${value}.`], quickCondition:'Yang dimaksimalkan adalah pendapatan, bukan laba; Q kontinu pada rentang permintaan yang diberikan.' };
});
add('osn', null, 'osn-map-distance', 'Geografi', 'Skala dan jarak peta', n => {
  const scale=100000*(n+1),value=2*(n+1);
  return { prompt:`Pada peta skala 1 : ${scale.toLocaleString('id-ID')}, jarak dua titik 2 cm. Jarak sesungguhnya dalam km adalah …`, value,
    general:[`Jarak sebenarnya = 2 × ${scale.toLocaleString('id-ID')} cm.`, `Konversi 100.000 cm per km menghasilkan ${value} km.`],
    quick:[`Setiap 1 cm mewakili ${n+1} km, maka 2 × ${n+1} = ${value} km.`], quickCondition:'Skala seragam dan jarak yang diukur adalah jarak lurus pada peta.' };
});
add('osn', null, 'osn-seismic', 'Kebumian', 'Gelombang gempa P dan S', n => {
  const dt=n+1,value=6*dt;
  return { prompt:`Gelombang P dan S dilepaskan bersamaan dari gempa yang sama dan menempuh jarak sama, dengan laju tetap 6 km/s dan 3 km/s. Selisih waktu tiba S − P adalah ${dt} s. Jarak sumber dalam km adalah …`, value,
    general:[`tₛ − tₚ = d/3 − d/6 = d/6.`, `Maka d = 6 × ${dt} = ${value} km.`],
    quick:[`Untuk pasangan laju ini, d = 6Δt = 6 × ${dt} = ${value} km.`], quickCondition:'Laju dianggap konstan dan kedua gelombang menempuh lintasan dengan jarak sama.' };
});
add('osn', null, 'osn-hardy-weinberg', 'Biologi', 'Kesetimbangan Hardy–Weinberg', n => {
  const value=100*n*n;
  return { prompt:`Dalam populasi ideal berkesetimbangan Hardy–Weinberg, frekuensi alel resesif q = ${n}/10. Dari 10.000 individu, nilai harapan jumlah homozigot resesif adalah …`, value,
    general:[`Frekuensi homozigot resesif adalah q² = (${n}/10)² = ${n*n}/100.`, `Nilai harapan = 10.000 × ${n*n}/100 = ${value} individu.`],
    quick:[`10.000 × (${n}/10)² = 100 × ${n*n} = ${value}.`], quickCondition:'Asumsi kesetimbangan Hardy–Weinberg berlaku; hasil adalah nilai harapan, bukan jumlah pasti.' };
});
add('osn', null, 'osn-positive-solutions', 'Matematika', 'Persamaan diofantin', n => {
  const sum=n+4,value=sum-1;
  return { prompt:`Banyak pasangan terurut (x,y) dari bilangan bulat positif yang memenuhi x + y = ${sum} adalah …`, value,
    general:[`Pilih x dari 1 sampai ${sum-1}; untuk setiap x, y = ${sum} − x bernilai positif.`, `Ada ${value} pasangan berurutan.`],
    quick:[`Untuk jumlah S, pasangan positif berurutan berjumlah S − 1 = ${sum} − 1 = ${value}.`], quickCondition:'x dan y bilangan bulat positif, dan (x,y) dibedakan dari (y,x) jika berbeda.' };
});
add('osn', null, 'osn-limiting', 'Kimia', 'Pereaksi pembatas', n => {
  const h=2*(n+1), o=n, value=2*n;
  return { prompt:`Reaksi 2 H₂ + O₂ → 2 H₂O. Jika tersedia ${h} mol H₂ dan ${o} mol O₂ lalu reaksi berlangsung sempurna, jumlah maksimum H₂O dalam mol adalah …`, value,
    general:[`${o} mol O₂ memerlukan ${2*o} mol H₂, kurang dari ${h} mol yang tersedia, sehingga O₂ membatasi.`, `Perbandingan O₂ : H₂O = 1 : 2; air maksimum = 2 × ${o} = ${value} mol.`],
    quick:[`O₂ pembatas, jadi H₂O = 2 × ${o} = ${value} mol.`], quickCondition:'Reaksi setara, berlangsung sempurna, dan tidak ada reaksi samping.' };
});

const curated = require('./curated-examples.cjs');
for (const item of curated) {
  const comparison = curatedComparison(item);
  generated.push({ ...item, ...(comparison ? { comparison } : {}), source: { ...source }, generation: { set: 'original-curated-v1' } });
}
const previousById = new Map(catalog.questions.map(q => [q.id, q]));
const existing = catalog.questions.filter(q => !['original-variants-v1', 'original-curated-v1'].includes(q.generation?.set));
const ids = new Set(existing.map(q => q.id));
const checked = generated.map(q => {
  if (ids.has(q.id)) throw new Error(`Duplicate ID: ${q.id}`);
  ids.add(q.id);
  return preserveReview(q, previousById.get(q.id));
});
catalog.questions = existing.concat(checked);
// A previous human review survives only if all teaching content is unchanged.
catalog.materials = catalog.materials.map(item => {
  const detail = materialDetails[item.id];
  if (!detail) return item;
  const source = { ...item.source, review: 'draft' };
  delete source.reviewer; delete source.reviewedAt;
  return preserveReview({ ...item, source, ...detail, comparisonDepth: 'detailed' }, item);
});
const output = JSON.stringify(catalog, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (fs.readFileSync(file, 'utf8') !== output) {
    console.error('Generated example variants do not match exam-bank.json. Run npm run build:examples, then npm run build:catalog.');
    process.exitCode = 1;
  } else console.log(`Verified ${generated.length - curated.length} numeric variants and ${curated.length} individually written examples.`);
} else {
  fs.writeFileSync(file, output);
  console.log(`Updated ${generated.length - curated.length} numeric variants and ${curated.length} individually written examples.`);
}
