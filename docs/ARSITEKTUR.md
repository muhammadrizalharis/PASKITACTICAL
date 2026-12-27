# Arsitektur

## Perjalanan sebuah nilai

1. Juri menekan angka. `web/src/judge/queue.ts` menyimpannya di HP bersama kunci acak, lalu mengirimnya ke
   `POST /api/judge/scores`. Bila jawabannya tidak sampai, kiriman yang sama diulang dengan kunci yang sama.
2. `base/guard.ts` memeriksa host, header, dan ukurannya. `base/http.ts` memeriksa sesi, peran, dan isiannya.
3. `judging/sheets.ts`, dalam satu transaksi, mencari kunci itu di riwayat. Bila sudah ada, jawabannya berhasil tanpa
   menulis apa pun. Bila belum, ia memeriksa tugas, kunci lembar, dan pilihan nilainya, lalu menulis nilai dan riwayat.
4. Setelah lembar diserahkan, `scoring/` bisa menghitungnya. Hasil tidak pernah disimpan: selalu dihitung ulang dari nilai
   mentah, jadi tidak bisa ketinggalan.
5. Saat panitia mengumumkan, `board/announce.ts` menyalin hasilnya ke tabel `announcements`. Papan skor hanya membaca
   salinan itu, dan `board/viewers.ts` mengirimkannya ke semua penonton lewat SSE.
6. Saat disahkan, `certificates/document.ts` menulis semua nilai menjadi satu teks dan menghitung sidiknya.

## Keputusan rancangan

| Keputusan | Alasan |
|---|---|
| Hitungan sebagai fungsi murni dengan pecahan tepat | Bisa diuji dengan contoh tangan dan ratusan lomba acak, dan dipakai juga oleh simulasi. Lihat [`PERHITUNGAN.md`](PERHITUNGAN.md). |
| Pengumuman adalah salinan, bukan penanda "boleh tampil" | Jalur publik tidak punya kueri ke tabel nilai, sehingga lupa menyaring tidak membocorkan apa pun. Nilai yang diperbaiki juga tidak berubah diam-diam di layar. |
| Penonton hanya dikirimi saat ada pengumuman | Bila papan dikirim ulang setiap nilai masuk, jedanya saja sudah memberi tahu bahwa ada sesuatu yang terjadi. |
| Riwayat menyimpan kunci kiriman | Pencatatan dan pencegah kiriman ganda memakai baris yang sama, jadi tidak mungkin salah satunya tertinggal. |
| Tahap lomba: persiapan, penilaian, disahkan | Yang boleh berubah di tiap tahap diperiksa di satu tempat, `requireStatus` di `events/store.ts`. |
| Berita acara disusun ulang saat diperiksa | Sidiknya dibandingkan dengan data sekarang, bukan hanya dengan teks yang tersimpan. Perubahan langsung di basis data ikut ketahuan. |
| Server tanpa dependensi | Node sudah punya HTTP, SQLite, scrypt, dan bisa menjalankan TypeScript langsung. Image akhirnya tidak memuat `node_modules`. |
| Jalur ditulis sebagai data | Satu definisi `route({ method, path, access, body })` dipakai untuk memeriksa hak, memeriksa isian, tipe TypeScript, dan [`API.md`](API.md). |
| SQLite lewat satu sambungan yang sinkron | Dua kiriman serentak dengan kunci yang sama tidak bisa sama-sama lolos. Akibatnya, hitungan yang lama menahan semua orang, jadi ukuran lomba dibatasi. |

## Tahap lomba

```mermaid
stateDiagram-v2
    [*] --> Persiapan
    Persiapan --> Penilaian: mulai
    Penilaian --> Persiapan: alasan, setelah pengumuman ditarik
    Penilaian --> Disahkan: semua lembar diserahkan
    Disahkan --> Penilaian: alasan, berita acara ditandai batal
```

| | Persiapan | Penilaian | Disahkan |
|---|---|---|---|
| Kategori, aspek, bobot, juri, undian | ✅ | | |
| Nama peserta, tidak tampil | ✅ | ✅ | |
| Nilai, buka kunci, pengurangan | | ✅ | |
| Pengumuman dan papan skor | | ✅ | ✅ |

## Dua lapis kode

`server/src/base/`, `web/src/base/`, dan `shared/base.ts` berisi akun, sesi, pembatas, pemeriksaan permintaan, basis data,
audit, perintah terminal, dan komponen antarmuka. Lapis ini tidak tahu apa-apa tentang lomba dan tidak boleh mengimpor dari
folder lain. Pengujian menjaganya.

`node:sqlite` masih bertanda percobaan di Node 22, dan peringatannya dimatikan di skrip. Semua pemakaiannya ada di
`base/database.ts` dan `base/cli.ts`.
