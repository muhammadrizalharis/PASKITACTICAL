# Pengaturan

Semua pengaturan dibaca dari variabel lingkungan saat aplikasi dinyalakan. Nilai yang salah membuat aplikasi
berhenti dengan pesan yang menyebut nama variabelnya.

```bash
PORT=8080 SESSION_HOURS=24 ./scripts/mulai.sh
```

| Variabel | Bawaan | Arti |
|---|---|---|
| `PORT` | `8000` | Port di komputer Anda. Hanya dibuka di `127.0.0.1`. |
| `LISTEN_ADDRESS` | `127.0.0.1` | Alamat yang didengarkan bila dijalankan tanpa Docker. Mengisinya dengan `0.0.0.0` membuka aplikasi ke seluruh jaringan tanpa HTTPS. Di container selalu `0.0.0.0`, dan yang membatasinya adalah `compose.yaml`. |
| `SESSION_HOURS` | `12` | Lama sesi sebelum harus masuk lagi (1–168). |
| `COOKIE_SECURE` | `false` | Isi `true` bila dibuka lewat HTTPS. |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Nama yang dilayani, dipisah koma, tanpa port. |
| `TRUSTED_PROXIES` | kosong | Alamat proksi yang header `X-Forwarded-For`-nya dipercaya. |
| `MAX_VIEWERS` | `500` | Layar papan skor yang boleh tersambung langsung bersamaan (1–5000). Selebihnya memuat ulang tiap 10 detik. |
| `DATABASE_PATH` | `paski.db` | Letak berkas basis data. Di container selalu `/data/paski.db`. |

Aturan penilaian tidak diatur di sini, tetapi per lomba di menu **Lomba**.

## Batas yang ditulis di kode

| Batas | Nilai | Letak |
|---|---|---|
| Pilihan nilai per aspek | 21 | `server/src/events/setup.ts` |
| Lomba | 200 | `server/src/events/setup.ts` |
| Kategori dan aspek per lomba | 12 dan 60 | `server/src/events/setup.ts` |
| Juri per aspek | 15 | `server/src/events/setup.ts` |
| Peserta per lomba | 100 | `server/src/events/participants.ts` |
| Nilai yang dikirim seorang juri | 300 per menit | `server/src/judging/routes.ts` |
| Umur kode sekali pakai | 72 jam | `server/src/base/accounts.ts` |
| Pemeriksaan sidik per alamat | 120 per menit | `server/src/certificates/routes.ts` |
| Ukuran permintaan | 128 KB | `server/src/base/guard.ts` |
