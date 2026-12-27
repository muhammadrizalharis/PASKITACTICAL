/**
 * Keadaan yang dibandingkan. `ganggu` mengubah nilai yang sudah diberikan juri, sebelum dibulatkan ke pilihan resmi.
 * `nilai[peserta][aspek][juri]`, dan `mutu[peserta]` adalah kemampuan sebenarnya yang tidak pernah diketahui panitia.
 */
export const SKENARIO = [
  {
    nama: 'Semua juri wajar',
    arti: 'Juri hanya berbeda pendapat secara acak.',
    ganggu() {},
  },
  {
    nama: 'Satu juri memihak',
    arti: 'Seorang juri menambah 12 di semua aspek untuk satu peserta yang bukan terbaik.',
    ganggu({ nilai, mutu, acak }) {
      const terbaik = mutu.indexOf(Math.max(...mutu))
      const titipan = (terbaik + 1 + acak.bulat(mutu.length - 1)) % mutu.length
      tambah(nilai, titipan, 0, 12)
    },
  },
  {
    nama: 'Satu juri menjatuhkan',
    arti: 'Seorang juri mengurangi 12 di semua aspek untuk peserta terbaik.',
    ganggu({ nilai, mutu }) {
      tambah(nilai, mutu.indexOf(Math.max(...mutu)), 0, -12)
    },
  },
  {
    nama: 'Satu juri murah hati',
    arti: 'Seorang juri menambah 8 untuk semua peserta.',
    ganggu({ nilai }) {
      for (const peserta of nilai.keys()) tambah(nilai, peserta, 0, 8)
    },
  },
  {
    nama: 'Satu salah tekan',
    arti: 'Satu nilai dari seluruh lomba tercatat 60, nilai terendah.',
    ganggu({ nilai, acak }) {
      const aspek = nilai[acak.bulat(nilai.length)]
      const baris = aspek[acak.bulat(aspek.length)]
      baris[acak.bulat(baris.length)] = 60
    },
  },
]

function tambah(nilai, peserta, juri, selisih) {
  for (const baris of nilai[peserta]) baris[juri] += selisih
}
