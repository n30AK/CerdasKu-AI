-- ============================================================
-- CerdasKu AI — Seed Data (data awal, konten demo)
-- Jalankan SETELAH schema.sql. Jalankan sekali pada project kosong.
-- ============================================================

insert into public.subjects (name, icon, color, sort_order) values
('Matematika', '🔢', '#4F46E5', 1),
('Fisika', '⚛️', '#0891B2', 2),
('Kimia', '🧪', '#059669', 3),
('Biologi', '🧬', '#65A30D', 4),
('Bahasa Indonesia', '📖', '#D97706', 5),
('Bahasa Inggris', '🌍', '#DC2626', 6),
('Sejarah', '🏛️', '#7C3AED', 7),
('Geografi', '🗺️', '#0D9488', 8);

insert into public.topics (subject_id, name, description, difficulty, sort_order)
select s.id, t.name, t.topic_description, t.diff, t.ord
from public.subjects s
cross join (values
  ('Aljabar & Persamaan', 'Persamaan linear, kuadrat, sistem persamaan', 2, 1),
  ('Trigonometri', 'Sudut istimewa, identitas, persamaan trigonometri', 3, 2),
  ('Geometri & Dimensi Tiga', 'Bangun ruang, jarak, sudut', 3, 3),
  ('Statistika & Peluang', 'Mean, median, modus, peluang', 2, 4),
  ('Kalkulus Dasar', 'Limit, turunan, integral dasar', 4, 5),
  ('Logika & Himpunan', 'Logika matematika, himpunan, relasi', 2, 6)
) as t(name, topic_description, diff, ord)
where s.name = 'Matematika';

insert into public.topics (subject_id, name, description, difficulty, sort_order)
select s.id, t.name, t.topic_description, t.diff, t.ord
from public.subjects s
cross join (values
  ('Mekanika', 'Gerak, gaya, energi, momentum', 3, 1),
  ('Listrik & Magnet', 'Rangkaian listrik, medan magnet', 3, 2),
  ('Optik', 'Cermin, lensa, alat optik', 2, 3),
  ('Termodinamika', 'Suhu, kalor, mesin kalor', 3, 4)
) as t(name, topic_description, diff, ord)
where s.name = 'Fisika';

insert into public.topics (subject_id, name, description, difficulty, sort_order)
select s.id, t.name, t.topic_description, t.diff, t.ord
from public.subjects s
cross join (values
  ('Stoikiometri', 'Mol, massa molar, persamaan reaksi', 3, 1),
  ('Kimia Organik Dasar', 'Hidrokarbon, gugus fungsi', 3, 2),
  ('Asam Basa & pH', 'Indikator, titrasi, pH', 2, 3)
) as t(name, topic_description, diff, ord)
where s.name = 'Kimia';

insert into public.topics (subject_id, name, description, difficulty, sort_order)
select s.id, t.name, t.topic_description, t.diff, t.ord
from public.subjects s
cross join (values
  ('Sel & Organel', 'Struktur sel, fungsi organel', 2, 1),
  ('Genetika & Pewarisan', 'Hukum Mendel, DNA, RNA', 4, 2),
  ('Ekosistem', 'Rantai makanan, bioma, interaksi', 2, 3)
) as t(name, topic_description, diff, ord)
where s.name = 'Biologi';

insert into public.tricks (topic_id, title, short_text, steps, common_pitfall)
select t.id, v.title, v.short_text, v.steps::jsonb, v.pitfall
from public.topics t
join (values
  ('Aljabar & Persamaan',
   'Trik: Akar Persamaan Kuadrat dari Jumlah dan Hasil Kali',
   'Untuk ax² + bx + c = 0, jumlah akar = -b/a dan hasil kali akar = c/a. Hubungan ini membantu memeriksa akar tanpa harus menghitungnya satu per satu.',
   '[{"teks":"Tulis a, b, c dari persamaan"}, {"teks":"Jumlah akar = -b/a"}, {"teks":"Hasil kali akar = c/a"}, {"teks":"Cek dengan substitusi cepat"}]',
   'Lupa tanda negatif pada jumlah akar (-b/a, bukan b/a).'),
  ('Aljabar & Persamaan',
   'Trik: Menguadratkan Bilangan yang Berakhiran 5',
   'Untuk menguadratkan bilangan dua digit yang berakhiran 5: kalikan angka puluhannya dengan angka itu ditambah 1, lalu tulis 25 di belakang. Contoh: 35² = 3×4 | 25 = 1225. Ini berlaku untuk kuadrat bilangan yang sama, bukan dua bilangan berbeda yang sama-sama berakhiran 5.',
   '[{"teks":"Pisahkan angka puluhan"}, {"teks":"Kalikan puluhan dengan puluhan+1"}, {"teks":"Tuliskan 25 di akhir"}, {"teks":"Contoh: 35² = 3×4=12 → 1225"}]',
   'Rumus ini untuk kuadrat bilangan yang sama, misalnya 35×35; bukan untuk 35×45.'),
  ('Statistika & Peluang',
   'Trik: Mean Data Berkelompok',
   'Gunakan titik tengah kelas, kalikan dengan frekuensi, jumlahkan, lalu bagi total frekuensi. Tulis dalam tabel mini agar tidak tertukar.',
   '[{"teks":"Tentukan titik tengah tiap kelas"}, {"teks":"Kalikan titik tengah × frekuensi"}, {"teks":"Jumlahkan semua hasil"}, {"teks":"Bagi dengan total frekuensi"}]',
   'Salah menghitung titik tengah atau lupa membagi dengan total frekuensi.'),
  ('Trigonometri',
   'Trik: Turunkan Sudut Istimewa dari Dua Segitiga',
   'Hafalkan segitiga 30-60-90 dan 45-45-90. Nilai sin, cos, dan tan sudut istimewa dapat diturunkan dari perbandingan sisinya.',
   '[{"teks":"Gambar segitiga 30-60-90 (sisi 1 : √3 : 2)"}, {"teks":"Gambar segitiga 45-45-90 (sisi 1 : 1 : √2)"}, {"teks":"sin = depan/miring; cos = samping/miring; tan = depan/samping"}, {"teks":"Perhatikan sudut acuan dan kuadrannya"}]',
   'Sisi depan dan samping bergantung pada sudut acuan; sisi miring berhadapan dengan sudut siku-siku.'),
  ('Mekanika',
   'Trik: Gerak Jatuh Bebas dari Keadaan Diam',
   'h = ½gt² sehingga t = √(2h/g). Dengan g = 10 m/s², t = √(h/5). Untuk h = 45 m, waktu jatuh = 3 detik.',
   '[{"teks":"Ingat rumus h = ½gt²"}, {"teks":"Susun menjadi t = √(2h/g)"}, {"teks":"Masukkan nilai g sesuai soal"}, {"teks":"Cek satuan meter dan detik"}]',
   'Rumus ini mengasumsikan benda mulai diam dan hambatan udara diabaikan.'),
  ('Stoikiometri',
   'Trik: Menghitung Mol dari Massa',
   'n = m/Mr. Hafalkan beberapa Ar umum: H=1, O=16, C=12, N=14, S=32, Ca=40, Fe=56. Hitung Mr senyawa dengan memperhatikan indeks atom.',
   '[{"teks":"Tulis Ar tiap unsur"}, {"teks":"Jumlahkan Ar sesuai jumlah atom untuk memperoleh Mr"}, {"teks":"Hitung n = massa / Mr"}, {"teks":"Cek satuan gram dan gram per mol"}]',
   'Jangan lupa mengalikan Ar dengan indeks atom pada rumus senyawa.'),
  ('Genetika & Pewarisan',
   'Trik: Kotak Punnett untuk Persilangan Monohibrid',
   'Pada Aa × Aa dengan dominansi penuh, kemungkinan genotipe adalah AA, Aa, Aa, aa. Rasio fenotipe 3:1 berlaku dengan asumsi dominansi penuh dan segregasi normal.',
   '[{"teks":"Tulis gamet masing-masing induk di sisi tabel"}, {"teks":"Gabungkan satu alel dari tiap induk"}, {"teks":"Hitung genotipe terlebih dahulu"}, {"teks":"Turunkan fenotipe sesuai asumsi dominansi"}]',
   'Jangan tertukar rasio genotipe 1:2:1 dan rasio fenotipe 3:1.')
) as v(topic_name, title, short_text, steps, pitfall)
on t.name = v.topic_name;

insert into public.questions (topic_id, question_text, option_a, option_b, option_c, option_d, option_e, correct_answer, explanation, difficulty, source)
select t.id, v.q, v.a, v.b, v.c, v.d, v.e, v.ans, v.exp, v.diff, 'manual'
from public.topics t
join (values
  ('Aljabar & Persamaan',
   'Akar-akar persamaan x² - 5x + 6 = 0 adalah ...',
   '1 dan 6', '2 dan 3', '-2 dan -3', '5 dan 1', 'Tidak punya akar real',
   'B', 'Jumlah akar = 5 (dari -b/a = 5), hasil kali = 6 (c/a). Bilangan yang jumlahnya 5 dan hasil kalinya 6 adalah 2 dan 3. Periksa kembali dengan substitusi.', 2),
  ('Statistika & Peluang',
   'Nilai ulangan: 6, 7, 8, 7, 9, 7, 8. Median data tersebut adalah ...',
   '7', '7,5', '8', '6,5', '9',
   'A', 'Urutkan: 6, 7, 7, 7, 8, 8, 9. Karena ada 7 data, median adalah data ke-4, yaitu 7.', 1),
  ('Mekanika',
   'Sebuah benda jatuh bebas dari ketinggian 45 m (g = 10 m/s²). Waktu yang diperlukan untuk mencapai tanah adalah ...',
   '2 detik', '3 detik', '4 detik', '4,5 detik', '9 detik',
   'B', 't = √(2h/g) = √(90/10) = √9 = 3 detik. Asumsi: benda mulai diam dan hambatan udara diabaikan.', 2),
  ('Genetika & Pewarisan',
   'Persilangan monohibrid Aa × Aa dengan dominansi penuh menghasilkan rasio fenotip dominan : resesif ...',
   '1 : 1', '2 : 1', '3 : 1', '9 : 3 : 3 : 1', '1 : 2 : 1',
   'C', 'Kotak Punnett menghasilkan AA, Aa, Aa, aa. Dengan dominansi penuh, tiga keturunan berfenotipe dominan dan satu resesif.', 1)
) as v(topic_name, q, a, b, c, d, e, ans, exp, diff)
on t.name = v.topic_name;

insert into public.badges (name, description, icon, xp_reward) values
('Pemula Berani', 'Selesaikan quiz pertama', '🌱', 20),
('Streak 3 Hari', 'Belajar 3 hari berturut-turut', '🔥', 50),
('Streak 7 Hari', 'Belajar 7 hari berturut-turut', '⚡', 100),
('Master Matematika', 'Mastery 90%+ di Matematika', '🔢', 150),
('Master Fisika', 'Mastery 90%+ di Fisika', '⚛️', 150),
('Sempurna!', 'Nilai 100 di satu quiz', '💯', 100),
('Pejuang SNBT', 'Selesaikan 10 quiz mode SNBT', '🎯', 200),
('Juara Kelas', 'Masuk 3 besar leaderboard mingguan', '🏆', 300);
