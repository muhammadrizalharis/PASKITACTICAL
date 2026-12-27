# Pengembangan

Butuh Node.js 22.18 atau lebih baru, dan Docker untuk uji alur.

```bash
./scripts/kembangkan.sh   # server di port 8000, tampilan di http://localhost:5173
./scripts/periksa.sh      # pemeriksaan sebelum mengirim perubahan
./scripts/uji-alur.sh     # alur lengkap dan percobaan serangan, di container sementara
```

Bila port itu sudah dipakai, isi `PORT` untuk server dan `PORT_TAMPILAN` untuk tampilan. Saat mengembangkan tanpa Docker,
buat akun panitia dengan `node server/src/cli.ts buat-admin NAMA`, atau isi data contoh dengan `node server/src/demo.ts`.

Uji alur butuh Chromium. Pasang dengan `npx playwright-core install chromium`, atau tunjuk yang sudah ada:

```bash
PERAMBAN=/usr/bin/chromium ./scripts/uji-alur.sh
```

## Letak perubahan

| Ingin mengubah | Mulai dari |
|---|---|
| Rumus nilai atau aturan seri | `server/src/scoring/`, lalu [`PERHITUNGAN.md`](PERHITUNGAN.md) dan `npm run simulasi` |
| Keadaan yang disimulasikan | `simulasi/skenario.js`, lalu `npm run simulasi` |
| Jalur API dan isiannya | `routes.ts` di folder fiturnya, lalu `npm run api` |
| Isi berita acara | `server/src/certificates/document.ts`. Baca peringatan di kepala berkasnya dulu |
| Lembar nilai juri | `web/src/judge/` |
| Halaman | `web/src/`, lalu daftarkan di `App.tsx` atau `events/EventPage.tsx` |
| Akun, sesi, dan komponen dasar | `server/src/base/` dan `web/src/base/` |

## Kebiasaan di kode ini

- TypeScript dijalankan langsung oleh Node, jadi hanya sintaks yang bisa dihapus yang dipakai: tanpa `enum`, dan impor
  menyebut akhiran `.ts`.
- `scoring/` tidak boleh membaca basis data, jam, atau bilangan acak. Nilai hasil hitungan selalu `Fraction`, tidak pernah
  dibulatkan sebelum ditulis.
- Setiap perubahan yang memengaruhi hasil memanggil `note` di transaksi yang sama.
- Jalur publik hanya boleh membaca `announcements` dan `overall_announcements`. Pengujian kebocoran di
  `server/tests/board.test.ts` otomatis ikut memeriksa jalur `GET` yang baru.
- `base/` tidak boleh mengimpor dari folder fitur.
- Pesan kesalahan untuk pengguna ditulis dalam bahasa Indonesia.

## Mengubah tabel

Edisi ini belum memakai migrasi. Tabel baru dibuat otomatis dari `schema.sql`, tetapi perubahan pada tabel yang sudah
ada tidak. Saat mengembangkan, hapus `paski.db` agar dibuat ulang. Bila datanya sudah dipakai orang, tambahkan migrasi
lebih dulu.

## Mencadangkan dan memulihkan

```bash
./scripts/cadangkan.sh                         # ke folder cadangan/
./scripts/pulihkan.sh cadangan/paski-....db    # data sekarang dicadangkan dulu
```

Jangan meng-commit folder `cadangan/`. Isinya data peserta dan juri.
