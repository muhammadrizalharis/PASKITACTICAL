/**
 * Hitung ulang lomba sungguhan dengan kedua cara, dari CSV yang diunduh di halaman Rekap.
 *
 *   node simulasi/bandingkan-berkas.js nilai-lomba-1.csv [peringkat-lomba-1.csv]
 *
 * Berkas kedua dipakai untuk mengambil pengurangan nilainya. Tanpa berkas itu, pengurangan dianggap tidak ada.
 */
import { readFileSync } from 'node:fs'
import { decimal } from '../shared/fraction.ts'
import { MIN_TRIMMED } from '../server/src/scoring/calculate.ts'
import { computeStandings } from '../server/src/scoring/recap.ts'
import { bacaCsv } from './csv.js'

/** Susun lomba seperti yang ada di basis data, dari baris-baris CSV. */
export function dariCsv(nilai, peringkat = []) {
  const nomorJuri = new Map([...new Set(nilai.map(({ juri }) => juri))].map((juri, i) => [juri, i + 1]))
  const kategori = [...Map.groupBy(nilai, (baris) => baris.kategori)].map(([name, isi], i) => ({
    id: i + 1,
    name,
    weight: Number(isi[0].bobot_kategori),
    aspects: [...Map.groupBy(isi, ({ aspek }) => aspek)].map(([aspek, baris], j) => ({
      id: (i + 1) * 1000 + j,
      name: aspek,
      weight: Number(baris[0].bobot_aspek),
      judges: [...new Set(baris.map(({ juri }) => juri))].map((juri) => ({ id: nomorJuri.get(juri), name: juri })),
    })),
  }))
  const peserta = new Map(nilai.map(({ nomor, peserta }) => [Number(nomor), peserta]))
  const idAspek = new Map(kategori.flatMap(({ name, aspects }) => aspects.map((aspek) => [`${name}\n${aspek.name}`, aspek.id])))
  return {
    event: { categories: kategori, participants: [...peserta].map(([number, name]) => ({ id: number, number, name, absent: false })) },
    scores: nilai.map((baris) => ({
      participant_id: Number(baris.nomor),
      aspect_id: idAspek.get(`${baris.kategori}\n${baris.aspek}`),
      judge_id: nomorJuri.get(baris.juri),
      value: Number(baris.nilai),
    })),
    submitted: [...peserta.keys()].flatMap((participant_id) => [...nomorJuri.values()].map((judge_id) => ({ participant_id, judge_id }))),
    deductions: peringkat.flatMap(({ bagian, nomor, pengurangan }) => {
      const category = kategori.find(({ name }) => name === bagian)
      return category ? [{ participant_id: Number(nomor), category_id: category.id, points: Number(pengurangan) }] : []
    }),
  }
}

/** Peringkat tiap peserta menurut kedua cara, per kategori lalu juara umum. */
export function bandingkan(lomba) {
  const [rata, buang] = ['mean', 'trimmed'].map((method) => {
    const { categories, overall } = computeStandings({ ...lomba, event: { ...lomba.event, method } })
    return [...categories.map(({ category, results }) => [category.name, results]), ...(overall ? [['Juara umum', overall]] : [])]
  })
  return rata.map(([bagian, hasil], i) => {
    const lain = new Map(buang[i][1].map((baris) => [baris.participant_id, baris]))
    return {
      bagian,
      baris: hasil.map((baris) => {
        const pasangan = lain.get(baris.participant_id)
        const { number, name } = lomba.event.participants.find(({ id }) => id === baris.participant_id)
        return { nomor: number, peserta: name, rata: [baris.rank, decimal(baris.score)], buang: [pasangan.rank, decimal(pasangan.score)], berubah: pasangan.rank !== baris.rank }
      }),
    }
  })
}

function tulis(tabel) {
  for (const { bagian, baris } of tabel) {
    console.log(`\n${bagian}\n${'No'.padEnd(5)}${'Peserta'.padEnd(34)}${'Rata-rata'.padEnd(16)}Buang tertinggi-terendah`)
    for (const { nomor, peserta, rata, buang, berubah } of baris) {
      const kolom = ([peringkat, nilai]) => `${String(peringkat).padStart(2)}. ${nilai}`
      console.log(`${String(nomor).padEnd(5)}${peserta.slice(0, 32).padEnd(34)}${kolom(rata).padEnd(16)}${kolom(buang)}${berubah ? '   <- berubah' : ''}`)
    }
  }
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const [nilai, peringkat] = process.argv.slice(2).map((berkas) => bacaCsv(readFileSync(berkas, 'utf8')))
  if (!nilai) {
    console.error('Pakai: node simulasi/bandingkan-berkas.js nilai-lomba-1.csv [peringkat-lomba-1.csv]')
    process.exit(1)
  }
  const lomba = dariCsv(nilai, peringkat)
  const kurang = lomba.event.categories.flatMap(({ aspects }) => aspects).find(({ judges }) => judges.length < MIN_TRIMMED)
  if (kurang) {
    console.error(`Aspek ${kurang.name} hanya punya ${kurang.judges.length} juri. Membuang tertinggi-terendah butuh paling sedikit ${MIN_TRIMMED}.`)
    process.exit(1)
  }
  tulis(bandingkan(lomba))
}
