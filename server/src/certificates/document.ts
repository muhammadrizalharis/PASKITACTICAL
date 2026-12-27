/**
 * Isi berita acara. Teksnya tersusun hanya dari data lomba, jadi data yang sama selalu menghasilkan teks,
 * dan sidik SHA-256, yang sama. Mengubah susunan di sini membuat berita acara lama terbaca sebagai berubah,
 * jadi naikkan FORMAT bila memang perlu.
 */
import { createHash } from 'node:crypto'
import type { Category, Participant } from '../../../shared/api.ts'
import { decimal, write } from '../../../shared/fraction.ts'
import { label } from '../history.ts'
import { KINDS } from '../results/deductions.ts'
import { computeStandings, type OverallStanding, type RawResults } from '../scoring/recap.ts'

const FORMAT = 'paskitactical/1'

export const METHODS = {
  mean: 'rata-rata semua juri',
  trimmed: 'satu nilai tertinggi dan satu terendah dibuang, sisanya dirata-rata',
}

export interface Seal {
  revision: number
  sealedAt: number
  sealedBy: string
  /** Angka acak, supaya hasil lomba tidak bisa ditebak dari sidiknya. */
  nonce: string
}

export const digestOf = (document: string) => createHash('sha256').update(document).digest('hex')

export function composeDocument(raw: RawResults, seal: Seal): string {
  const { event, deductions } = raw
  const { categories, overall } = computeStandings(raw)
  if (!overall) throw new Error('Hasilnya belum lengkap.')
  const people = new Map<number, Participant>(event.participants.map((participant) => [participant.id, participant]))
  const who = (id: number) => label(people.get(id)!)
  const lines = [
    'BERITA ACARA HASIL LOMBA',
    `Format: ${FORMAT}`,
    `Lomba: ${event.name}`,
    `Tempat: ${event.place || '-'}`,
    `Tanggal: ${event.held_on}`,
    `Cara hitung: ${METHODS[event.method]}`,
    `Berita acara ke-${seal.revision}`,
    `Disahkan: ${new Date(seal.sealedAt).toISOString()} oleh ${seal.sealedBy}`,
    `Angka acak: ${seal.nonce}`,
    '',
    'PESERTA',
    ...event.participants.map((participant) =>
      `${label(participant)} | ${participant.origin || '-'}${participant.absent ? ' | tidak tampil' : ''}`),
  ]

  const placing = ({ rank, tied, participant_id, deduction, score, tie_break }: OverallStanding) => [
    `${rank}.`, who(participant_id), '|', decimal(score), `(${write(score)})`, '| pengurangan', write(deduction),
    ...(tied ? ['| seri'] : []), ...(tie_break ? [`| dibedakan oleh ${tie_break}`] : []),
  ].join(' ')

  const given = Map.groupBy(raw.scores, ({ aspect_id, judge_id }) => `${aspect_id}:${judge_id}`)
  const marks = (category: Category) => category.aspects.flatMap((aspect) => [
    `  ${aspect.name} | bobot ${aspect.weight} | nilai ${aspect.min}-${aspect.max} kelipatan ${aspect.step}`,
    ...aspect.judges.map(({ id, name, username }) => {
      const values = given.get(`${aspect.id}:${id}`)!
        .map(({ participant_id, value }) => ({ ...people.get(participant_id)!, value }))
        .filter(({ absent }) => !absent)
        .sort((a, b) => a.number - b.number)
      return `    ${name} (${username}): ${values.map(({ number, value }) => `${number}=${value}`).join(' ')}`
    }),
  ])

  for (const { category, results } of categories) {
    lines.push('', `KATEGORI ${category.name} | bobot juara umum ${category.weight}`, ...marks(category), '  Hasil', ...results.map((result) => `    ${placing(result)}`))
  }
  lines.push('', 'PENGURANGAN')
  for (const { participant_id, category_id, kind, points, reason, created_by } of deductions) {
    const category = event.categories.find(({ id }) => id === category_id)!
    lines.push(`${who(participant_id)} | ${category.name} | ${KINDS[kind]} | -${points} | ${reason} | dicatat ${created_by}`)
  }
  if (!deductions.length) lines.push('Tidak ada.')
  return [...lines, '', 'JUARA UMUM', ...overall.map(placing), ''].join('\n')
}
