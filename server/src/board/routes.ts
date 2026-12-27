import type { Database } from '../base/database.ts'
import { integer, nullable } from '../base/fields.ts'
import { route, type Route } from '../base/http.ts'
import { events, HttpError } from '../base/reply.ts'
import { reason } from '../events/setup.ts'
import { findCategory, findEvent, findParticipant, requireStatus } from '../events/store.ts'
import { note } from '../history.ts'
import { announceCategory, announceOverall, announcementState, publicEvents, readBoard } from './announce.ts'
import type { Viewers } from './viewers.ts'

const participant = nullable(integer('Peserta', 1, Number.MAX_SAFE_INTEGER))

export function boardRoutes(db: Database, viewers: Viewers): Route[] {
  function announced(id: number) {
    const event = findEvent(db, id)
    requireStatus(event, 'open', 'sealed')
    return event
  }

  /** Peserta yang disebut harus dari lomba yang sama dengan kategorinya. */
  function named(event: number, id: number | null) {
    if (id === null) return undefined
    const found = findParticipant(db, id)
    if (found.event.id !== event) throw new HttpError(404, 'Peserta tidak ditemukan.')
    return found.participant
  }

  return [
    route({
      method: 'GET',
      path: '/api/board',
      access: 'public',
      summary: 'Lomba yang punya papan skor. Lomba yang masih disiapkan tidak tampil.',
      handle: () => publicEvents(db),
    }),
    route({
      method: 'GET',
      path: '/api/board/:id',
      access: 'public',
      summary: 'Isi papan skor: hanya nilai yang sudah diumumkan. `result` bernilai null untuk yang belum.',
      handle: ({ params }) => readBoard(db, params.id),
    }),
    route({
      method: 'GET',
      path: '/api/board/:id/live',
      access: 'public',
      summary: 'Papan skor sebagai SSE. Kejadian `board` dikirim saat tersambung dan setiap ada pengumuman, `ping` tiap 25 detik.',
      handle({ params, signal }) {
        if (viewers.full) throw new HttpError(503, 'Sambungan langsung sedang penuh. Papan skor tetap bisa dimuat ulang.')
        return events(viewers.watch(params.id, signal))
      },
    }),
    route({
      method: 'GET',
      path: '/api/events/:id/announcements',
      access: 'admin',
      summary: 'Yang sudah diumumkan. `stale` berarti hasil sekarang berbeda dari yang tampil di papan.',
      handle: ({ params }) => announcementState(db, params.id),
    }),
    route({
      method: 'POST',
      path: '/api/categories/:id/announce',
      access: 'admin',
      summary: 'Umumkan nilai satu peserta di kategori ini, atau semua yang sudah lengkap bila `participant` null.',
      body: { participant },
      handle({ params, body, user }) {
        const { category, event } = findCategory(db, params.id)
        announced(event.id)
        const who = named(event.id, body.participant)
        const total = db.transaction(() => {
          const count = announceCategory(db, event.id, category.id, body.participant)
          note(db, { event: event.id, actor: user.username, action: 'umumkan nilai', participant: who, detail: `${category.name}${who ? '' : `: ${count} peserta`}` })
          return count
        })
        viewers.changed(event.id)
        return { announced: total }
      },
    }),
    route({
      method: 'POST',
      path: '/api/categories/:id/withdraw',
      access: 'admin',
      summary: 'Tarik pengumuman satu peserta, atau seluruh kategori bila `participant` null.',
      body: { participant, reason },
      handle({ params, body, user }) {
        const { category, event } = findCategory(db, params.id)
        const who = named(event.id, body.participant)
        const removed = db.run('DELETE FROM announcements WHERE category_id = ? AND (? IS NULL OR participant_id = ?)', category.id, body.participant, body.participant)
        if (!removed) throw new HttpError(409, 'Belum ada yang diumumkan.')
        note(db, { event: event.id, actor: user.username, action: 'tarik pengumuman', participant: who, detail: `${category.name}: ${body.reason}` })
        viewers.changed(event.id)
      },
    }),
    route({
      method: 'POST',
      path: '/api/events/:id/announce',
      access: 'admin',
      summary: 'Umumkan juara umum. Semua nilai harus sudah lengkap.',
      handle({ params, user }) {
        const event = announced(params.id)
        db.transaction(() => {
          announceOverall(db, event.id)
          note(db, { event: event.id, actor: user.username, action: 'umumkan juara umum' })
        })
        viewers.changed(event.id)
      },
    }),
    route({
      method: 'POST',
      path: '/api/events/:id/withdraw',
      access: 'admin',
      summary: 'Tarik pengumuman juara umum.',
      body: { reason },
      handle({ params, body, user }) {
        const event = findEvent(db, params.id)
        if (!db.run('DELETE FROM overall_announcements WHERE event_id = ?', event.id)) throw new HttpError(409, 'Juara umum belum diumumkan.')
        note(db, { event: event.id, actor: user.username, action: 'tarik juara umum', detail: body.reason })
        viewers.changed(event.id)
      },
    }),
  ]
}
