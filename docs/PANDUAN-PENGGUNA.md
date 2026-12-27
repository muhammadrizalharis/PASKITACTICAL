# Panduan pengguna

Panduan ini menjelaskan tiap halaman. Urutan kerja panitia pada hari lomba ada di [`HARI-LOMBA.md`](HARI-LOMBA.md).

## Penonton

Buka alamat aplikasinya dan pilih lombanya. Papan skor memperbarui diri setiap ada pengumuman. Tombol di atasnya memilih
kategori. Selama belum semua peserta diumumkan, peringkatnya masih sementara.

<img src="assets/papan.png" width="100%" alt="Papan skor dengan peringkat dan nilai besar" />

Untuk layar besar, tekan **Layar penuh** dan centang **Ganti bagian otomatis**. Tanda kotak hijau berarti tersambung
langsung. Kuning berarti papan dimuat ulang tiap 10 detik, dan merah berarti koneksinya putus.

Menu **Periksa** mencocokkan sidik SHA-256 dari kertas berita acara. Berkas teksnya juga bisa dipilih langsung bila aplikasi
dibuka lewat HTTPS atau `localhost`. Berkas itu dihitung di peramban dan tidak dikirim.

| Jawaban | Artinya |
|---|---|
| Cocok dan berlaku | Data di aplikasi masih persis sama dengan yang disahkan |
| Sudah dibatalkan | Pernah disahkan, lalu dibatalkan panitia |
| Data sudah berubah | Berita acaranya asli, tetapi data di aplikasi berubah sesudahnya |
| Tidak dikenal | Sidik itu tidak pernah diterbitkan, atau salah ketik |

## Juri

1. Buka alamat dari panitia, tekan **Masuk**, lalu **Aktifkan akun**. Isi nama pengguna dan kode, dan buat kata sandi minimal
   10 huruf. Kodenya hanya berlaku sekali. Sesudahnya, masuk seperti biasa dengan kata sandi.
2. Pilih peserta, lalu tekan nilainya. Nilai langsung tersimpan dan boleh diganti.
3. Setelah semua aspek terisi, tekan **Serahkan nilai**, periksa ringkasannya, lalu **Serahkan**. Lembarnya terkunci.

<img src="assets/juri.png" width="300" alt="Lembar nilai juri di HP dengan tombol angka besar" />

Baris di bawah selalu memberi tahu apakah nilainya sudah aman di server. Bila koneksi putus, teruskan menilai. Jangan
menutup atau memuat ulang halamannya sampai tulisannya kembali "Semua nilai tersimpan". Bila terlanjur, buka lagi di HP
dan peramban yang sama setelah koneksi kembali.

## Operator

- **Peserta:** menambah selama persiapan, memperbaiki nama, dan menandai yang tidak tampil.
- **Pantauan:** berapa aspek yang sudah diisi tiap juri, dan lembar mana yang sudah diserahkan. Nilainya sengaja tidak
  ditampilkan.
- **Pengurangan:** jenis pelanggaran, besar pengurangan, kategori, dan alasannya.

## Panitia

Semua halaman operator, ditambah:

| Halaman | Kegunaan |
|---|---|
| Susunan | Kategori, aspek, bobot, juri, cara hitung, dan memulai penilaian |
| Pantauan | Menekan gembok untuk membuka kunci lembar |
| Rekap | Nilai tiap juri, yang dibuang dicoret, pengurangan, peringkat, cetak, dan CSV |
| Pengumuman | Menampilkan atau menarik nilai di papan skor |
| Berita acara | Mengesahkan, mencetak, mengunduh, dan membatalkan |
| Riwayat | Semua perubahan, bisa disaring per peserta |
| Pengguna | Membuat akun, menerbitkan kode baru, dan menonaktifkan akun |

<img src="assets/rekap.png" width="100%" alt="Rekap kategori dengan nilai juri yang dibuang dicoret" />

Akun panitia pertama dibuat, dan kata sandi yang lupa diganti, lewat terminal:

```bash
docker compose exec paski node server/src/cli.ts buat-admin NAMA_PENGGUNA "Nama Lengkap"
docker compose exec paski node server/src/cli.ts ganti-sandi NAMA_PENGGUNA
```

## Bila ada masalah

| Pesan atau masalah | Yang bisa dilakukan |
|---|---|
| "Terlalu banyak percobaan" | Tunggu 15 menit, lalu coba lagi. |
| "Nama pengguna atau kodenya salah, sudah dipakai, atau kedaluwarsa" | Minta panitia menekan **Kode baru**. |
| Lupa kata sandi | Minta panitia menekan **Kode baru**. |
| "Belum ada lomba yang bisa dinilai" | Penilaian belum dimulai, atau Anda belum ditugaskan. |
| "Lembar ini sudah diserahkan" | Minta panitia membuka kuncinya. |
| "Tarik dulu semua pengumuman" | Papan skor tidak boleh memuat hasil dari aturan yang akan diubah. |
| "Alamat ini tidak dilayani" | Buka lewat alamat yang terdaftar di `ALLOWED_HOSTS`. |
