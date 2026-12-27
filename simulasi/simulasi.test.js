import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { placingsCsv, scoresCsv } from '../server/src/results/routes.ts'
import { recapitulate } from '../server/src/scoring/recap.ts'
import { pembangkit } from './acak.js'
import { bandingkan, dariCsv } from './bandingkan-berkas.js'
import { bacaDokumen, perbarui, susunTabel } from './bandingkan.js'
import { bacaCsv } from './csv.js'
import { juara } from './lomba.js'

test('tabel simulasi di docs/PERHITUNGAN.md sama dengan hasil menjalankannya sekarang', () => {
  const dokumen = bacaDokumen()
  assert.equal(dokumen, perbarui(dokumen, susunTabel()), 'Jalankan: npm run simulasi')
})

test('angka simulasi yang dikutip README sama dengan tabelnya', () => {
  const berbeda = (keadaan) => new RegExp(`\\| ${keadaan} \\| 5 \\| ([\\d,]+%)`).exec(bacaDokumen())[1]
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  assert.ok(readme.includes(`pada ${berbeda('Semua juri wajar')} lomba`))
  assert.ok(readme.includes(`menjadi ${berbeda('Satu juri menjatuhkan')}.`))
})

test('memperbarui tabel tidak menyentuh bagian lain dokumen', () => {
  const dokumen = 'atas\n<!-- simulasi:awal -->\nlama\n<!-- simulasi:akhir -->\nbawah\n'
  assert.equal(perbarui(dokumen, 'baru'), dokumen.replace('lama', 'baru'))
  assert.throws(() => perbarui('tanpa tanda', 'baru'), /tidak ada di dokumen/)
})

test('pembangkit acak selalu memberi urutan yang sama untuk benih yang sama', () => {
  const [pertama, kedua, lain] = [7, 7, 8].map((benih) => {
    const acak = pembangkit(benih)
    return Array.from({ length: 1000 }, acak.pecahan)
  })
  assert.deepEqual(pertama, kedua)
  assert.notDeepEqual(pertama, lain)
  assert.ok(pertama.every((nilai) => nilai >= 0 && nilai < 1))
  const rata = pertama.reduce((a, b) => a + b) / pertama.length
  assert.ok(Math.abs(rata - 0.5) < 0.05)
})

test('juara sama di kedua cara bila semua juri sepakat', () => {
  const sepakat = [70, 90, 80].map((nilai) => Array.from({ length: 3 }, () => Array(5).fill(nilai)))
  assert.deepEqual([juara(sepakat, 'mean'), juara(sepakat, 'trimmed')], [[1], [1]])
  // Satu juri memberi 100 di mana-mana untuk peserta ketiga: hanya rata-rata biasa yang goyah.
  const dekat = [[86, 86, 86, 86, 86], [84, 84, 84, 84, 100]].map((baris) => Array.from({ length: 3 }, () => baris))
  assert.deepEqual([juara(dekat, 'mean'), juara(dekat, 'trimmed')], [[1], [0]])
})

const NILAI = `kategori,bobot_kategori,aspek,bobot_aspek,nomor,peserta,juri,nilai,dihitung
${[[1, '"Pasukan ""A"", Satu"', [80, 85, 75, 100], [70, 80, 75, 75]], [2, 'Pasukan B', [80, 80, 80, 80], [80, 75, 80, 80]]]
  .flatMap(([nomor, peserta, ...aspek]) => aspek.flatMap((nilai, a) => nilai.map((n, j) => `PBB,1,Aspek ${a + 1},${3 - a},${nomor},${peserta},juri-${j + 1},${n},ya`)))
  .join('\r\n')}\r\n`
const PERINGKAT = 'bagian,peringkat,nomor,peserta,asal,pengurangan,nilai_akhir,pecahan_tepat,keterangan\r\nPBB,1,1,A,,2,79,79,\r\nPBB,2,2,B,,1,78.5,157 per 2,\r\nJuara umum,1,1,A,,2,79,79,\r\n'

test('berkas CSV: contoh hitungan tangan di dokumen memberi juara yang berbeda', () => {
  const [pbb, umum] = bandingkan(dariCsv(bacaCsv(NILAI), bacaCsv(PERINGKAT)))
  assert.deepEqual([pbb.bagian, umum.bagian], ['PBB', 'Juara umum'])
  assert.deepEqual(pbb.baris.map(({ peserta, rata, buang, berubah }) => [peserta, rata, buang, berubah]), [
    ['Pasukan "A", Satu', [1, '79,000'], [2, '77,500'], true],
    ['Pasukan B', [2, '78,500'], [1, '79,000'], true],
  ])
})

test('CSV yang ditulis aplikasi bisa dibaca kembali menjadi hasil yang sama', () => {
  const asal = dariCsv(bacaCsv(NILAI), bacaCsv(PERINGKAT))
  const lengkap = { ...asal, event: { ...asal.event, method: 'trimmed' } }
  for (const { aspects } of lengkap.event.categories) for (const { judges } of aspects) for (const juri of judges) juri.username = juri.name
  const rekap = recapitulate(lengkap)
  const kembali = dariCsv(bacaCsv(scoresCsv(rekap)), bacaCsv(placingsCsv(rekap)))
  assert.deepEqual(bandingkan(kembali), bandingkan(asal))
})

test('perintah baris: menandai yang berubah, dan menolak juri yang kurang dari tiga', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'paski-uji-'))
  t.after(() => rmSync(folder, { recursive: true }))
  const jalankan = (isi) => {
    writeFileSync(join(folder, 'nilai.csv'), isi)
    writeFileSync(join(folder, 'peringkat.csv'), PERINGKAT)
    return spawnSync(process.execPath, [fileURLToPath(new URL('bandingkan-berkas.js', import.meta.url)), join(folder, 'nilai.csv'), join(folder, 'peringkat.csv')], { encoding: 'utf8' })
  }
  assert.match(jalankan(NILAI).stdout, /Pasukan B +2\. 78,500 +1\. 79,000 {3}<- berubah/)
  const dua = jalankan(NILAI.split('\r\n').filter((baris) => !/juri-[34],/.test(baris)).join('\r\n'))
  assert.deepEqual([dua.status, dua.stdout], [1, ''])
  assert.match(dua.stderr, /hanya punya 2 juri/)
})
