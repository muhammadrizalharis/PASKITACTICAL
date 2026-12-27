/** Menjalankan lomba tiruan dengan fungsi hitung yang sama dengan aplikasinya. */
import { fraction } from '../shared/fraction.ts'
import { scoreCategory } from '../server/src/scoring/calculate.ts'
import { rank } from '../server/src/scoring/rank.ts'
import { pembangkit } from './acak.js'

export const PESERTA = 10
/** Bobot tiga aspek dalam satu kategori. */
export const ASPEK = [40, 35, 25].map((weight, i) => ({ id: i + 1, weight }))

const CARA = ['mean', 'trimmed']
const terdekat = (nilai) => Math.min(100, Math.max(60, 2 * Math.round(nilai / 2)))

/** Nilai mentah satu lomba, dan nomor peserta yang sebenarnya terbaik. */
function buatLomba(juri, skenario, acak) {
  const kemampuan = Array.from({ length: PESERTA }, () => {
    const umum = acak.normal(80, 4)
    return ASPEK.map(() => acak.normal(umum, 2))
  })
  const mutu = kemampuan.map((aspek) => aspek.reduce((jumlah, nilai, i) => jumlah + nilai * ASPEK[i].weight, 0))
  const nilai = kemampuan.map((aspek) => aspek.map((tengah) => Array.from({ length: juri }, () => acak.normal(tengah, 3))))
  skenario.ganggu({ nilai, mutu, acak })
  return { nilai: nilai.map((aspek) => aspek.map((baris) => baris.map(terdekat))), terbaik: mutu.indexOf(Math.max(...mutu)) }
}

/** Nomor para juara pertama. Bisa lebih dari satu bila seri. */
export function juara(nilai, cara) {
  const peserta = nilai.map((aspek, participant_id) => {
    const marks = new Map(aspek.map((baris, i) => [ASPEK[i].id, baris.map((value, judge) => ({ judge, value }))]))
    const { score, aspects } = scoreCategory(ASPEK, marks, 0, cara)
    return { participant_id, keys: [score, fraction(0), ...aspects.map((aspek) => aspek.score)] }
  })
  return rank(peserta, []).filter(({ rank }) => rank === 1).map(({ participant_id }) => participant_id)
}

/** Jalankan `banyak` lomba dan hitung seberapa sering dua cara hitung itu berbeda. */
export function jalankan({ juri, skenario, banyak, benih }) {
  const acak = pembangkit(benih)
  const hasil = { berbeda: 0, mean: 0, trimmed: 0 }
  for (let i = 0; i < banyak; i++) {
    const { nilai, terbaik } = buatLomba(juri, skenario, acak)
    const [rata, buang] = CARA.map((cara) => juara(nilai, cara))
    if (rata.join() !== buang.join()) hasil.berbeda++
    if (rata.includes(terbaik)) hasil.mean++
    if (buang.includes(terbaik)) hasil.trimmed++
  }
  return hasil
}
