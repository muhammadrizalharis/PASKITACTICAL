# Panduan panitia untuk hari lomba

Urutan kerja dari persiapan sampai berita acara, termasuk apa yang dilakukan bila ada gangguan.

## Seminggu sebelumnya

1. **Sepakati aturannya dengan koordinator juri, lalu umumkan ke peserta:** kategori, aspek, bobot, rentang nilai, tarif
   pengurangan, dan cara hitung. Membuang nilai tertinggi-terendah bisa mengubah juara ([contohnya](PERHITUNGAN.md)),
   jadi jangan memilihnya setelah nilai masuk.
2. **Siapkan servernya.** Bawaannya aplikasi hanya bisa dibuka dari komputer yang menjalankannya. Supaya HP juri dan layar
   penonton bisa membukanya, pasang proksi HTTPS di depannya. Langkahnya ada di
   [Keamanan](KEAMANAN.md#bila-ingin-dibuka-ke-jaringan).
3. **Susun lombanya** di menu Lomba: kategori, aspek, dan bobot. Pilihan nilai per aspek paling banyak 21, supaya tombolnya
   tetap besar di HP. Contohnya 60–100 kelipatan 2, atau 0–100 kelipatan 5.
4. **Coba dari awal sampai akhir** dengan lomba latihan. Isi nilai dari HP, matikan datanya sebentar, serahkan, umumkan,
   sahkan, lalu cetak. Jalankan juga `./scripts/cadangkan.sh` dan `./scripts/pulihkan.sh` sekali.

## Sehari sebelumnya

1. Buat akun di menu **Pengguna**. Tiap akun mendapat kode yang hanya tampil sekali dan berlaku tiga hari. Serahkan kode
   langsung ke orangnya, jangan lewat grup.
2. Minta tiap juri mengaktifkan akunnya di HP yang akan dipakai besok, dan membuat kata sandi yang ia ingat.
3. Daftarkan peserta, lalu tekan **Acak nomor undian** di depan perwakilan peserta. Hasil undiannya masuk riwayat.
4. Tugaskan juri ke tiap aspek. Untuk cara buang tertinggi-terendah, paling sedikit tiga juri per aspek. Empat atau lima
   lebih aman, karena masih cukup bila seorang juri berhalangan.
5. Cadangkan: `./scripts/cadangkan.sh`.

## Pagi hari

- [ ] Server menyala, dan komputernya tidak akan tidur sendiri
- [ ] Layar penonton membuka papan skor, tombol **Layar penuh** ditekan
- [ ] Setiap juri sudah masuk, dan melihat namanya di sudut menu
- [ ] HP juri terisi penuh, dan ada pengisi daya di meja
- [ ] Lembar nilai kertas tersedia sebagai cadangan
- [ ] Tombol **Mulai penilaian** ditekan. Setelah ini susunan dan bobot terkunci

## Selama lomba

| Siapa | Pekerjaan |
|---|---|
| Juri | Memilih peserta, menekan nilai, memeriksa, lalu **Serahkan nilai** |
| Operator | Membuka **Pantauan** untuk melihat lembar yang belum diserahkan, dan mencatat pelanggaran di **Pengurangan** |
| Panitia | Memeriksa **Rekap**, lalu mengumumkan dari **Pengumuman** |

Jangan memanggil peserta berikutnya sebelum semua lembar peserta sebelumnya berwarna hijau di Pantauan.

Ada dua cara mengumumkan. **Per peserta** membuat papan skor hidup sepanjang acara, dengan peringkat sementara.
**Semua yang lengkap** di akhir menjaga kejutan. Sebelum diumumkan, nilai tidak bisa dilihat penonton, operator, atau
juri lain, termasuk lewat API.

## Bila ada gangguan

| Kejadian | Yang dilakukan |
|---|---|
| HP juri kehilangan koneksi | Teruskan menilai. Nilainya disimpan di HP dan terkirim sendiri. Halamannya jangan ditutup atau dimuat ulang. Lembar baru bisa diserahkan setelah tersambung lagi. |
| Halaman juri terlanjur tertutup saat tanpa koneksi | Tunggu koneksi, lalu buka lagi di **HP dan peramban yang sama**. Nilai yang tertunda masih ada di sana. |
| Juri keliru setelah menyerahkan | Panitia menekan gembok lembarnya di Pantauan dan menulis alasannya. Juri memperbaiki, lalu menyerahkan lagi. |
| Nilai yang sudah diumumkan ternyata berubah | Di Pengumuman, barisnya berwarna merah. Tekan **Umumkan** lagi, dan jelaskan ke peserta. |
| HP juri rusak atau hilang | Panitia menekan **Kode baru** di menu Pengguna. Sesi lama langsung mati, dan juri mengaktifkan akunnya di HP lain. Nilai yang belum sempat terkirim dari HP lama harus diisi ulang. |
| Juri tidak bisa melanjutkan | Tarik pengumuman, lalu **Kembali ke persiapan** dengan alasan. Lepas juri itu dari aspeknya, dan mulai lagi. Nilainya tidak dihitung untuk **semua** peserta, sehingga semua tetap dinilai oleh juri yang sama. Bila jurinya tinggal dua, cara hitungnya harus diganti ke rata-rata. |
| Peserta tidak datang atau gugur | Tandai **Tidak tampil** di menu Peserta. Peserta itu tidak menghalangi penghitungan juara. |
| Server mati | Nyalakan lagi komputernya, lalu `docker compose up --detach`. Data dan sesi tetap ada, dan HP juri mengirim nilai yang tertunda. |
| Server tidak bisa dihidupkan | Pindah ke kertas. Di komputer lain yang sudah disiapkan sebelumnya, jalankan `./scripts/pulihkan.sh` dengan cadangan terakhir. |

Cadangkan lagi saat jeda istirahat. Perintahnya tidak mengganggu yang sedang menilai.

## Penutupan

1. Pastikan semua lembar sudah diserahkan dan tidak ada baris merah di Pengumuman.
2. Periksa **Rekap** bersama koordinator juri. Baris bertanda "seri" harus diputuskan panitia menurut aturan yang sudah
   diumumkan. Aplikasi tidak mengundi.
3. Tekan **Sahkan hasil** di Berita acara. Semua nilai terkunci, dan berita acara mendapat sidik SHA-256.
4. Cetak dan tanda tangani. Simpan juga berkas teksnya.
5. Umumkan juara umum.

## Setelah lomba

- Siapa pun yang memegang kertas berita acara bisa mencocokkan sidiknya di menu **Periksa**. Bila ada nilai yang berubah
  setelah pengesahan, lewat jalan apa pun, halaman itu mengatakannya.
- Bila memang ada yang harus diperbaiki, tekan **Batalkan** di Berita acara dan tulis alasannya. Berita acara lama ditandai
  batal, dan pengesahan berikutnya mendapat nomor dan sidik baru.
- Unduh CSV dari Rekap untuk arsip. Peserta yang bertanya bisa ditunjukkan nilai tiap jurinya di cetakan rekap.
- Nonaktifkan akun juri di menu Pengguna.
