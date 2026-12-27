/** Perhitungan: contoh yang dihitung tangan (sama dengan docs/PERHITUNGAN.md) dan sifat yang harus selalu berlaku. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Deduction, EventDetail, Method, Recap } from '../../shared/api.ts'
import { add, compare, decimal, divide, fraction, multiply, read, subtract, sum, write } from '../../shared/fraction.ts'
import { combine, type Mark } from '../src/scoring/calculate.ts'
import { rank } from '../src/scoring/rank.ts'
import { computeStandings, recapitulate, type RawResults } from '../src/scoring/recap.ts'

const marks = (...values: number[]): Mark[] => values.map((value, i) => ({ judge: i + 1, value }))
const exact = (result: ReturnType<typeof combine>) => write(result.score)

/** Susun lomba dari tabel nilai `scores[peserta][aspek][juri]`. */
function contest(method: Method, weights: { weight: number; aspects: number[] }[], scores: number[][][], cuts: [participant: number, category: number, points: number][] = []): RawResults {
  let next = 0
  const judges = (count: number) => Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `Juri ${i + 1}`, username: `juri-${i + 1}`, active: true }))
  const event: EventDetail = {
    id: 1, name: 'Lomba', place: '', held_on: '2027-02-14', method, status: 'open',
    categories: weights.map(({ weight, aspects }, i) => ({
      id: i + 1, name: `K${i + 1}`, weight,
      aspects: aspects.map((aspectWeight) => {
        const at = next++
        return { id: at + 1, name: `A${at + 1}`, weight: aspectWeight, min: 0, max: 100, step: 1, judges: judges(scores[0]![at]!.length) }
      }),
    })),
    participants: scores.map((_, i) => ({ id: i + 1, number: i + 1, name: `P${i + 1}`, origin: '', absent: false })),
  }
  const raw = scores.flatMap((rows, p) => rows.flatMap((values, a) => values.map((value, j) => ({ participant_id: p + 1, aspect_id: a + 1, judge_id: j + 1, value }))))
  return {
    event,
    scores: raw,
    submitted: [...new Set(raw.map((score) => `${score.participant_id}:${score.judge_id}`))].map((key) => {
      const [participant_id, judge_id] = key.split(':').map(Number) as [number, number]
      return { participant_id, judge_id }
    }),
    deductions: cuts.map(([participant, category, points], i): Deduction => ({
      id: i + 1, participant_id: participant, category_id: category, kind: 'time', points, reason: 'uji', created_at: 0, created_by: 'uji',
    })),
  }
}

const table = (raw: RawResults, category = 0) =>
  recapitulate(raw).categories[category]!.results.map(({ participant_id, rank, score, tie_break, tied }) => [participant_id, rank, score, tied ? 'seri' : tie_break])

test('pecahan: tepat, disederhanakan, dan dibulatkan hanya saat ditulis', () => {
  assert.equal(write(add(add(fraction(1, 3), fraction(1, 3)), fraction(1, 3))), '1')
  assert.equal(write(subtract(fraction(1, 10), fraction(3, 10))), '-1/5')
  assert.equal(write(multiply(fraction(-4, 6), fraction(3))), '-2')
  assert.equal(write(divide(fraction(1), fraction(-3))), '-1/3')
  assert.deepEqual(read('-250/3'), fraction(-500, 6))
  assert.throws(() => fraction(1, 0), RangeError)
  assert.deepEqual(
    [decimal(fraction(250, 3)), decimal(fraction(1, 2), 0), decimal(fraction(-1, 2), 0), decimal(fraction(-1, 9999)), decimal(fraction(7), 2, '.')],
    ['83,333', '1', '-1', '0,000', '7.00'],
  )
  // Dengan bilangan pecahan biasa, 0,1 + 0,2 tidak sama dengan 0,3.
  assert.equal(compare(add(fraction(1, 10), fraction(2, 10)), fraction(3, 10)), 0)
})

test('gabungan nilai juri, dihitung tangan', () => {
  assert.equal(exact(combine(marks(80, 85, 85), 'mean')), '250/3')
  assert.equal(exact(combine(marks(80, 85, 75, 100), 'mean')), '85')
  assert.equal(exact(combine(marks(80, 85, 75, 100), 'trimmed')), '165/2')
  assert.deepEqual(combine(marks(80, 85, 75, 100), 'trimmed').dropped, [3, 4])
  assert.equal(exact(combine(marks(70, 90, 80), 'trimmed')), '80')
  // Nilai kembar: hanya satu yang tertinggi dan satu yang terendah yang dibuang.
  assert.equal(exact(combine(marks(90, 90, 90, 60), 'trimmed')), '90')
  assert.throws(() => combine(marks(80, 90), 'trimmed'), RangeError)
  assert.throws(() => combine([], 'mean'), RangeError)
})

// Contoh di docs/PERHITUNGAN.md: dua aspek berbobot 3 dan 2, empat juri, pengurangan 2 dan 1.
const EXAMPLE = (method: Method) => contest(method, [{ weight: 1, aspects: [3, 2] }], [
  [[80, 85, 75, 100], [70, 80, 75, 75]],
  [[80, 80, 80, 80], [80, 75, 80, 80]],
], [[1, 1, 2], [2, 1, 1]])

test('contoh di dokumen: satu nilai 100 mengubah juara', () => {
  assert.deepEqual(table(EXAMPLE('mean')), [[1, 1, '79', null], [2, 2, '157/2', null]])
  assert.deepEqual(table(EXAMPLE('trimmed')), [[2, 1, '79', null], [1, 2, '155/2', null]])
})

test('juara umum memakai bobot kategori, dan kategori berbobot nol tidak ikut', () => {
  const raw = contest('mean', [{ weight: 60, aspects: [1] }, { weight: 40, aspects: [1] }, { weight: 0, aspects: [1] }], [
    [[80], [70], [10]],
    [[75], [80], [100]],
  ], [[1, 1, 5], [2, 3, 50]])
  const { overall } = recapitulate(raw)
  // P1: (60 × 75 + 40 × 70) ÷ 100 = 73. P2: (60 × 75 + 40 × 80) ÷ 100 = 77.
  assert.deepEqual(overall!.map(({ participant_id, rank, score, deduction }) => [participant_id, rank, score, deduction]), [[2, 1, '77', '0'], [1, 2, '73', '5']])
})

test('seri dipecahkan berurutan: pengurangan, lalu aspek berbobot terbesar', () => {
  // Semua bernilai akhir 80. P1 dikurangi 5. P2 menang di aspek berbobot 2, P3 di aspek berbobot 1. P4 sama persis dengan P3.
  const raw = contest('mean', [{ weight: 1, aspects: [1, 2] }], [
    [[85], [85]], [[70], [85]], [[90], [75]], [[90], [75]],
  ], [[1, 1, 5]])
  assert.deepEqual(table(raw), [
    [2, 1, '80', null],
    [3, 2, '80', 'seri'],
    [4, 2, '80', 'seri'],
    [1, 4, '80', 'pengurangan lebih sedikit'],
  ])
  const broken = contest('mean', [{ weight: 1, aspects: [1, 2] }], [[[90], [75]], [[70], [85]]])
  assert.deepEqual(table(broken), [[2, 1, '80', null], [1, 2, '80', 'nilai A2 lebih tinggi']])
})

test('hanya lembar yang diserahkan, juri yang bertugas, dan peserta yang tampil yang dihitung', () => {
  const raw = contest('mean', [{ weight: 1, aspects: [1] }], [[[80, 90]], [[70, 70]], [[60, 60]]])
  raw.submitted = raw.submitted.filter((sheet) => !(sheet.participant_id === 1 && sheet.judge_id === 2))
  raw.event.participants[2]!.absent = true
  const waiting = recapitulate(raw)
  assert.deepEqual([waiting.categories[0]!.incomplete, waiting.categories[0]!.results.length, waiting.overall], [[1], 1, null])
  // Juri 2 dilepas dari aspek: nilainya tidak dihitung untuk siapa pun.
  raw.event.categories[0]!.aspects[0]!.judges.pop()
  assert.deepEqual(table(raw), [[1, 1, '80', null], [2, 2, '70', null]])
})

/** Pembangkit acak berbenih, supaya kegagalan bisa diulang. */
function random(seed: number) {
  return (below: number) => {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0
    return Math.floor((seed / 2 ** 32) * below)
  }
}
type Random = ReturnType<typeof random>
const shuffle = <T>(items: T[], next: Random) => items.map((item) => ({ item, at: next(1e9) })).sort((a, b) => a.at - b.at).map(({ item }) => item)

function randomContest(next: Random): RawResults {
  const teams = 2 + next(6)
  const weights = Array.from({ length: 1 + next(3) }, (_, i) => ({ weight: i ? next(4) : 1 + next(4), aspects: Array.from({ length: 1 + next(3) }, () => 1 + next(5)) }))
  const aspects = weights.flatMap((category) => category.aspects).length
  const judges = 3 + next(4)
  // Rentang yang sempit membuat nilai yang sama sering muncul, sehingga aturan seri ikut teruji.
  const scores = Array.from({ length: teams }, () => Array.from({ length: aspects }, () => Array.from({ length: judges }, () => 70 + 5 * next(4))))
  const cuts = Array.from({ length: next(4) }, (): [number, number, number] => [1 + next(teams), 1 + next(weights.length), 1 + next(5)])
  return contest(next(2) ? 'mean' : 'trimmed', weights, scores, cuts)
}

const ROUNDS = 300

test('sifat: urutan masukan tidak mengubah hasil', () => {
  const next = random(1)
  for (let i = 0; i < ROUNDS; i++) {
    const raw = randomContest(next)
    const mixed: RawResults = {
      ...raw,
      event: { ...raw.event, participants: shuffle(raw.event.participants, next) },
      scores: shuffle(raw.scores, next),
      submitted: shuffle(raw.submitted, next),
      deductions: shuffle(raw.deductions, next),
    }
    const plain = ({ categories, overall }: Recap) => ({ categories, overall })
    assert.deepEqual(plain(recapitulate(mixed)), plain(recapitulate(raw)), `putaran ${i}`)
  }
})

test('sifat: nilai sama dengan hitungan bilangan bulat tanpa pecahan', () => {
  const next = random(2)
  for (let i = 0; i < ROUNDS; i++) {
    const raw = randomContest(next)
    for (const { category, results } of computeStandings(raw).categories) {
      const total = category.aspects.reduce((sum, { weight }) => sum + weight, 0)
      for (const result of results) {
        // Semua dikalikan penyebut bersama lebih dulu, lalu dijumlahkan sebagai bilangan bulat.
        const judges = category.aspects[0]!.judges.length - (raw.event.method === 'trimmed' ? 2 : 0)
        const whole = category.aspects.reduce((sum, aspect) => {
          const values = raw.scores.filter((s) => s.aspect_id === aspect.id && s.participant_id === result.participant_id).map(({ value }) => value).sort((a, b) => a - b)
          const counted = raw.event.method === 'trimmed' ? values.slice(1, -1) : values
          return sum + aspect.weight * counted.reduce((a, b) => a + b, 0)
        }, 0)
        assert.equal(write(add(result.score, result.deduction)), write(fraction(whole, judges * total)), `putaran ${i}`)
      }
    }
  }
})

test('sifat: menaikkan satu nilai juri tidak pernah menurunkan nilai atau peringkat peserta itu', () => {
  const next = random(3)
  for (let i = 0; i < ROUNDS; i++) {
    const raw = randomContest(next)
    const chosen = raw.scores[next(raw.scores.length)]!
    const place = (results: RawResults) => computeStandings(results).overall!.find(({ participant_id }) => participant_id === chosen.participant_id)!
    const before = place(raw)
    const after = place({ ...raw, scores: raw.scores.map((score) => (score === chosen ? { ...score, value: score.value + 5 } : score)) })
    assert.ok(compare(after.score, before.score) >= 0 && after.rank <= before.rank, `putaran ${i}`)
  }
})

test('sifat: pengurangan yang sama untuk semua peserta tidak mengubah peringkat', () => {
  const next = random(4)
  for (let i = 0; i < ROUNDS; i++) {
    const raw = randomContest(next)
    const cut = { ...raw, deductions: [...raw.deductions, ...raw.event.participants.map(({ id }): Deduction => ({ id: 1000 + id, participant_id: id, category_id: 1, kind: 'line', points: 7, reason: '', created_at: 0, created_by: '' }))] }
    const places = (results: RawResults) => computeStandings(results).categories[0]!.results.map(({ participant_id, rank }) => [participant_id, rank])
    assert.deepEqual(places(cut), places(raw), `putaran ${i}`)
  }
})

test('sifat: peringkat turun teratur, dan yang seri memang sama persis', () => {
  const next = random(5)
  for (let i = 0; i < ROUNDS; i++) {
    const entries = Array.from({ length: 2 + next(8) }, (_, id) => ({ participant_id: id, keys: [fraction(next(3)), fraction(next(3), 2)] }))
    const placed = rank(entries, ['pertama', 'kedua'])
    for (const [at, entry] of placed.entries()) {
      const better = entries.filter(({ keys }) => compare(keys[0]!, entry.keys[0]!) > 0 || (!compare(keys[0]!, entry.keys[0]!) && compare(keys[1]!, entry.keys[1]!) > 0)).length
      const same = entries.filter(({ keys }) => keys.every((key, k) => !compare(key, entry.keys[k]!))).length
      assert.deepEqual([entry.rank, entry.tied], [better + 1, same > 1], `putaran ${i}, urutan ${at}`)
    }
  }
})

test('nilai yang dibulatkan sama tidak dianggap seri', () => {
  // 80,0000 dan 80,0001: keduanya tertulis 80,000, tetapi peringkatnya berbeda.
  const [first, second] = rank([{ participant_id: 1, keys: [fraction(80)] }, { participant_id: 2, keys: [fraction(800_001, 10_000)] }], ['nilai akhir'])
  assert.equal(decimal(first!.keys[0]!), decimal(second!.keys[0]!))
  assert.deepEqual([first!.participant_id, first!.tied, second!.rank], [2, false, 2])
  assert.equal(write(sum([fraction(1, 2), fraction(1, 3), fraction(1, 6)])), '1')
})
