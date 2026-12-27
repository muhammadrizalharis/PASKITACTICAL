# API

> Berkas ini dibuat otomatis oleh `scripts/tulis-api.js`. Jangan disunting langsung.

- Semua jalur selain bertanda 🔓 butuh cookie sesi dari `POST /api/auth/login`.
- Tanda lainnya: 🛡️ khusus panitia, 📋 panitia dan operator, ✍️ khusus juri. Tanpa tanda berarti semua yang sudah masuk.
- Permintaan selain `GET` wajib menyertakan header `X-Requested-With: paski`, dan isinya dikirim sebagai JSON.
- Isian yang tidak dikenal ditolak. Kesalahan dikirim sebagai `{"detail": "pesan"}`.
- Bentuk jawabannya ada di `shared/base.ts` dan `shared/api.ts`. Nilai hasil hitungan dikirim sebagai pecahan tepat,
  misalnya `"250/3"`. Contoh pemakaiannya ada di `contoh/papan-terminal.js`.

## Umum

### `GET /api/health` 🔓

Tanda bahwa aplikasi berjalan.

### `GET /api/board` 🔓

Lomba yang punya papan skor. Lomba yang masih disiapkan tidak tampil.

### `GET /api/board/:id` 🔓

Isi papan skor: hanya nilai yang sudah diumumkan. `result` bernilai null untuk yang belum.

### `GET /api/board/:id/live` 🔓

Papan skor sebagai SSE. Kejadian `board` dikirim saat tersambung dan setiap ada pengumuman, `ping` tiap 25 detik.

### `GET /api/verify` 🔓

Periksa sidik berita acara: berlaku, dibatalkan, berubah setelah disahkan, atau tidak dikenal.

| Isian | Bentuk | Wajib |
|---|---|---|
| `digest` | teks (1–64 huruf) | ya |

## Akun

### `POST /api/auth/login` 🔓

Masuk. Sesinya disimpan di cookie.

| Isian | Bentuk | Wajib |
|---|---|---|
| `username` | teks (3–32 huruf) | ya |
| `password` | teks (1–128 huruf) | ya |

### `POST /api/auth/activate` 🔓

Tukar kode sekali pakai dari panitia dengan kata sandi, lalu langsung masuk.

| Isian | Bentuk | Wajib |
|---|---|---|
| `username` | teks (3–32 huruf) | ya |
| `code` | teks (1–20 huruf) | ya |
| `password` | teks (10–128 huruf) | ya |

### `POST /api/auth/logout`

Akhiri sesi ini.

### `POST /api/auth/logout-others`

Akhiri semua sesi lain milik akun ini.

### `GET /api/auth/me`

Akun yang sedang masuk.

### `POST /api/auth/password`

Ganti kata sandi. Sesi di perangkat lain berakhir.

| Isian | Bentuk | Wajib |
|---|---|---|
| `old` | teks (1–128 huruf) | ya |
| `new` | teks (10–128 huruf) | ya |

## Juri

### `GET /api/judge/sheets` ✍️

Tugas juri ini di lomba yang sedang dinilai, beserta nilainya sendiri.

### `POST /api/judge/scores` ✍️

Simpan satu nilai. Mengirim ulang `key` yang sama aman: nilainya tidak ditulis dua kali.

| Isian | Bentuk | Wajib |
|---|---|---|
| `key` | teks (1–32 huruf) | ya |
| `participant` | bilangan (1–9007199254740991) | ya |
| `aspect` | bilangan (1–9007199254740991) | ya |
| `value` | bilangan (0–1000) | ya |

### `POST /api/judge/submit` ✍️

Serahkan lembar satu peserta. Setelah ini terkunci.

| Isian | Bentuk | Wajib |
|---|---|---|
| `participant` | bilangan (1–9007199254740991) | ya |

## Susunan lomba

### `GET /api/events` 📋

Semua lomba.

### `POST /api/events` 🛡️

Buat lomba. `mean` memakai rata-rata semua juri, `trimmed` membuang satu nilai tertinggi dan satu terendah dulu.

| Isian | Bentuk | Wajib |
|---|---|---|
| `name` | teks (1–80 huruf) | ya |
| `place` | teks (0–80 huruf) | ya |
| `held_on` | teks (1–10 huruf) | ya |
| `method` | `mean` atau `trimmed` | ya |

### `GET /api/events/:id` 📋

Susunan lomba: kategori, aspek, juri, dan peserta.

### `PUT /api/events/:id` 🛡️

Ubah nama, tempat, tanggal, atau cara hitung. Hanya selama persiapan.

| Isian | Bentuk | Wajib |
|---|---|---|
| `name` | teks (1–80 huruf) | ya |
| `place` | teks (0–80 huruf) | ya |
| `held_on` | teks (1–10 huruf) | ya |
| `method` | `mean` atau `trimmed` | ya |

### `DELETE /api/events/:id` 🛡️

Hapus lomba yang belum punya nilai. Riwayatnya tetap disimpan.

### `POST /api/events/:id/categories` 🛡️

Tambah kategori. Kategori berbobot 0 punya peringkat sendiri tetapi tidak ikut juara umum.

| Isian | Bentuk | Wajib |
|---|---|---|
| `name` | teks (1–60 huruf) | ya |
| `weight` | bilangan (0–1000) | ya |

### `PUT /api/categories/:id` 🛡️

Ubah nama atau bobot kategori.

| Isian | Bentuk | Wajib |
|---|---|---|
| `name` | teks (1–60 huruf) | ya |
| `weight` | bilangan (0–1000) | ya |

### `DELETE /api/categories/:id` 🛡️

Hapus kategori yang belum punya nilai, beserta aspeknya.

### `POST /api/categories/:id/aspects` 🛡️

Tambah aspek penilaian. Pilihan nilainya dari `min` sampai `max` tiap `step`, paling banyak 21 pilihan.

| Isian | Bentuk | Wajib |
|---|---|---|
| `name` | teks (1–60 huruf) | ya |
| `weight` | bilangan (1–1000) | ya |
| `min` | bilangan (0–1000) | ya |
| `max` | bilangan (1–1000) | ya |
| `step` | bilangan (1–1000) | ya |

### `PUT /api/aspects/:id` 🛡️

Ubah aspek. Rentang nilai tidak bisa diubah lagi setelah ada nilai masuk.

| Isian | Bentuk | Wajib |
|---|---|---|
| `name` | teks (1–60 huruf) | ya |
| `weight` | bilangan (1–1000) | ya |
| `min` | bilangan (0–1000) | ya |
| `max` | bilangan (1–1000) | ya |
| `step` | bilangan (1–1000) | ya |

### `DELETE /api/aspects/:id` 🛡️

Hapus aspek yang belum punya nilai.

### `PUT /api/aspects/:id/judges/:judge` 🛡️

Tugaskan juri ke sebuah aspek. Lembar juri itu yang sudah diserahkan terbuka lagi, karena tugasnya bertambah.

### `DELETE /api/aspects/:id/judges/:judge` 🛡️

Lepas juri dari sebuah aspek. Nilainya tetap disimpan tetapi tidak dihitung lagi, untuk semua peserta.

### `POST /api/events/:id/draw` 🛡️

Acak nomor undian semua peserta.

### `POST /api/events/:id/open` 🛡️

Mulai penilaian. Susunan dan bobot terkunci, dan juri bisa mengisi.

### `POST /api/events/:id/pause` 🛡️

Kembalikan ke persiapan, misalnya karena seorang juri berhalangan. Semua pengumuman harus ditarik dulu.

| Isian | Bentuk | Wajib |
|---|---|---|
| `reason` | teks (5–200 huruf) | ya |

## Peserta dan penilaian

### `GET /api/events/:id/progress` 📋

Lembar mana yang sudah diisi dan diserahkan. Isi nilainya tidak ikut dikirim.

### `POST /api/participants/:id/unlock` 🛡️

Buka kunci lembar seorang juri untuk peserta ini. Alasannya masuk riwayat.

| Isian | Bentuk | Wajib |
|---|---|---|
| `judge` | bilangan (1–9007199254740991) | ya |
| `reason` | teks (5–200 huruf) | ya |

### `POST /api/events/:id/participants` 📋

Tambah peserta. Hanya selama persiapan.

| Isian | Bentuk | Wajib |
|---|---|---|
| `number` | bilangan (1–999) | ya |
| `name` | teks (1–60 huruf) | ya |
| `origin` | teks (0–80 huruf) | ya |

### `PUT /api/participants/:id` 📋

Perbaiki nomor, nama, atau asal peserta. Selama penilaian berjalan, nomornya tidak bisa diubah.

| Isian | Bentuk | Wajib |
|---|---|---|
| `number` | bilangan (1–999) | ya |
| `name` | teks (1–60 huruf) | ya |
| `origin` | teks (0–80 huruf) | ya |

### `DELETE /api/participants/:id` 📋

Hapus peserta yang belum punya nilai. Hanya selama persiapan.

### `PUT /api/participants/:id/absent` 📋

Tandai peserta tidak tampil atau gugur, atau batalkan tandanya. Yang ditandai tidak ikut dihitung.

| Isian | Bentuk | Wajib |
|---|---|---|
| `absent` | ya/tidak | ya |
| `reason` | teks (5–200 huruf) | ya |

### `GET /api/events/:id/deductions` 📋

Semua pengurangan nilai di lomba ini.

### `POST /api/participants/:id/deductions` 📋

Kurangi nilai peserta di satu kategori: waktu (`time`), garis (`line`), jumlah (`count`), atau lainnya.

| Isian | Bentuk | Wajib |
|---|---|---|
| `category` | bilangan (1–9007199254740991) | ya |
| `kind` | `time` atau `line` atau `count` atau `other` | ya |
| `points` | bilangan (1–1000) | ya |
| `reason` | teks (5–200 huruf) | ya |

### `POST /api/deductions/:id/cancel` 📋

Batalkan pengurangan. Catatan pengurangan dan alasan pembatalannya tetap ada di riwayat.

| Isian | Bentuk | Wajib |
|---|---|---|
| `reason` | teks (5–200 huruf) | ya |

## Hasil dan pengumuman

### `GET /api/events/:id/announcements` 🛡️

Yang sudah diumumkan. `stale` berarti hasil sekarang berbeda dari yang tampil di papan.

### `POST /api/categories/:id/announce` 🛡️

Umumkan nilai satu peserta di kategori ini, atau semua yang sudah lengkap bila `participant` null.

| Isian | Bentuk | Wajib |
|---|---|---|
| `participant` | bilangan (1–9007199254740991) atau null | ya |

### `POST /api/categories/:id/withdraw` 🛡️

Tarik pengumuman satu peserta, atau seluruh kategori bila `participant` null.

| Isian | Bentuk | Wajib |
|---|---|---|
| `participant` | bilangan (1–9007199254740991) atau null | ya |
| `reason` | teks (5–200 huruf) | ya |

### `POST /api/events/:id/announce` 🛡️

Umumkan juara umum. Semua nilai harus sudah lengkap.

### `POST /api/events/:id/withdraw` 🛡️

Tarik pengumuman juara umum.

| Isian | Bentuk | Wajib |
|---|---|---|
| `reason` | teks (5–200 huruf) | ya |

### `GET /api/events/:id/recap` 🛡️

Rekap lengkap: nilai tiap juri, nilai yang dibuang, pengurangan, dan peringkat. Hanya lembar yang sudah diserahkan yang dihitung.

### `GET /api/events/:id/recap/csv` 🛡️

Unduh peringkat tiap kategori dan juara umum sebagai CSV.

### `GET /api/events/:id/scores/csv` 🛡️

Unduh nilai mentah tiap juri sebagai CSV. Bisa dibaca simulasi/bandingkan-berkas.js.

### `GET /api/events/:id/history` 🛡️

Riwayat perubahan, dari yang terbaru, 100 baris sekali ambil. `before` adalah nomor baris terakhir yang sudah dibaca.

| Isian | Bentuk | Wajib |
|---|---|---|
| `participant` | bilangan (1–9007199254740991) | tidak |
| `before` | bilangan (1–9007199254740991) | tidak |

## Berita acara

### `GET /api/events/:id/certificates` 🛡️

Semua berita acara lomba ini, termasuk yang sudah dibatalkan.

### `POST /api/events/:id/seal` 🛡️

Sahkan hasil: terbitkan berita acara dan kunci semua nilai.

### `POST /api/events/:id/unseal` 🛡️

Batalkan pengesahan. Berita acara lamanya tetap disimpan dan ditandai batal.

| Isian | Bentuk | Wajib |
|---|---|---|
| `reason` | teks (5–200 huruf) | ya |

### `GET /api/certificates/:id` 🛡️

Isi satu berita acara.

### `GET /api/certificates/:id/text` 🛡️

Unduh berita acara sebagai teks. `sha256sum` atas berkas ini menghasilkan sidiknya.

## Pengelolaan akun

### `GET /api/manage/users` 🛡️

Semua akun.

### `POST /api/manage/users` 🛡️

Buat akun. Jawabannya memuat kode sekali pakai yang berlaku tiga hari. Perannya tidak bisa diubah lagi.

| Isian | Bentuk | Wajib |
|---|---|---|
| `username` | teks (3–32 huruf) | ya |
| `name` | teks (1–60 huruf) | ya |
| `role` | `judge` atau `operator` atau `admin` | ya |

### `PUT /api/manage/users/:id` 🛡️

Aktifkan atau nonaktifkan akun. Akun yang dinonaktifkan langsung keluar.

| Isian | Bentuk | Wajib |
|---|---|---|
| `active` | ya/tidak | ya |

### `POST /api/manage/users/:id/code` 🛡️

Terbitkan kode baru untuk orang yang lupa kata sandi. Kata sandi dan sesi lamanya langsung tidak berlaku.

### `GET /api/manage/audit` 🛡️

Catatan audit akun terbaru.

| Isian | Bentuk | Wajib |
|---|---|---|
| `limit` | bilangan (1–500) | tidak |
