/** Rekap, unduhan CSV, dan riwayat. Khusus panitia, karena memuat nilai yang belum diumumkan. */
import type { Recap } from '../../../shared/api.ts'
import { decimal, read } from '../../../shared/fraction.ts'
import { toCsv } from '../base/csv.ts'
import type { Database } from '../base/database.ts'
import { integer, optional } from '../base/fields.ts'
import { route, type Route } from '../base/http.ts'
import { download } from '../base/reply.ts'
import { findEvent } from '../events/store.ts'
import { readHistory } from '../history.ts'
import { recapitulate } from '../scoring/recap.ts'
import { readResults } from './read.ts'

const number = (exact: string) => Number(decimal(read(exact), 3, '.'))
/** Garis miring dihindari, karena Excel membaca 25/3 sebagai tanggal. */
const words = (exact: string) => exact.replace('/', ' per ')

export function placingsCsv({ event, categories, overall }: Recap): string {
  const people = new Map(event.participants.map((participant) => [participant.id, participant]))
  const names = new Map(event.categories.map(({ id, name }) => [id, name]))
  const tables = [
    ...categories.map(({ category_id, results }) => ({ name: names.get(category_id)!, results })),
    ...(overall ? [{ name: 'Juara umum', results: overall }] : []),
  ]
  return toCsv(
    ['bagian', 'peringkat', 'nomor', 'peserta', 'asal', 'pengurangan', 'nilai_akhir', 'pecahan_tepat', 'keterangan'],
    tables.flatMap(({ name, results }) => results.map((result) => {
      const { number: lot, name: participant, origin } = people.get(result.participant_id)!
      const remark = result.tied ? 'seri' : result.tie_break ? `kalah dari peringkat di atasnya karena ${result.tie_break}` : ''
      return [name, result.rank, lot, participant, origin, number(result.deduction), number(result.score), words(result.score), remark]
    })),
  )
}

export function scoresCsv({ event, categories }: Recap): string {
  const people = new Map(event.participants.map((participant) => [participant.id, participant]))
  return toCsv(
    ['kategori', 'bobot_kategori', 'aspek', 'bobot_aspek', 'nomor', 'peserta', 'juri', 'nilai', 'dihitung'],
    event.categories.flatMap((category, i) => category.aspects.flatMap((aspect) => {
      const judges = new Map(aspect.judges.map((judge) => [judge.id, judge.username]))
      return categories[i]!.results.flatMap(({ participant_id, aspects }) => {
        const { number: lot, name } = people.get(participant_id)!
        return aspects.find(({ aspect_id }) => aspect_id === aspect.id)!.marks.map(({ judge_id, value, dropped }) =>
          [category.name, category.weight, aspect.name, aspect.weight, lot, name, judges.get(judge_id)!, value, dropped ? 'tidak' : 'ya'])
      })
    })),
  )
}

export function resultRoutes(db: Database): Route[] {
  const recap = (id: number) => recapitulate(readResults(db, id))
  return [
    route({
      method: 'GET',
      path: '/api/events/:id/recap',
      access: 'admin',
      summary: 'Rekap lengkap: nilai tiap juri, nilai yang dibuang, pengurangan, dan peringkat. Hanya lembar yang sudah diserahkan yang dihitung.',
      handle: ({ params }) => recap(params.id),
    }),
    route({
      method: 'GET',
      path: '/api/events/:id/recap/csv',
      access: 'admin',
      summary: 'Unduh peringkat tiap kategori dan juara umum sebagai CSV.',
      handle: ({ params }) => download(`peringkat-lomba-${params.id}.csv`, 'text/csv', placingsCsv(recap(params.id))),
    }),
    route({
      method: 'GET',
      path: '/api/events/:id/scores/csv',
      access: 'admin',
      summary: 'Unduh nilai mentah tiap juri sebagai CSV. Bisa dibaca simulasi/bandingkan-berkas.js.',
      handle: ({ params }) => download(`nilai-lomba-${params.id}.csv`, 'text/csv', scoresCsv(recap(params.id))),
    }),
    route({
      method: 'GET',
      path: '/api/events/:id/history',
      access: 'admin',
      summary: 'Riwayat perubahan, dari yang terbaru, 100 baris sekali ambil. `before` adalah nomor baris terakhir yang sudah dibaca.',
      query: {
        participant: optional(integer('Peserta', 1, Number.MAX_SAFE_INTEGER)),
        before: optional(integer('Batas', 1, Number.MAX_SAFE_INTEGER)),
      },
      handle: ({ params, query }) => readHistory(db, findEvent(db, params.id).id, query.participant, query.before),
    }),
  ]
}
