/**
 * Hitungan nilai satu peserta. Semuanya fungsi murni: tidak membaca basis data, jam, atau urutan masukan.
 * Penjelasan dan contoh hitungan tangannya ada di docs/PERHITUNGAN.md.
 */
import type { Method } from '../../../shared/api.ts'
import { add, divide, fraction, multiply, subtract, sum, ZERO, type Fraction } from '../../../shared/fraction.ts'

/** Dengan kurang dari tiga nilai, membuang yang tertinggi dan terendah tidak menyisakan apa pun. */
export const MIN_TRIMMED = 3

export interface Mark {
  judge: number
  value: number
}

interface Weighted {
  id: number
  weight: number
}

export interface AspectScore {
  id: number
  marks: Mark[]
  /** Juri yang nilainya tidak ikut dihitung. */
  dropped: number[]
  score: Fraction
}

export interface CategoryScore {
  aspects: AspectScore[]
  deduction: Fraction
  score: Fraction
}

/** Gabungkan nilai beberapa juri untuk satu aspek. */
export function combine(marks: Mark[], method: Method): Pick<AspectScore, 'dropped' | 'score'> {
  if (marks.length < (method === 'trimmed' ? MIN_TRIMMED : 1)) throw new RangeError('Nilai juri belum cukup.')
  const sorted = marks.toSorted((a, b) => a.value - b.value || a.judge - b.judge)
  const counted = method === 'trimmed' ? sorted.slice(1, -1) : sorted
  return {
    dropped: method === 'trimmed' ? [sorted[0]!.judge, sorted.at(-1)!.judge] : [],
    score: fraction(counted.reduce((total, { value }) => total + value, 0), counted.length),
  }
}

/** Rata-rata berbobot: jumlah (bobot × nilai) dibagi jumlah bobot. */
export function weightedMean(items: { weight: number; score: Fraction }[]): Fraction {
  const weights = items.reduce((total, { weight }) => total + weight, 0)
  return divide(sum(items.map(({ weight, score }) => multiply(fraction(weight), score))), fraction(weights))
}

/** Nilai satu peserta di satu kategori, setelah dikurangi pelanggarannya. */
export function scoreCategory(
  aspects: Weighted[], marks: ReadonlyMap<number, Mark[]>, deduction: number, method: Method,
): CategoryScore {
  const scored = aspects.map(({ id, weight }) => {
    const given = marks.get(id) ?? []
    return { id, weight, marks: given, ...combine(given, method) }
  })
  return { aspects: scored, deduction: fraction(deduction), score: subtract(weightedMean(scored), fraction(deduction)) }
}

/** Nilai juara umum: rata-rata berbobot nilai kategori. Kategori berbobot nol tidak ikut. */
export function scoreOverall(categories: (Weighted & CategoryScore)[]): Pick<CategoryScore, 'deduction' | 'score'> {
  const counted = categories.filter(({ weight }) => weight > 0)
  return { deduction: counted.map(({ deduction }) => deduction).reduce(add, ZERO), score: weightedMean(counted) }
}

/** Urutan pemakaian sebagai pemecah seri: bobot terbesar dulu, lalu yang lebih dulu dibuat. */
export const byWeight = <T extends Weighted>(items: T[]) =>
  items.filter(({ weight }) => weight > 0).toSorted((a, b) => b.weight - a.weight || a.id - b.id)
