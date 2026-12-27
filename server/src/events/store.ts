/** Membaca susunan lomba, dan aturan kapan susunan itu boleh diubah. */
import type { Aspect, Category, EventDetail, EventStatus, EventSummary, JudgeName, Participant } from '../../../shared/api.ts'
import type { Database } from '../base/database.ts'
import { HttpError } from '../base/reply.ts'

type JudgeRow = Omit<JudgeName, 'active'> & { active: number }
type ParticipantRow = Omit<Participant, 'absent'> & { absent: number }

const STATUS: Record<EventStatus, string> = {
  draft: 'Lomba ini masih dalam persiapan. Mulai penilaiannya dulu.',
  open: 'Penilaian sedang berjalan. Kembalikan ke persiapan dulu untuk mengubah ini.',
  sealed: 'Hasil lomba ini sudah disahkan. Batalkan pengesahannya dulu untuk mengubah ini.',
}

export function listEvents(db: Database): EventSummary[] {
  return db.all('SELECT * FROM events ORDER BY held_on DESC, id DESC')
}

export function findEvent(db: Database, id: number): EventSummary {
  const event = db.get<EventSummary>('SELECT * FROM events WHERE id = ?', id)
  if (!event) throw new HttpError(404, 'Lomba tidak ditemukan.')
  return event
}

/** Hentikan permintaan bila lombanya tidak berada di salah satu tahap ini. */
export function requireStatus(event: EventSummary, ...allowed: EventStatus[]): void {
  if (!allowed.includes(event.status)) throw new HttpError(409, STATUS[event.status])
}

const participantOf = (row: ParticipantRow): Participant => ({ ...row, absent: row.absent === 1 })
const PARTICIPANT = 'id, number, name, origin, absent'

export function listParticipants(db: Database, event: number): Participant[] {
  return db.all<ParticipantRow>(`SELECT ${PARTICIPANT} FROM participants WHERE event_id = ? ORDER BY number`, event).map(participantOf)
}

export function findParticipant(db: Database, id: number): { participant: Participant; event: EventSummary } {
  const row = db.get<ParticipantRow>(`SELECT ${PARTICIPANT} FROM participants WHERE id = ?`, id)
  if (!row) throw new HttpError(404, 'Peserta tidak ditemukan.')
  const { event_id } = db.get<{ event_id: number }>('SELECT event_id FROM participants WHERE id = ?', id)!
  return { participant: participantOf(row), event: findEvent(db, event_id) }
}

export function readEvent(db: Database, id: number): EventDetail {
  const event = findEvent(db, id)
  const judges = Map.groupBy(
    db.all<JudgeRow & { aspect_id: number }>(
      `SELECT s.aspect_id, u.id, u.name, u.username, u.active FROM assignments s
       JOIN aspects a ON a.id = s.aspect_id JOIN categories c ON c.id = a.category_id JOIN users u ON u.id = s.judge_id
       WHERE c.event_id = ? ORDER BY u.id`, id),
    ({ aspect_id }) => aspect_id,
  )
  const aspects = Map.groupBy(
    db.all<Omit<Aspect, 'judges'> & { category_id: number }>(
      'SELECT a.* FROM aspects a JOIN categories c ON c.id = a.category_id WHERE c.event_id = ? ORDER BY a.id', id),
    ({ category_id }) => category_id,
  )
  const categories = db.all<Omit<Category, 'aspects'>>('SELECT id, name, weight FROM categories WHERE event_id = ? ORDER BY id', id)
  return {
    ...event,
    categories: categories.map((category) => ({
      ...category,
      aspects: (aspects.get(category.id) ?? []).map(({ category_id: _, ...aspect }) => ({
        ...aspect,
        judges: (judges.get(aspect.id) ?? []).map(({ aspect_id: _, active, ...judge }) => ({ ...judge, active: active === 1 })),
      })),
    })),
    participants: listParticipants(db, id),
  }
}

/** Kategori dan lombanya. */
export function findCategory(db: Database, id: number): { category: Omit<Category, 'aspects'>; event: EventSummary } {
  const row = db.get<Omit<Category, 'aspects'> & { event_id: number }>('SELECT * FROM categories WHERE id = ?', id)
  if (!row) throw new HttpError(404, 'Kategori tidak ditemukan.')
  const { event_id, ...category } = row
  return { category, event: findEvent(db, event_id) }
}

export function findAspect(db: Database, id: number): { aspect: Omit<Aspect, 'judges'>; event: EventSummary } {
  const row = db.get<Omit<Aspect, 'judges'> & { category_id: number }>('SELECT * FROM aspects WHERE id = ?', id)
  if (!row) throw new HttpError(404, 'Aspek tidak ditemukan.')
  const { category_id, ...aspect } = row
  return { aspect, event: findCategory(db, category_id).event }
}
