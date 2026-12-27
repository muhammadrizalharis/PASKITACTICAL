# Perhitungan nilai

Semua hitungan ada di [`server/src/scoring/`](../server/src/scoring/) sebagai fungsi murni: masukannya nilai mentah,
keluarannya peringkat, tanpa membaca basis data atau jam. Contoh di halaman ini juga menjadi pengujian di
[`server/tests/scoring.test.ts`](../server/tests/scoring.test.ts).

## Langkahnya

```text
1. Nilai aspek     = gabungan nilai para juri untuk satu aspek
2. Nilai kategori  = jumlah (bobot aspek × nilai aspek) ÷ jumlah bobot aspek − pengurangan
3. Nilai umum      = jumlah (bobot kategori × nilai kategori) ÷ jumlah bobot kategori
```

Langkah pertama punya dua pilihan, ditentukan per lomba:

| Cara | Yang dihitung | Paling sedikit |
|---|---|---|
| Rata-rata | Semua nilai juri | 1 juri per aspek |
| Buang tertinggi-terendah | Satu nilai tertinggi dan satu terendah dibuang, sisanya dirata-rata | 3 juri per aspek |

- Bila beberapa juri memberi nilai tertinggi yang sama, hanya satu yang dibuang. Begitu juga yang terendah.
- Kategori berbobot 0 punya juara sendiri, tetapi tidak ikut nilai umum. Pengurangannya juga tidak ikut.
- Pengurangan adalah bilangan bulat dalam skala nilai kategori. Mengurangi 2 berarti 83,5 menjadi 81,5. Hasilnya tidak
  dibatasi nol, jadi secara teori bisa negatif.
- Rentang nilai tidak disetarakan. Di satu kategori, aspek bernilai 0–100 lebih berpengaruh daripada aspek bernilai
  1–10 walau bobotnya sama. Pakailah rentang yang sama.
- Hanya lembar yang sudah diserahkan yang dihitung. Peserta yang nilainya belum lengkap belum mendapat peringkat.

## Contoh yang bisa dihitung tangan

Satu kategori, empat juri, dua aspek: Kekompakan berbobot 3 dan Ketepatan berbobot 2.

| | Kekompakan | Ketepatan | Pengurangan |
|---|---|---|---|
| Pasukan A | 80, 85, 75, 100 | 70, 80, 75, 75 | 2 |
| Pasukan B | 80, 80, 80, 80 | 80, 75, 80, 80 | 1 |

**Rata-rata semua juri**

| | Kekompakan | Ketepatan | Nilai akhir | Peringkat |
|---|---|---|---|---|
| A | 340 ÷ 4 = 85 | 300 ÷ 4 = 75 | (3 × 85 + 2 × 75) ÷ 5 − 2 = **79** | 1 |
| B | 320 ÷ 4 = 80 | 315 ÷ 4 = 78,75 | (3 × 80 + 2 × 78,75) ÷ 5 − 1 = **78,5** | 2 |

**Buang tertinggi dan terendah**

| | Kekompakan | Ketepatan | Nilai akhir | Peringkat |
|---|---|---|---|---|
| A | (80 + 85) ÷ 2 = 82,5 | (75 + 75) ÷ 2 = 75 | (3 × 82,5 + 2 × 75) ÷ 5 − 2 = **77,5** | 2 |
| B | (80 + 80) ÷ 2 = 80 | (80 + 80) ÷ 2 = 80 | (3 × 80 + 2 × 80) ÷ 5 − 1 = **79** | 1 |

Satu nilai 100 untuk Kekompakan pasukan A menentukan juaranya. Karena itu, cara hitung harus disepakati dan diumumkan
sebelum lomba, dan aplikasi menguncinya begitu penilaian dimulai.

## Peringkat dan seri

Peserta dibandingkan menurut urutan ini, dan berhenti di perbedaan pertama:

1. Nilai akhir lebih tinggi.
2. Pengurangan lebih sedikit.
3. Nilai aspek lebih tinggi, mulai dari aspek berbobot terbesar. Bila bobotnya sama, yang lebih dulu dibuat didahulukan.
   Untuk juara umum, yang dibandingkan adalah nilai kategori.
4. Bila semuanya sama, peringkatnya dipakai bersama dan ditandai **seri**. Angka sesudahnya dilompati: 1, 2, 2, 4.

Aplikasi tidak mengundi pemenang seri. Itu keputusan panitia. Rekap dan papan skor menyebutkan pembanding mana yang
memisahkan dua peserta dengan nilai akhir yang sama.

## Mengapa pecahan tepat

Rata-rata tiga juri sering tidak habis dibagi, misalnya 250 ÷ 3. Bila dibulatkan di tengah jalan, dua peserta yang
sebenarnya seri bisa terlihat berbeda, atau sebaliknya. Karena itu setiap nilai disimpan sebagai pembilang dan penyebut
bilangan bulat ([`shared/fraction.ts`](../shared/fraction.ts)), dan pembulatan ke tiga desimal hanya terjadi saat angkanya
ditulis. Akibatnya, dua peserta bisa tertulis sama-sama 80,000 dengan peringkat berbeda. Berita acara memuat pecahan
tepatnya, jadi selisih sekecil itu tetap bisa diperiksa.

Pengujian memeriksa sifat berikut pada ratusan lomba acak:

- Urutan data masukan tidak mengubah hasil.
- Hasil pecahan sama dengan hitungan bilangan bulat yang ditulis terpisah.
- Menaikkan nilai dari seorang juri tidak pernah menurunkan nilai atau peringkat peserta itu.
- Pengurangan yang sama untuk semua peserta tidak mengubah peringkat.

## Kapan membuang nilai mengubah juara

[`simulasi/`](../simulasi/) menjalankan 1.000 lomba tiruan untuk tiap baris, dengan fungsi hitung yang sama dengan
aplikasinya. Tiap lomba berisi 10 peserta dan 3 aspek berbobot 40, 35, dan 25. Kemampuan umum peserta menyebar normal di
sekitar 80 dengan simpangan 4, dan tiap aspeknya bergeser lagi dengan simpangan 2. Pendapat juri berbeda dengan simpangan
3, lalu dibulatkan ke pilihan 60 sampai 100 kelipatan 2.

| Keadaan | Gangguannya |
|---|---|
| Semua juri wajar | Tidak ada |
| Satu juri memihak | Seorang juri menambah 12 di semua aspek untuk satu peserta yang bukan terbaik |
| Satu juri menjatuhkan | Seorang juri mengurangi 12 di semua aspek untuk peserta terbaik |
| Satu juri murah hati | Seorang juri menambah 8 untuk semua peserta |
| Satu salah tekan | Satu nilai dari seluruh lomba tercatat 60 |

<!-- simulasi:awal -->
| Keadaan | Juri per aspek | Juaranya berbeda | Yang terbaik menang: rata-rata | Yang terbaik menang: buang tertinggi-terendah |
|---|---|---|---|---|
| Semua juri wajar | 3 | 13,2% | 79,8% | 75,2% |
| Semua juri wajar | 5 | 5,8% | 84,0% | 83,1% |
| Semua juri wajar | 7 | 5,7% | 87,6% | 87,5% |
| Satu juri memihak | 3 | 22,2% | 62,1% | 71,2% |
| Satu juri memihak | 5 | 14,3% | 74,8% | 80,3% |
| Satu juri memihak | 7 | 9,3% | 80,8% | 83,6% |
| Satu juri menjatuhkan | 3 | 40,1% | 17,6% | 49,0% |
| Satu juri menjatuhkan | 5 | 31,1% | 35,3% | 64,1% |
| Satu juri menjatuhkan | 7 | 19,8% | 52,8% | 71,3% |
| Satu juri murah hati | 3 | 18,5% | 79,7% | 74,6% |
| Satu juri murah hati | 5 | 7,6% | 84,0% | 82,5% |
| Satu juri murah hati | 7 | 6,2% | 87,6% | 85,9% |
| Satu salah tekan | 3 | 15,8% | 76,0% | 77,6% |
| Satu salah tekan | 5 | 9,2% | 80,5% | 82,9% |
| Satu salah tekan | 7 | 5,8% | 84,0% | 85,5% |
<!-- simulasi:akhir -->

"Yang terbaik" berarti peserta dengan kemampuan sebenarnya tertinggi, yang hanya diketahui simulasi.

Yang bisa dibaca dari tabel ini:

- Membuang nilai **bukan selalu lebih adil**. Bila semua juri wajar, atau seorang juri murah hati kepada semua orang,
  membuang nilai justru sedikit lebih sering melewatkan peserta terbaik, terutama dengan tiga juri, karena dua dari tiga
  pendapat ikut terbuang.
- Membuang nilai menolong bila seorang juri memperlakukan **satu** peserta secara berbeda. Pengaruhnya paling besar saat
  peserta terbaik yang dijatuhkan.
- Untuk satu salah tekan di seluruh lomba, membuang nilai hanya sedikit menolong.
- Pengaruh satu juri mengecil bila jurinya lebih banyak, dengan cara hitung apa pun.
- Pada setiap baris, ada lomba yang juaranya berbeda hanya karena cara hitungnya.

Angka-angka ini bergantung pada anggapan di atas. Simulasi tidak meniru juri yang bekerja sama, dan tidak mengatakan apa
pun tentang juri sungguhan. Tabelnya ditulis oleh `npm run simulasi`, dan pengujian gagal bila tabel ini tidak sama
dengan hasil menjalankannya.

## Membandingkan lomba sungguhan

Unduh kedua CSV dari halaman **Rekap**, lalu:

```bash
node simulasi/bandingkan-berkas.js nilai-lomba-1.csv peringkat-lomba-1.csv
```

Peringkat menurut kedua cara ditampilkan bersebelahan, dan yang berubah diberi tanda. Pakailah untuk belajar dari lomba
yang sudah lewat, bukan untuk memilih cara hitung setelah hasilnya diketahui.
