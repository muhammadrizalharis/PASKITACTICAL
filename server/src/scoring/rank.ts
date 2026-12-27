/** Peringkat dengan pemecah seri yang berurutan. */
import { compare, type Fraction } from '../../../shared/fraction.ts'

export interface Contender {
  participant_id: number
  /** Dibandingkan dari depan. Di semua tempat, yang lebih besar yang menang. */
  keys: Fraction[]
}

export interface Placing {
  rank: number
  /** Semua pembandingnya sama dengan peserta lain, jadi peringkatnya dipakai bersama. */
  tied: boolean
  /** Terisi bila nilai akhirnya sama dengan peserta di atasnya dan pembanding inilah yang memisahkan. */
  tie_break: string | null
}

const firstDifference = (a: Contender, b: Contender) => a.keys.findIndex((key, i) => compare(key, b.keys[i]!) !== 0)

/**
 * Peringkat 1, 2, 2, 4: peserta yang seri berbagi angka, dan angka sesudahnya dilompati.
 * `criteria` menamai tiap pembanding, dengan urutan yang sama seperti `keys`.
 */
export function rank<T extends Contender>(contenders: T[], criteria: string[]): (T & Placing)[] {
  const sorted = contenders.toSorted((a, b) => {
    const at = firstDifference(a, b)
    // Yang benar-benar seri diurutkan menurut nomornya, hanya supaya tampilannya tetap.
    return at < 0 ? a.participant_id - b.participant_id : compare(b.keys[at]!, a.keys[at]!)
  })
  const placed: (T & Placing)[] = []
  for (const [i, contender] of sorted.entries()) {
    const above = placed.at(-1)
    const at = above ? firstDifference(above, contender) : 0
    const shared = above !== undefined && at < 0
    if (shared) above.tied = true
    placed.push({ ...contender, rank: shared ? above.rank : i + 1, tied: shared, tie_break: at > 0 ? criteria[at]! : null })
  }
  return placed
}
