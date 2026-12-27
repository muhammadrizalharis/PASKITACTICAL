/** Menyusun rekap seluruh lomba dari nilai mentah. Tetap fungsi murni. */
import type { AspectResult, Category, Deduction, EventDetail, Recap } from '../../../shared/api.ts'
import { subtract, write, ZERO } from '../../../shared/fraction.ts'
import { byWeight, scoreCategory, scoreOverall, type CategoryScore, type Mark } from './calculate.ts'
import { rank, type Contender, type Placing } from './rank.ts'

export interface RawScore {
  participant_id: number
  aspect_id: number
  judge_id: number
  value: number
}

export interface RawResults {
  event: EventDetail
  scores: RawScore[]
  /** Lembar yang sudah diserahkan. */
  submitted: { participant_id: number; judge_id: number }[]
  deductions: Deduction[]
}

export type CategoryStanding = Contender & Placing & CategoryScore
export type OverallStanding = Contender & Placing & Pick<CategoryScore, 'deduction' | 'score'>

export interface Standings {
  categories: { category: Category; results: CategoryStanding[]; incomplete: number[] }[]
  overall: OverallStanding[] | null
}

const SHARED = ['nilai akhir', 'pengurangan lebih sedikit']

/** Nama pembanding untuk seri di satu kategori, atau di juara umum. */
export const criteria = (parts: { id: number; name: string; weight: number }[]) =>
  [...SHARED, ...byWeight(parts).map(({ name }) => `nilai ${name} lebih tinggi`)]

const pair = (a: number, b: number) => `${a}:${b}`

export function computeStandings({ event, scores, submitted, deductions }: RawResults): Standings {
  const values = Map.groupBy(scores, (score) => pair(score.participant_id, score.aspect_id))
  const handedIn = new Set(submitted.map((sheet) => pair(sheet.participant_id, sheet.judge_id)))
  const present = event.participants.filter(({ absent }) => !absent)
  const complete = new Map<number, (Omit<Category, 'aspects'> & CategoryScore)[]>(present.map(({ id }) => [id, []]))

  const categories = event.categories.map((category) => {
    const contenders: (Contender & CategoryScore)[] = []
    const incomplete: number[] = []
    for (const { id } of present) {
      // Hanya juri yang sekarang ditugaskan, dan hanya lembar yang sudah diserahkan, yang dihitung.
      const marks = new Map<number, Mark[]>(category.aspects.map((aspect) => [
        aspect.id,
        aspect.judges.flatMap((judge) => {
          const score = values.get(pair(id, aspect.id))?.find(({ judge_id }) => judge_id === judge.id)
          return score && handedIn.has(pair(id, judge.id)) ? [{ judge: judge.id, value: score.value }] : []
        }),
      ]))
      const ready = category.aspects.length > 0 &&
        category.aspects.every(({ id: aspect, judges }) => judges.length > 0 && marks.get(aspect)!.length === judges.length)
      if (!ready) {
        incomplete.push(id)
        continue
      }
      const deducted = deductions.filter((item) => item.participant_id === id && item.category_id === category.id)
      const result = scoreCategory(category.aspects, marks, deducted.reduce((total, { points }) => total + points, 0), event.method)
      const aspects = byWeight(category.aspects).map((aspect) => result.aspects.find((item) => item.id === aspect.id)!.score)
      contenders.push({ participant_id: id, keys: [result.score, subtract(ZERO, result.deduction), ...aspects], ...result })
      complete.get(id)!.push({ ...category, ...result })
    }
    return { category, results: rank(contenders, criteria(category.aspects)), incomplete }
  })

  const weighted = event.categories.some(({ weight }) => weight > 0)
  const finished = present.length > 0 && categories.every(({ incomplete }) => !incomplete.length)
  if (!weighted || !finished) return { categories, overall: null }
  const contenders = [...complete].map(([participant_id, parts]) => {
    const result = scoreOverall(parts)
    return { participant_id, keys: [result.score, subtract(ZERO, result.deduction), ...byWeight(parts).map(({ score }) => score)], ...result }
  })
  return { categories, overall: rank(contenders, criteria(event.categories)) }
}

const placing = ({ participant_id, deduction, score, rank, tied, tie_break }: OverallStanding) =>
  ({ participant_id, deduction: write(deduction), score: write(score), rank, tied, tie_break })

const aspectResult = ({ id, marks, dropped, score }: CategoryScore['aspects'][number]): AspectResult => ({
  aspect_id: id,
  marks: marks.map(({ judge, value }) => ({ judge_id: judge, value, dropped: dropped.includes(judge) })),
  score: write(score),
})

export function recapitulate(raw: RawResults): Recap {
  const { categories, overall } = computeStandings(raw)
  return {
    event: raw.event,
    deductions: raw.deductions,
    categories: categories.map(({ category, results, incomplete }) => ({
      category_id: category.id,
      results: results.map((result) => ({ ...placing(result), aspects: result.aspects.map(aspectResult) })),
      incomplete,
    })),
    overall: overall?.map(placing) ?? null,
  }
}
