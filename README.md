<div align="center">

<img src="docs/assets/logo-mark.png" alt="Paskitactical" width="130" />

# Paskitactical

### Penilaian &amp; rekapitulasi lomba baris-berbaris — **edisi terbuka.**

Juri menilai dari HP, panitia mengumumkan, penonton melihat papan skor,<br/>
dan hasil akhirnya bisa **diperiksa siapa pun** lewat sidik SHA-256.

<br/>

![Node.js](https://img.shields.io/badge/Node.js-24-5FA04E?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38BDF8?logo=tailwindcss&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-22C55E)

**[✨ Fitur](#-fitur)** · **[🧮 Cara Hitung](#-cara-perhitungan)** · **[⚡ Mulai Cepat](#-mulai-cepat)** · **[🏗️ Arsitektur](#️-arsitektur)** · **[🔐 Keamanan](#-keamanan)**

</div>

---

**Paskitactical** membantu panitia lomba keterampilan baris-berbaris (LKBB) menghitung nilai, dari lembar juri sampai
juara umum. Repositori ini adalah **edisi terbuka**, ditulis terpisah dari awal supaya cara kerjanya mudah dipelajari dan
diperiksa. Ia berjalan di komputer sendiri, tanpa layanan luar dan tanpa kunci API.

<img src="docs/assets/papan.png" width="100%" alt="Papan skor dengan peringkat, nama pasukan, dan nilai besar" />

### Bedanya dengan versi asli

| | Edisi terbuka ini | Versi asli |
|---|---|---|
| **Kode** | Terbuka, di repositori ini | Privat |
| **Jenis lomba** | Baris-berbaris: kategori dan aspek berbobot | Lomba apa pun yang bernilai angka, dengan rubrik bebas |
| **Pengisi nilai** | Juri, langsung di HP | Operator, menyalin dari lembar juri |
| **Gabungan nilai juri** | Rata-rata, atau buang tertinggi-terendah | Dijumlahkan |
| **Data** | Satu berkas SQLite | PostgreSQL |

<br/>

## ✨ Fitur

| | |
|---|---|
| 📱 **Lembar nilai di HP** | Tombol besar, tersimpan otomatis. Saat koneksi putus, juri tetap bisa menilai, dan kiriman ulang tidak menggandakan nilai. |
| 🔒 **Terkunci setelah diserahkan** | Juri hanya melihat nilainya sendiri. Hanya panitia yang bisa membuka kunci, dengan alasan yang tercatat. |
| 🧮 **Hitungan tepat** | Memakai pecahan bilangan bulat, jadi tidak ada selisih pembulatan. Nilai yang sama dipisahkan dengan aturan yang berurutan. |
| 📺 **Papan skor langsung** | Diperbarui lewat SSE. Nilai yang belum diumumkan tidak ada di jawaban API mana pun untuk penonton. |
| 🧾 **Berita acara bersidik** | Hasil akhir mendapat sidik SHA-256. Perubahan setelah pengesahan terlihat di halaman Periksa. |
| 🕘 **Riwayat** | Setiap perubahan nilai, pengurangan, dan pengumuman, beserta pelaku dan alasannya. |
| 📤 **Rekap** | Tampilan cetak dan CSV, dengan nilai juri yang dibuang ditandai. |
| 🧪 **Pembanding aturan** | Simulasi yang menunjukkan kapan membuang nilai tertinggi-terendah mengubah juara. |

<table>
<tr>
<td width="28%"><img src="docs/assets/juri.png" alt="Lembar nilai juri di HP" /></td>
<td width="72%"><img src="docs/assets/rekap.png" alt="Rekap dengan nilai yang dibuang dicoret" /><br/><br/><img src="docs/assets/pantauan.png" alt="Pantauan lembar yang sudah diserahkan" /></td>
</tr>
</table>

<br/>

## 🧮 Cara perhitungan

```
Nilai aspek    = rata-rata nilai juri, atau tanpa satu tertinggi dan satu terendah
Nilai kategori = Σ (bobot aspek × nilai aspek) ÷ Σ bobot aspek − pengurangan
Juara umum     = Σ (bobot kategori × nilai kategori) ÷ Σ bobot kategori
```

```mermaid
flowchart TD
    A["Juri mengisi dan menyerahkan lembar"] --> B["Nilai aspek<br/>gabungan semua juri"]
    B --> C["Nilai kategori<br/>berbobot, dikurangi pelanggaran"]
    C --> D["Juara umum<br/>berbobot antar kategori"]
    C --> E{"Nilai sama?"}
    D --> E
    E --> F["1. pengurangan lebih sedikit<br/>2. aspek berbobot terbesar<br/>3. peringkat bersama, ditandai seri"]
```

Contoh hitungan tangan dan hasil simulasinya ada di [`docs/PERHITUNGAN.md`](docs/PERHITUNGAN.md). Dalam 1.000 lomba tiruan
dengan lima juri yang semuanya wajar, kedua cara hitung menghasilkan juara berbeda pada 5,8% lomba. Bila seorang juri
menjatuhkan peserta terbaik, angkanya menjadi 31,1%.

<br/>

## 👥 Peran &amp; akses

| Peran | Kewenangan |
|---|---|
| **Panitia** | Susunan lomba, akun, buka kunci, rekap, pengumuman, dan pengesahan. |
| **Operator** | Peserta, pengurangan, dan memantau lembar yang belum diserahkan, tanpa melihat nilainya. |
| **Juri** | Mengisi dan menyerahkan nilainya sendiri. |
| **Penonton** | Papan skor dan pemeriksaan sidik, tanpa akun. |

Tidak ada pendaftaran. Panitia membuat akun, dan pemiliknya mengaktifkannya dengan kode sekali pakai.

<br/>

## ⚡ Mulai cepat

Cukup dengan Docker:

```bash
git clone https://github.com/muhammadrizalharis/PASKITACTICAL.git
cd PASKITACTICAL
./scripts/mulai.sh panitia        # kata sandinya ditanyakan
```

Buka **http://localhost:8000**. Untuk mencoba dengan dua lomba dan orang karangan:

```bash
./scripts/mulai.sh --contoh       # kata sandi akunnya hanya ditampilkan sekali
```

Pengembangan tanpa Docker butuh Node.js 22.18 atau lebih baru: `./scripts/kembangkan.sh`.

> Bawaannya aplikasi hanya bisa dibuka dari komputer yang menjalankannya. Supaya HP juri bisa membukanya, ikuti
> [langkah memasang proksi HTTPS](docs/KEAMANAN.md#bila-ingin-dibuka-ke-jaringan).

<br/>

## 🏗️ Arsitektur

```mermaid
flowchart LR
    subgraph Publik["🌐 Tanpa akun"]
        Papan["Papan skor"]
        Cek["Periksa sidik"]
    end
    subgraph Petugas["🔐 Masuk"]
        Juri["Juri<br/>antrean nilai di HP"]
        Op["Operator"]
        Pan["Panitia"]
    end
    App["⚡ Server Node.js<br/>tanpa dependensi"]
    Hitung["🧮 scoring/<br/>fungsi murni"]
    DB[("SQLite")]

    Juri -->|"kunci idempoten"| App
    Op --> App
    Pan --> App
    App <--> DB
    App --> Hitung
    App -->|"SSE: salinan yang diumumkan"| Papan
    Cek --> App
```

| Lapisan | Teknologi |
|---|---|
| Tampilan | React 19, Vite 8, Tailwind CSS 4 |
| Server | Node.js: `node:http`, `node:sqlite`, `node:crypto` |
| Pengujian | `node:test`, Playwright |
| Pemasangan | Docker Compose |

<br/>

## 🔐 Keamanan

- Kata sandi disimpan sebagai hash scrypt. Token sesi dan kode sekali pakai hanya disimpan sidiknya.
- Setiap jalur API menyebut siapa yang boleh, dan pengujian mencoba semuanya dengan setiap peran.
- Pengujian kebocoran menjalankan lomba yang sama dengan nilai rahasia berbeda, dan memastikan jawaban untuk penonton,
  operator, dan juri lain tidak berbeda satu huruf pun.
- Container berjalan tanpa hak istimewa dan hanya bisa dibuka dari komputer itu sendiri.

Yang **belum** dilindungi, misalnya panitia yang tidak jujur, ditulis di [`docs/KEAMANAN.md`](docs/KEAMANAN.md).

<br/>

## 📚 Dokumentasi

| Dokumen | Isi |
|---|---|
| [Perhitungan](docs/PERHITUNGAN.md) | Rumus, contoh tangan, aturan seri, dan hasil simulasi |
| [Hari lomba](docs/HARI-LOMBA.md) | Urutan kerja panitia, dan yang dilakukan bila ada gangguan |
| [Panduan pengguna](docs/PANDUAN-PENGGUNA.md) | Penjelasan tiap halaman |
| [Arsitektur](docs/ARSITEKTUR.md) | Perjalanan sebuah nilai dan alasan rancangannya |
| [API](docs/API.md) | Semua jalur API |
| [Keamanan](docs/KEAMANAN.md) | Yang dilindungi dan yang belum |
| [Pengaturan](docs/PENGATURAN.md) | Variabel lingkungan dan batas |
| [Pengembangan](docs/PENGEMBANGAN.md) | Menjalankan, menguji, dan mengubah kode |

<br/>

## 📁 Struktur proyek

```
server/src/
  base/          akun, sesi, keamanan, basis data, dan peladen HTTP
  events/        lomba, kategori, aspek, juri, dan peserta
  judging/       lembar nilai, kunci, dan kemajuan
  scoring/       hitungan nilai dan peringkat
  results/       pengurangan, rekap, dan CSV
  board/         pengumuman dan papan skor langsung
  certificates/  berita acara dan sidiknya
server/tests/    pengujian server dan hitungan
web/src/         tampilan React
web/tests/       pengujian antrean nilai di HP
shared/          pecahan tepat dan bentuk data
simulasi/        pembanding aturan penilaian
contoh/          papan skor di terminal lewat SSE
e2e/             uji alur lewat peramban dan percobaan serangan
scripts/         memasang, memeriksa, dan mencadangkan
```

<br/>

## 🧪 Pengujian

```bash
./scripts/periksa.sh    # tipe, pengujian, tabel simulasi, dokumentasi API, dan dependensi
./scripts/uji-alur.sh   # alur lengkap dan percobaan serangan terhadap container
```

<br/>

## 🤝 Berkontribusi

Laporan masalah dan perbaikan dipersilakan. Baca [`CONTRIBUTING.md`](CONTRIBUTING.md) terlebih dahulu.
Untuk celah keamanan, ikuti [`SECURITY.md`](SECURITY.md).

<br/>

## 📄 Lisensi

| | |
|---|---|
| 🔓 **Kode di repositori ini** | Lisensi [MIT](LICENSE), bebas dipakai dan diubah. |
| 🔒 **Versi asli** | © 2026 Muhammad Rizal Haris. Privat, dan bukan bagian dari repositori ini. |
| 🏷️ **Nama &amp; logo** | Paskitactical dan logonya tetap milik pemiliknya, tidak termasuk lisensi MIT. |

<br/>

<div align="center">

Dibuat dengan ❤️ oleh **[Muhammad Rizal Haris](https://github.com/muhammadrizalharis)**

<sub>Paskitactical — satu sistem, dari lembar juri sampai berita acara.</sub>

</div>
