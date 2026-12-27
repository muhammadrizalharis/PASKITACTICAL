/** Riwayat lomba: siapa mengubah apa, kapan, dan sebabnya. Basis data menolak mengubah atau menghapusnya. */
import type { HistoryEntry, Participant } from '../../shared/api.ts'
import type { Database } from './base/database.ts'

export interface Change {
  event: number
  actor: string
  action: string
  participant?: Participant
  detail?: string
  /** Kunci idempoten dari HP juri, beserta isi permintaannya. */
  key?: string
  request?: string
}

export const label = ({ number, name }: Pick<Participant, 'number' | 'name'>) => `${String(number).padStart(2, '0')} ${name}`

export function note(db: Database, { event, actor, action, participant, detail = '', key, request }: Change): void {
  db.run(
    `INSERT INTO history (event_id, at, actor, action, participant_id, subject, detail, key, request)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    event, Date.now(), actor, action, participant?.id ?? null, participant ? label(participant) : '', detail, key ?? null, request ?? null,
  )
}

export const PAGE = 100

/** Dari yang terbaru. `before` adalah nomor baris terakhir di halaman sebelumnya. */
export function readHistory(db: Database, event: number, participant?: number, before?: number): HistoryEntry[] {
  return db.all(
    `SELECT id, at, actor, action, subject, detail FROM history
     WHERE event_id = ? AND (? IS NULL OR participant_id = ?) AND id < ? ORDER BY id DESC LIMIT ${PAGE}`,
    event, participant ?? null, participant ?? null, before ?? Number.MAX_SAFE_INTEGER,
  )
}
