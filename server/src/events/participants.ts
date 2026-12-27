/** Mengelola peserta. Bisa dilakukan panitia dan operator. */
import { integer, text, toggle } from '../base/fields.ts'
import type { Database } from '../base/database.ts'
import { route, type Route } from '../base/http.ts'
import { HttpError, json } from '../base/reply.ts'
import { note } from '../history.ts'
import { reason } from './setup.ts'
import { findEvent, findParticipant, listParticipants, requireStatus } from './store.ts'

const MAX_PARTICIPANTS = 100

const fields = {
  number: integer('Nomor undian', 1, 999),
  name: text('Nama peserta', { max: 60 }),
  origin: text('Asal', { min: 0, max: 80 }),
}

/** `onBoard` dipanggil saat nama di papan skor berubah. */
export function participantRoutes(db: Database, onBoard: (event: number) => void): Route[] {
  function refuseTaken(event: number, number: number, except = 0): void {
    if (db.get('SELECT id FROM participants WHERE event_id = ? AND number = ? AND id <> ?', event, number, except)) {
      throw new HttpError(409, `Nomor undian ${number} sudah dipakai.`)
    }
  }

  return [
    route({
      method: 'POST',
      path: '/api/events/:id/participants',
      access: 'staff',
      summary: 'Tambah peserta. Hanya selama persiapan.',
      body: fields,
      handle({ params, body, user }) {
        const event = findEvent(db, params.id)
        requireStatus(event, 'draft')
        if (listParticipants(db, event.id).length >= MAX_PARTICIPANTS) throw new HttpError(409, `Paling banyak ${MAX_PARTICIPANTS} peserta.`)
        refuseTaken(event.id, body.number)
        const id = db.insert('INSERT INTO participants (event_id, number, name, origin) VALUES (?, ?, ?, ?)', event.id, body.number, body.name, body.origin)
        const { participant } = findParticipant(db, id)
        note(db, { event: event.id, actor: user.username, action: 'tambah peserta', participant, detail: body.origin })
        return json(participant, 201)
      },
    }),
    route({
      method: 'PUT',
      path: '/api/participants/:id',
      access: 'staff',
      summary: 'Perbaiki nomor, nama, atau asal peserta. Selama penilaian berjalan, nomornya tidak bisa diubah.',
      body: fields,
      handle({ params, body, user }) {
        const { participant, event } = findParticipant(db, params.id)
        requireStatus(event, 'draft', 'open')
        if (event.status === 'open' && body.number !== participant.number) {
          throw new HttpError(409, 'Nomor undian tidak bisa diubah selama penilaian berjalan.')
        }
        refuseTaken(event.id, body.number, participant.id)
        db.run('UPDATE participants SET number = ?, name = ?, origin = ? WHERE id = ?', body.number, body.name, body.origin, participant.id)
        const changed = findParticipant(db, participant.id).participant
        note(db, {
          event: event.id, actor: user.username, action: 'ubah peserta', participant: changed,
          detail: `sebelumnya ${participant.number} ${participant.name}, ${participant.origin || 'tanpa asal'}`,
        })
        if (event.status === 'open') onBoard(event.id)
        return changed
      },
    }),
    route({
      method: 'DELETE',
      path: '/api/participants/:id',
      access: 'staff',
      summary: 'Hapus peserta yang belum punya nilai. Hanya selama persiapan.',
      handle({ params, user }) {
        const { participant, event } = findParticipant(db, params.id)
        requireStatus(event, 'draft')
        for (const table of ['scores', 'deductions', 'submissions']) {
          if (db.get(`SELECT 1 FROM ${table} WHERE participant_id = ?`, participant.id)) {
            throw new HttpError(409, 'Peserta ini sudah punya nilai atau pengurangan. Tandai tidak tampil saja.')
          }
        }
        db.run('DELETE FROM participants WHERE id = ?', participant.id)
        note(db, { event: event.id, actor: user.username, action: 'hapus peserta', participant })
      },
    }),
    route({
      method: 'PUT',
      path: '/api/participants/:id/absent',
      access: 'staff',
      summary: 'Tandai peserta tidak tampil atau gugur, atau batalkan tandanya. Yang ditandai tidak ikut dihitung.',
      body: { absent: toggle('Tidak tampil'), reason },
      handle({ params, body, user }) {
        const { participant, event } = findParticipant(db, params.id)
        requireStatus(event, 'draft', 'open')
        if (db.get('SELECT 1 FROM announcements WHERE participant_id = ?', participant.id)
          || db.get('SELECT 1 FROM overall_announcements WHERE event_id = ?', event.id)) {
          throw new HttpError(409, 'Nilai peserta ini atau juara umum sudah diumumkan. Minta panitia menariknya dulu.')
        }
        db.run('UPDATE participants SET absent = ? WHERE id = ?', body.absent ? 1 : 0, participant.id)
        note(db, { event: event.id, actor: user.username, action: body.absent ? 'tandai tidak tampil' : 'batal tidak tampil', participant, detail: body.reason })
        if (event.status === 'open') onBoard(event.id)
        return findParticipant(db, participant.id).participant
      },
    }),
  ]
}
