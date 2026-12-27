/** Pengurangan nilai karena pelanggaran. Dicatat panitia atau operator, selalu dengan alasan. */
import type { Deduction, DeductionKind } from '../../../shared/api.ts'
import type { Database } from '../base/database.ts'
import { choice, integer } from '../base/fields.ts'
import { route, type Route } from '../base/http.ts'
import { HttpError, json } from '../base/reply.ts'
import { reason } from '../events/setup.ts'
import { findCategory, findEvent, findParticipant, requireStatus } from '../events/store.ts'
import { note } from '../history.ts'
import { listDeductions } from './read.ts'

export const KINDS: Record<DeductionKind, string> = { time: 'waktu', line: 'garis', count: 'jumlah', other: 'lainnya' }

export function deductionRoutes(db: Database): Route[] {
  return [
    route({
      method: 'GET',
      path: '/api/events/:id/deductions',
      access: 'staff',
      summary: 'Semua pengurangan nilai di lomba ini.',
      handle: ({ params }) => listDeductions(db, findEvent(db, params.id).id),
    }),
    route({
      method: 'POST',
      path: '/api/participants/:id/deductions',
      access: 'staff',
      summary: 'Kurangi nilai peserta di satu kategori: waktu (`time`), garis (`line`), jumlah (`count`), atau lainnya.',
      body: {
        category: integer('Kategori', 1, Number.MAX_SAFE_INTEGER),
        kind: choice('Jenis pelanggaran', ['time', 'line', 'count', 'other']),
        points: integer('Pengurangan', 1, 1000),
        reason,
      },
      handle({ params, body, user }) {
        const { participant, event } = findParticipant(db, params.id)
        const { category, event: owner } = findCategory(db, body.category)
        if (owner.id !== event.id) throw new HttpError(404, 'Kategori tidak ditemukan.')
        requireStatus(event, 'open')
        const id = db.insert(
          'INSERT INTO deductions (participant_id, category_id, kind, points, reason, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
          participant.id, category.id, body.kind, body.points, body.reason, Date.now(), user.username)
        note(db, { event: event.id, actor: user.username, action: 'kurangi nilai', participant, detail: `${category.name}: −${body.points} (${KINDS[body.kind]}) ${body.reason}` })
        return json(db.get<Deduction>('SELECT * FROM deductions WHERE id = ?', id), 201)
      },
    }),
    route({
      method: 'POST',
      path: '/api/deductions/:id/cancel',
      access: 'staff',
      summary: 'Batalkan pengurangan. Catatan pengurangan dan alasan pembatalannya tetap ada di riwayat.',
      body: { reason },
      handle({ params, body, user }) {
        const item = db.get<Deduction>('SELECT * FROM deductions WHERE id = ?', params.id)
        if (!item) throw new HttpError(404, 'Pengurangan tidak ditemukan.')
        const { participant, event } = findParticipant(db, item.participant_id)
        requireStatus(event, 'open')
        db.run('DELETE FROM deductions WHERE id = ?', item.id)
        note(db, { event: event.id, actor: user.username, action: 'batalkan pengurangan', participant, detail: `−${item.points} (${KINDS[item.kind]}): ${body.reason}` })
      },
    }),
  ]
}
