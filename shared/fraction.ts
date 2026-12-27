/**
 * Pecahan tepat. Semua nilai lomba dihitung dengan ini, jadi tidak ada selisih pembulatan:
 * pembulatan hanya terjadi saat angka ditulis ke layar atau kertas.
 */
export interface Fraction {
  /** Pembilang. */
  readonly n: bigint
  /** Penyebut, selalu positif dan sudah disederhanakan. */
  readonly d: bigint
}

const abs = (value: bigint) => (value < 0n ? -value : value)

function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b]
  return a
}

export function fraction(n: number | bigint, d: number | bigint = 1n): Fraction {
  const top = BigInt(n)
  const bottom = BigInt(d)
  if (bottom === 0n) throw new RangeError('Penyebut tidak boleh nol.')
  const shared = gcd(abs(top), abs(bottom)) * (bottom < 0n ? -1n : 1n)
  return { n: top / shared, d: bottom / shared }
}

export const ZERO = fraction(0)

export const add = (a: Fraction, b: Fraction) => fraction(a.n * b.d + b.n * a.d, a.d * b.d)
export const subtract = (a: Fraction, b: Fraction) => fraction(a.n * b.d - b.n * a.d, a.d * b.d)
export const multiply = (a: Fraction, b: Fraction) => fraction(a.n * b.n, a.d * b.d)
export const divide = (a: Fraction, b: Fraction) => fraction(a.n * b.d, a.d * b.n)
export const sum = (values: Fraction[]) => values.reduce(add, ZERO)

/** Negatif bila a lebih kecil, positif bila a lebih besar, dan nol bila persis sama. */
export function compare(a: Fraction, b: Fraction): number {
  const difference = a.n * b.d - b.n * a.d
  return difference < 0n ? -1 : difference > 0n ? 1 : 0
}

/** Bentuk yang disimpan dan dikirim, misalnya `250/3` atau `-2`. */
export const write = ({ n, d }: Fraction) => (d === 1n ? String(n) : `${n}/${d}`)

export function read(text: string): Fraction {
  const [n = '', d = '1'] = text.split('/')
  return fraction(BigInt(n), BigInt(d))
}

/** Angka desimal untuk dibaca orang. Setengah dibulatkan menjauhi nol. */
export function decimal({ n, d }: Fraction, places = 3, separator = ','): string {
  const scale = 10n ** BigInt(places)
  const rounded = (abs(n) * scale * 2n + d) / (d * 2n)
  const sign = n < 0n && rounded > 0n ? '-' : ''
  const fractional = String(rounded % scale).padStart(places, '0')
  return `${sign}${rounded / scale}${places ? separator + fractional : ''}`
}
