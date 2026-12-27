/** Satu-satunya tempat yang membaca semua nilai mentah. Hanya dipakai jalur panitia. */
import type { Deduction } from '../../../shared/api.ts'
import type { Database } from '../base/database.ts'
import { readEvent } from '../events/store.ts'
import type { RawResults } from '../scoring/recap.ts'

export function listDeductions(db: Database, event: number): Deduction[] {
  return db.all(
    `SELECT d.* FROM deductions d JOIN participants p ON p.id = d.participant_id WHERE p.event_id = ? ORDER BY d.id`, event)
}

export function readResults(db: Database, id: number): RawResults {
  return {
    event: readEvent(db, id),
    scores: db.all('SELECT s.* FROM scores s JOIN participants p ON p.id = s.participant_id WHERE p.event_id = ?', id),
    submitted: db.all('SELECT s.* FROM submissions s JOIN participants p ON p.id = s.participant_id WHERE p.event_id = ?', id),
    deductions: listDeductions(db, id),
  }
}
