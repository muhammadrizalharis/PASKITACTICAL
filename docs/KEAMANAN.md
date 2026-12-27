# Keamanan

Cara melaporkan celah ada di [`SECURITY.md`](../SECURITY.md). Halaman ini menjelaskan apa yang sudah
dilindungi, bagaimana caranya, dan apa yang belum.

## Siapa boleh apa

| | Penonton | Juri | Operator | Panitia |
|---|---|---|---|---|
| Papan skor yang sudah diumumkan, memeriksa sidik | ✅ | ✅ | ✅ | ✅ |
| Nilai yang diberikan sendiri | | ✅ | | |
| Peserta, pengurangan, kemajuan lembar tanpa isinya | | | ✅ | ✅ |
| Rekap, riwayat, buka kunci, pengumuman, pengesahan, akun | | | | ✅ |

## Yang dilindungi

Letak ditulis relatif terhadap `server/src/`.

| Ancaman | Perlindungan | Letak |
|---|---|---|
| Nilai bocor sebelum diumumkan | Papan skor dibaca dari tabel salinan, bukan tabel nilai. Pengujian menjalankan lomba yang sama dua kali dengan nilai rahasia berbeda, dan memastikan semua jawaban untuk penonton, operator, dan juri lain sama sampai ke hurufnya. | `board/announce.ts` |
| Juri melihat atau mengubah nilai juri lain | Nomor juri selalu diambil dari sesinya, tidak pernah dari isian. | `judging/sheets.ts` |
| Nilai diubah setelah diserahkan | Lembar terkunci. Hanya panitia yang bisa membukanya, dengan alasan yang masuk riwayat. | `judging/sheets.ts` |
| Nilai diubah diam-diam setelah pengesahan | Berita acara disusun ulang dari data sekarang dan sidiknya dibandingkan. Perubahan langsung di basis data juga terlihat. | `certificates/` |
| Riwayat dihapus untuk menutupi jejak | Tidak ada jalur untuk itu, dan pemicu SQLite menolak perintah ubah dan hapus. | `schema.sql` |
| Hasil ditebak dari sidiknya | Berita acara memuat angka acak, jadi menebak susunan juara tidak menghasilkan sidik yang sama. | `certificates/certificates.ts` |
| Mengangkat diri menjadi panitia | Tidak ada pendaftaran. Peran ditentukan saat akun dibuat dan tidak bisa diubah. Isian yang tidak dikenal ditolak. | `base/routes/` |
| Jalur yang lupa dijaga | Tiap jalur wajib menyebut siapa yang boleh. Pengujian mencoba setiap jalur dengan setiap peran, dan gagal bila ada jalur terbuka yang tidak terdaftar. | `base/http.ts` |
| Kebocoran basis data | Kata sandi disimpan sebagai hash scrypt bergaram. Token sesi dan kode sekali pakai disimpan sebagai sidik SHA-256. | `base/passwords.ts` |
| Menebak kata sandi atau kode | Dibatasi 5 kali gagal per akun dan 50 kali per alamat dalam 15 menit. Kodenya 60 bit acak dan berlaku tiga hari. | `base/routes/auth.ts` |
| Mencari nama akun yang ada | Jawabannya sama untuk akun yang ada dan yang tidak ada, dan hash tetap dihitung supaya lamanya mirip. | `base/passwords.ts` |
| Permintaan dari situs lain (CSRF) | Cookie `SameSite=Strict`, ditambah header wajib yang tidak bisa dipasang situs lain. | `base/guard.ts` |
| Skrip yang disisipkan (XSS) | Semua teks digambar React sebagai teks. CSP hanya mengizinkan skrip milik aplikasi, dan cookie tidak terbaca skrip. | `base/guard.ts` |
| Domain palsu ke komputer lokal (DNS rebinding) | Hanya nama di `ALLOWED_HOSTS` yang dilayani. | `base/guard.ts` |
| Mengambil berkas server | Hanya berkas yang terdaftar saat mulai yang disajikan. | `base/static.ts` |
| Rumus berbahaya di Excel | Sel CSV yang diawali tanda rumus dinetralkan. | `base/csv.ts` |
| Menghabiskan server | Batas ukuran permintaan, ukuran lomba, jumlah penonton langsung, kiriman nilai per menit, pemeriksaan sidik, memori, dan jumlah proses. | `events/`, `board/`, `compose.yaml` |

Aplikasi tidak menjalankan program dari pengguna, tidak menerima unggahan, dan tidak membuka alamat luar. Container
berjalan sebagai pengguna biasa, tanpa hak istimewa, dan berkas aplikasinya hanya bisa dibaca. Pengujiannya ada di
`server/tests/`. Percobaan serangan terhadap container yang berjalan ada di `e2e/serangan.test.js`.

## Yang belum dilindungi

- **Panitia dipercaya penuh.** Ia melihat semua nilai sebelum diumumkan. Ia juga bisa menerbitkan kode baru untuk akun
  juri lalu memakainya sendiri. Itu tercatat di audit, dan juri akan sadar karena kata sandinya mati, tetapi tidak dicegah.
- **Orang yang memegang berkas basis data bisa mengubah apa saja,** termasuk membuang pemicu riwayat dan menerbitkan
  berita acara palsu dengan sidik baru. Yang tidak bisa ia ubah adalah sidik di kertas yang sudah ditandatangani.
- **Tidak ada verifikasi dua langkah.**
- **Nilai yang tertunda disimpan apa adanya di HP juri** sampai terkirim. Jangan memakai HP bersama.
- **Dua HP dengan akun juri yang sama:** nilai yang terakhir **tiba** yang berlaku, walau diketuk lebih dulu. Keduanya
  tetap tercatat di riwayat.
- **Orang lain bisa mengunci akun Anda selama 15 menit** dengan sengaja salah sandi lima kali. Sesi yang sudah terbuka
  tidak terpengaruh. Karena itu, minta juri masuk sebelum lomba dimulai.
- **Pembatas per alamat menghitung satu jaringan Wi-Fi sebagai satu alamat.** Bila 50 percobaan gagal terjadi dari sana
  dalam 15 menit, semua orang di jaringan itu harus menunggu untuk masuk.
- **Satu orang bisa menghabiskan tempat penonton langsung.** Papan skor lain lalu memuat ulang tiap 10 detik.
- **Hitungan percobaan disimpan di memori,** jadi kembali nol saat aplikasi dinyalakan ulang.
- **Basis data dan cadangannya tidak dienkripsi.**

## Bila ingin dibuka ke jaringan

Bawaannya hanya bisa dibuka dari komputer yang menjalankannya, dengan atau tanpa Docker. HP juri butuh lebih dari itu:

1. Pasang proksi HTTPS di depan aplikasi, misalnya Caddy atau Nginx. Jangan membuka port aplikasi langsung ke jaringan,
   karena kata sandi akan lewat tanpa enkripsi.
2. Isi `COOKIE_SECURE=true` dan `ALLOWED_HOSTS` dengan nama yang dipakai membukanya.
3. Isi `TRUSTED_PROXIES` dengan alamat proksi seperti yang terlihat oleh aplikasi. Tanpa ini, semua orang terhitung dari
   satu alamat, dan 50 kali gagal masuk akan menahan semuanya.
4. Jadwalkan `scripts/cadangkan.sh`, lalu coba pulihkan sekali.

Dengan Caddy di komputer yang sama, isi `Caddyfile`-nya cukup:

```text
lomba.example {
    reverse_proxy 127.0.0.1:8000
}
```

Aplikasi di container melihat proksi itu sebagai gerbang jaringan Docker. Alamatnya, untuk `TRUSTED_PROXIES`, bisa dibaca
setelah aplikasi pertama kali dinyalakan:

```bash
docker network inspect paskitactical_default --format '{{(index .IPAM.Config 0).Gateway}}'
```

Papan skor memakai SSE. Bila memakai Nginx, matikan penampungan jawabannya (`proxy_buffering off`) atau biarkan aplikasi
memintanya lewat header `X-Accel-Buffering`, dan pastikan batas waktunya lebih dari 25 detik.
