/** Lembar nilai. Setiap kueri di sini disaring menurut jurinya, jadi juri tidak pernah menerima nilai juri lain. */
import type { EventSummary, JudgeAspect, JudgeEvent, Participant, Progress } from '../../../shared/api.ts'
import type { Database } from '../base/database.ts'
import { HttpError } from '../base/reply.ts'
import { findParticipant, listParticipants, readEvent, requireStatus } from '../events/store.ts'
import { note } from '../history.ts'

export interface Judge {
  id: number
  username: string
}

export interface Entry {
  key: string
  participant: number
  aspect: number
  value: number
}

function tasks(db: Database, judge: number, event: number): JudgeAspect[] {
  return db.all(
    `SELECT a.id, a.name, c.name AS category, a.min, a.max, a.step FROM assignments s
     JOIN aspects a ON a.id = s.aspect_id JOIN categories c ON c.id = a.category_id
     WHERE s.judge_id = ? AND c.event_id = ? ORDER BY c.id, a.id`, judge, event)
}

/** Lomba yang sedang dinilai dan menugaskan juri ini. */
export function judgeEvents(db: Database, judge: number): JudgeEvent[] {
  return db.all<EventSummary>("SELECT * FROM events WHERE status = 'open' ORDER BY held_on, id").flatMap((event) => {
    const aspects = tasks(db, judge, event.id)
    if (!aspects.length) return []
    return [{
      event,
      aspects,
      participants: listParticipants(db, event.id).filter(({ absent }) => !absent),
      scores: db.all(
        `SELECT s.participant_id, s.aspect_id, s.value FROM scores s JOIN participants p ON p.id = s.participant_id
         WHERE s.judge_id = ? AND p.event_id = ?`, judge, event.id),
      submitted: db.all<{ participant_id: number }>(
        `SELECT s.participant_id FROM submissions s JOIN participants p ON p.id = s.participant_id
         WHERE s.judge_id = ? AND p.event_id = ?`, judge, event.id).map(({ participant_id }) => participant_id),
    }]
  })
}

const isSubmitted = (db: Database, participant: number, judge: number) =>
  db.get('SELECT 1 FROM submissions WHERE participant_id = ? AND judge_id = ?', participant, judge) !== undefined

/** Peserta di lomba yang memang dinilai juri ini. Yang lain dijawab seperti tidak ada. */
function assigned(db: Database, judge: Judge, id: number): { participant: Participant; event: EventSummary; aspects: JudgeAspect[] } {
  const { participant, event } = findParticipant(db, id)
  const aspects = tasks(db, judge.id, event.id)
  if (!aspects.length || participant.absent) throw new HttpError(404, 'Peserta tidak ditemukan.')
  return { participant, event, aspects }
}

/**
 * Simpan satu nilai. Kiriman dengan `key` yang sudah pernah diterima dijawab berhasil tanpa menulis apa pun,
 * jadi HP boleh mengirim ulang kapan saja, termasuk setelah nilainya diganti lagi.
 */
export function saveScore(db: Database, judge: Judge, { key, participant: id, aspect: aspectId, value }: Entry): { saved: boolean } {
  const request = [judge.id, id, aspectId, value].join(':')
  return db.transaction(() => {
    const earlier = db.get<{ request: string }>('SELECT request FROM history WHERE key = ?', key)
    if (earlier) {
      if (earlier.request !== request) throw new HttpError(409, 'Kunci kiriman ini sudah dipakai untuk nilai lain.')
      return { saved: false }
    }
    const { participant, event, aspects } = assigned(db, judge, id)
    const aspect = aspects.find((task) => task.id === aspectId)
    if (!aspect) throw new HttpError(404, 'Aspek ini bukan tugas Anda.')
    requireStatus(event, 'open')
    if (isSubmitted(db, participant.id, judge.id)) throw new HttpError(409, 'Lembar ini sudah diserahkan. Minta panitia membuka kuncinya.')
    if (value < aspect.min || value > aspect.max || (value - aspect.min) % aspect.step) {
      throw new HttpError(422, `Nilai ${aspect.name} harus ${aspect.min}–${aspect.max} dengan kelipatan ${aspect.step}.`)
    }
    const before = db.get<{ value: number }>(
      'SELECT value FROM scores WHERE participant_id = ? AND aspect_id = ? AND judge_id = ?', participant.id, aspect.id, judge.id)
    db.run('INSERT OR REPLACE INTO scores (participant_id, aspect_id, judge_id, value) VALUES (?, ?, ?, ?)', participant.id, aspect.id, judge.id, value)
    note(db, {
      event: event.id, actor: judge.username, action: 'isi nilai', participant, key, request,
      detail: `${aspect.name}: ${before ? `${before.value} → ` : ''}${value}`,
    })
    return { saved: true }
  })
}

/** Serahkan lembar. Menyerahkan dua kali tidak mengubah apa pun. */
export function submitSheet(db: Database, judge: Judge, id: number): void {
  db.transaction(() => {
    const { participant, event, aspects } = assigned(db, judge, id)
    requireStatus(event, 'open')
    if (isSubmitted(db, participant.id, judge.id)) return
    const { filled } = db.get<{ filled: number }>(
      `SELECT count(*) AS filled FROM scores s JOIN assignments g ON g.aspect_id = s.aspect_id AND g.judge_id = s.judge_id
       WHERE s.participant_id = ? AND s.judge_id = ?`, participant.id, judge.id)!
    if (filled < aspects.length) throw new HttpError(409, `Masih ada ${aspects.length - filled} aspek yang belum dinilai.`)
    db.run('INSERT INTO submissions (participant_id, judge_id) VALUES (?, ?)', participant.id, judge.id)
    note(db, { event: event.id, actor: judge.username, action: 'serahkan lembar', participant })
  })
}

export function unlockSheet(db: Database, actor: string, id: number, judge: Judge, reason: string): void {
  db.transaction(() => {
    const { participant, event } = findParticipant(db, id)
    requireStatus(event, 'open')
    if (!db.run('DELETE FROM submissions WHERE participant_id = ? AND judge_id = ?', participant.id, judge.id)) {
      throw new HttpError(409, 'Lembar ini tidak sedang terkunci.')
    }
    note(db, { event: event.id, actor, action: 'buka kunci lembar', participant, detail: `${judge.username}: ${reason}` })
  })
}

/** Kemajuan tiap lembar tanpa isi nilainya, supaya operator bisa memantau tanpa mengetahui hasilnya. */
export function readProgress(db: Database, id: number): Progress {
  const { categories, participants } = readEvent(db, id)
  const judges = new Map<number, Progress['judges'][number]>()
  for (const judge of categories.flatMap(({ aspects }) => aspects).flatMap((aspect) => aspect.judges)) {
    judges.set(judge.id, { ...judge, aspects: (judges.get(judge.id)?.aspects ?? 0) + 1 })
  }
  const filled = new Map(db.all<{ participant_id: number; judge_id: number; filled: number }>(
    `SELECT s.participant_id, s.judge_id, count(*) AS filled FROM scores s
     JOIN assignments g ON g.aspect_id = s.aspect_id AND g.judge_id = s.judge_id
     JOIN participants p ON p.id = s.participant_id WHERE p.event_id = ? GROUP BY s.participant_id, s.judge_id`, id,
  ).map((row) => [`${row.participant_id}:${row.judge_id}`, row.filled]))
  return {
    judges: [...judges.values()].sort((a, b) => a.id - b.id),
    sheets: participants.filter(({ absent }) => !absent).flatMap((participant) => [...judges.keys()].map((judge) => ({
      participant_id: participant.id,
      judge_id: judge,
      filled: filled.get(`${participant.id}:${judge}`) ?? 0,
      submitted: isSubmitted(db, participant.id, judge),
    }))),
  }
}
