/** Mengesahkan hasil, membatalkannya, dan memeriksa sidik berita acara. */
import { randomBytes } from 'node:crypto'
import type { Certificate, CertificateSummary, Verification } from '../../../shared/api.ts'
import type { Database } from '../base/database.ts'
import { HttpError } from '../base/reply.ts'
import { findEvent, requireStatus } from '../events/store.ts'
import { note } from '../history.ts'
import { readResults } from '../results/read.ts'
import { computeStandings } from '../scoring/recap.ts'
import { composeDocument, digestOf } from './document.ts'

type Row = Certificate & { event_id: number; nonce: string }

export function listCertificates(db: Database, event: number): CertificateSummary[] {
  return db.all(
    `SELECT id, revision, digest, sealed_at, sealed_by, revoked_at, revoke_reason FROM certificates
     WHERE event_id = ? ORDER BY revision DESC`, event)
}

export function findCertificate(db: Database, id: number): Certificate {
  const row = db.get<Row>('SELECT * FROM certificates WHERE id = ?', id)
  if (!row) throw new HttpError(404, 'Berita acara tidak ditemukan.')
  const { event_id: _, nonce: __, ...certificate } = row
  return certificate
}

export function seal(db: Database, id: number, actor: string): Certificate {
  return db.transaction(() => {
    const event = findEvent(db, id)
    requireStatus(event, 'open')
    const raw = readResults(db, event.id)
    if (!computeStandings(raw).overall) {
      throw new HttpError(409, 'Hasil baru bisa disahkan setelah semua lembar nilai diserahkan.')
    }
    const revision = listCertificates(db, event.id).length + 1
    const sealedAt = Date.now()
    const nonce = randomBytes(16).toString('hex')
    const document = composeDocument(raw, { revision, sealedAt, sealedBy: actor, nonce })
    const digest = digestOf(document)
    const certificate = db.insert(
      'INSERT INTO certificates (event_id, revision, nonce, document, digest, sealed_at, sealed_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      event.id, revision, nonce, document, digest, sealedAt, actor)
    db.run("UPDATE events SET status = 'sealed' WHERE id = ?", event.id)
    note(db, { event: event.id, actor, action: 'sahkan hasil', detail: `Berita acara ke-${revision}, sidik ${digest}` })
    return findCertificate(db, certificate)
  })
}

export function revoke(db: Database, id: number, actor: string, reason: string): void {
  db.transaction(() => {
    const event = findEvent(db, id)
    if (event.status !== 'sealed') throw new HttpError(409, 'Hasil lomba ini belum disahkan.')
    db.run('UPDATE certificates SET revoked_at = ?, revoke_reason = ? WHERE event_id = ? AND revoked_at IS NULL', Date.now(), reason, event.id)
    db.run("UPDATE events SET status = 'open' WHERE id = ?", event.id)
    note(db, { event: event.id, actor, action: 'batalkan pengesahan', detail: reason })
  })
}

/** Susun ulang berita acaranya dari data sekarang. Sidiknya hanya sama bila tidak ada satu nilai pun yang berubah. */
function stillMatches(db: Database, row: Row): boolean {
  const raw = readResults(db, row.event_id)
  if (!computeStandings(raw).overall) return false
  const document = composeDocument(raw, { revision: row.revision, sealedAt: row.sealed_at, sealedBy: row.sealed_by, nonce: row.nonce })
  return digestOf(document) === row.digest && document === row.document
}

/** Boleh dipanggil siapa saja, jadi jawabannya tidak memuat nilai, juara, atau alasan pembatalan. */
export function verify(db: Database, digest: string): Verification {
  const row = db.get<Row>('SELECT * FROM certificates WHERE digest = ?', digest)
  if (!row) return { status: 'unknown' }
  const event = findEvent(db, row.event_id)
  return {
    status: row.revoked_at ? 'revoked' : stillMatches(db, row) ? 'valid' : 'altered',
    event: event.name,
    held_on: event.held_on,
    revision: row.revision,
    sealed_at: row.sealed_at,
    revoked_at: row.revoked_at,
  }
}
