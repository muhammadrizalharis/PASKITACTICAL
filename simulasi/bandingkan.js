/**
 * Kapan "buang nilai tertinggi dan terendah" mengubah juara? Tabelnya ditulis ke docs/PERHITUNGAN.md.
 *
 *   npm run simulasi                  hitung dan tulis
 *   npm run simulasi -- --periksa     gagal bila tabel di dokumen sudah usang
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { jalankan } from './lomba.js'
import { SKENARIO } from './skenario.js'

const BERKAS = new URL('../docs/PERHITUNGAN.md', import.meta.url)
const AWAL = '<!-- simulasi:awal -->'
const AKHIR = '<!-- simulasi:akhir -->'
const JURI = [3, 5, 7]
const BANYAK = 1000

const persen = (jumlah) => `${((100 * jumlah) / BANYAK).toFixed(1).replace('.', ',')}%`

export function susunTabel() {
  const baris = SKENARIO.flatMap((skenario) => JURI.map((juri) => {
    // Benihnya sama di semua skenario, jadi yang berbeda hanya gangguannya.
    const { berbeda, mean, trimmed } = jalankan({ juri, skenario, banyak: BANYAK, benih: 2026 + juri })
    return `| ${skenario.nama} | ${juri} | ${persen(berbeda)} | ${persen(mean)} | ${persen(trimmed)} |`
  }))
  return [
    '| Keadaan | Juri per aspek | Juaranya berbeda | Yang terbaik menang: rata-rata | Yang terbaik menang: buang tertinggi-terendah |',
    '|---|---|---|---|---|',
    ...baris,
  ].join('\n')
}

/** Dokumen dengan tabel baru di antara kedua tandanya. */
export function perbarui(dokumen, tabel) {
  const [sebelum, sisa] = dokumen.split(AWAL)
  const sesudah = sisa?.split(AKHIR)[1]
  if (sesudah === undefined) throw new Error(`Tanda ${AWAL} dan ${AKHIR} tidak ada di dokumen.`)
  return `${sebelum}${AWAL}\n${tabel}\n${AKHIR}${sesudah}`
}

export const bacaDokumen = () => readFileSync(BERKAS, 'utf8')

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const lama = bacaDokumen()
  const baru = perbarui(lama, susunTabel())
  if (!process.argv.includes('--periksa')) writeFileSync(BERKAS, baru)
  else if (baru !== lama) {
    console.error('Tabel simulasi di docs/PERHITUNGAN.md sudah usang. Jalankan: npm run simulasi')
    process.exitCode = 1
  }
}
