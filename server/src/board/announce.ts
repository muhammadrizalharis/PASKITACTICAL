/**
 * Pengumuman. Mengumumkan berarti menyalin hasil saat itu ke tabel terpisah, dan papan skor hanya membaca
 * salinannya. Nilai yang berubah sesudahnya tidak ikut tampil sampai diumumkan lagi.
 */
import type { AnnouncementState, Board, BoardRow, BoardTable, EventDetail, EventSummary, Participant } from '../../../shared/api.ts'
import { read, write, type Fraction } from '../../../shared/fraction.ts'
import type { Database } from '../base/database.ts'
import { HttpError } from '../base/reply.ts'
import { findEvent, readEvent } from '../events/store.ts'
import { readResults } from '../results/read.ts'
import { rank } from '../scoring/rank.ts'
import { computeStandings, criteria } from '../scoring/recap.ts'

/** Yang disimpan. `keys` dipakai mengurutkan dan tidak pernah dikirim ke publik. */
interface Snapshot {
  score: string
  deduction: string
  keys: string[]
}

const snapshot = ({ score, deduction, keys }: { score: Fraction; deduction: Fraction; keys: Fraction[] }) =>
  JSON.stringify({ score: write(score), deduction: write(deduction), keys: keys.map(write) } satisfies Snapshot)

type Saved = { participant_id: number; result: string }
const savedCells = (db: Database, category: number) =>
  db.all<Saved>('SELECT participant_id, result FROM announcements WHERE category_id = ?', category)
const savedOverall = (db: Database, event: number) =>
  db.get<{ result: string; at: number }>('SELECT result, at FROM overall_announcements WHERE event_id = ?', event)

/** Umumkan satu peserta di satu kategori, atau semua yang sudah lengkap bila pesertanya null. */
export function announceCategory(db: Database, event: number, category: number, participant: number | null): number {
  const raw = readResults(db, event)
  const categories = raw.event.categories.filter(({ id }) => id === category)
  const [standing] = computeStandings({ ...raw, event: { ...raw.event, categories } }).categories
  const chosen = standing!.results.filter(({ participant_id }) => participant === null || participant_id === participant)
  if (!chosen.length) throw new HttpError(409, 'Belum ada nilai yang lengkap untuk diumumkan.')
  for (const result of chosen) {
    db.run('INSERT OR REPLACE INTO announcements (category_id, participant_id, result) VALUES (?, ?, ?)', category, result.participant_id, snapshot(result))
  }
  return chosen.length
}

export function announceOverall(db: Database, event: number): void {
  const { overall } = computeStandings(readResults(db, event))
  if (!overall) throw new HttpError(409, 'Juara umum baru bisa diumumkan setelah semua nilai lengkap.')
  const rows = overall.map((result) => ({ participant_id: result.participant_id, result: snapshot(result) }))
  db.run('INSERT OR REPLACE INTO overall_announcements (event_id, result, at) VALUES (?, ?, ?)', event, JSON.stringify(rows), Date.now())
}

/** Untuk panitia: apa yang sudah diumumkan, dan mana yang sudah berbeda dari hasil sekarang. */
export function announcementState(db: Database, event: number): AnnouncementState {
  const { categories, overall } = computeStandings(readResults(db, event))
  const announced = savedOverall(db, event)
  const current = overall && JSON.stringify(overall.map((result) => ({ participant_id: result.participant_id, result: snapshot(result) })))
  return {
    cells: categories.flatMap(({ category, results }) => {
      const now = new Map(results.map((result) => [result.participant_id, snapshot(result)]))
      return savedCells(db, category.id).map(({ participant_id, result }) => ({
        category_id: category.id,
        participant_id,
        score: (JSON.parse(result) as Snapshot).score,
        stale: now.get(participant_id) !== result,
      }))
    }),
    overall: announced ? { at: announced.at, stale: announced.result !== current } : null,
  }
}

function table(title: string, participants: Participant[], saved: Saved[], names: string[]): BoardTable {
  const people = new Map(participants.map((participant) => [participant.id, participant]))
  const person = (id: number) => {
    const { number, name, origin } = people.get(id)!
    return { number, name, origin }
  }
  const contenders = saved.map(({ participant_id, result }) => {
    const { score, deduction, keys } = JSON.parse(result) as Snapshot
    return { participant_id, score, deduction, keys: keys.map(read) }
  })
  const ranked = rank(contenders, names)
  const announced = new Set(ranked.map(({ participant_id }) => participant_id))
  const rows: BoardRow[] = [
    ...ranked.map(({ participant_id, rank, tied, score, deduction, tie_break }) =>
      ({ ...person(participant_id), result: { rank, tied, score, deduction, tie_break } })),
    ...participants.filter(({ id, absent }) => !absent && !announced.has(id)).map(({ id }) => ({ ...person(id), result: null })),
  ]
  return { title, rows }
}

function compose(db: Database, { categories, participants, ...event }: EventDetail): Board {
  const overall = savedOverall(db, event.id)
  return {
    event,
    categories: categories.map((category) => table(category.name, participants, savedCells(db, category.id), criteria(category.aspects))),
    overall: overall ? table('Juara umum', participants, JSON.parse(overall.result) as Saved[], criteria(categories)) : null,
  }
}

/** Lomba yang masih disiapkan tidak terlihat publik. */
export function readBoard(db: Database, id: number): Board {
  if (findEvent(db, id).status === 'draft') throw new HttpError(404, 'Lomba tidak ditemukan.')
  return compose(db, readEvent(db, id))
}

export function publicEvents(db: Database): EventSummary[] {
  return db.all("SELECT * FROM events WHERE status <> 'draft' ORDER BY held_on DESC, id DESC")
}
