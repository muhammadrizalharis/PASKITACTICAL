/** Isi basis data dengan contoh: dua lomba, sekolah, dan orang yang semuanya karangan. */
import { randomBytes } from 'node:crypto'
import type { DeductionKind, EventDetail, Method } from '../../shared/api.ts'
import type { Role, User } from '../../shared/base.ts'
import { openDatabase } from './app.ts'
import { createUser, findByUsername, invite, setPassword } from './base/accounts.ts'
import type { Database } from './base/database.ts'
import { announceCategory, announceOverall } from './board/announce.ts'
import { seal } from './certificates/certificates.ts'
import { readEvent } from './events/store.ts'
import { note } from './history.ts'
import { saveScore, submitSheet } from './judging/sheets.ts'
import { KINDS } from './results/deductions.ts'
import { loadSettings } from './settings.ts'

const PEOPLE: [username: string, name: string, role: Role][] = [
  ['panitia-demo', 'Panitia Karangan', 'admin'],
  ['operator-demo', 'Operator Karangan', 'operator'],
  ['juri-satu', 'Juri Karangan Satu', 'judge'],
  ['juri-dua', 'Juri Karangan Dua', 'judge'],
  ['juri-tiga', 'Juri Karangan Tiga', 'judge'],
  ['juri-empat', 'Juri Karangan Empat', 'judge'],
]

/** Nama, asal, dan tingkat kemampuan di tiap kategori. */
const TEAMS = [
  ['Pasukan Elang Khayal', 'SMA Negeri Antah Berantah 1', [84, 78, 88, 80]],
  ['Pasukan Rajawali Fiktif', 'SMK Angan-Angan 2', [74, 82, 76, 90]],
  ['Pasukan Garuda Contoh', 'SMA Contoh Bahari', [88, 84, 80, 78]],
  ['Pasukan Merpati Rekaan', 'MA Negeri Dongeng 3', [80, 86, 74, 84]],
  ['Pasukan Cendrawasih Imajinasi', 'SMA Khayalan Nusa', [90, 90, 84, 86]],
  ['Pasukan Camar Karangan', 'SMK Pesisir Fiktif', [82, 80, 90, 76]],
  ['Pasukan Kasuari Andai', 'SMA Negeri Umpama 4', [76, 74, 82, 88]],
  ['Pasukan Maleo Misalnya', 'MA Rekaan Timur', [78, 88, 78, 82]],
] as const

const CATEGORIES = [
  { name: 'PBB Dasar', weight: 60, aspects: [['Kekompakan', 40], ['Ketepatan gerakan', 35], ['Sikap', 25]] },
  { name: 'Variasi Formasi', weight: 30, aspects: [['Kreativitas', 60], ['Kerapian formasi', 40]] },
  { name: 'Komandan', weight: 10, aspects: [['Suara dan aba-aba', 50], ['Penguasaan pasukan', 50]] },
  { name: 'Kostum', weight: 0, aspects: [['Keserasian', 100]] },
] as const

const DEDUCTIONS: [team: number, category: number, kind: DeductionKind, points: number, reason: string][] = [
  [1, 0, 'time', 3, 'Melewati batas waktu 14 detik'],
  [4, 0, 'line', 2, 'Dua anggota menginjak garis batas'],
  [6, 1, 'count', 3, 'Jumlah anggota kurang satu orang'],
]

/** Nilai karangan yang selalu sama. Tiap aspek dan tiap juri sedikit bergeser dari kemampuan pasukannya. */
const value = (team: number, level: number, aspect: number, judge: number) =>
  level + 2 * ((aspect * 2 + (team % 2)) % 3) - 2 + [0, 2, -2, 4][(team + aspect + judge) % 4]!

function createEvent(db: Database, name: string, held_on: string, method: Method, judges: User[], teams: number): EventDetail {
  const id = db.insert('INSERT INTO events (name, place, held_on, method) VALUES (?, ?, ?, ?)', name, 'Lapangan Karangan, Kota Khayal', held_on, method)
  for (const category of CATEGORIES) {
    const categoryId = db.insert('INSERT INTO categories (event_id, name, weight) VALUES (?, ?, ?)', id, category.name, category.weight)
    for (const [aspect, weight] of category.aspects) {
      const aspectId = db.insert('INSERT INTO aspects (category_id, name, weight, min, max, step) VALUES (?, ?, ?, 60, 100, 2)', categoryId, aspect, weight)
      for (const judge of judges) db.run('INSERT INTO assignments (aspect_id, judge_id) VALUES (?, ?)', aspectId, judge.id)
    }
  }
  for (const [i, [team, origin]] of TEAMS.slice(0, teams).entries()) {
    db.run('INSERT INTO participants (event_id, number, name, origin) VALUES (?, ?, ?, ?)', id, i + 1, team, origin)
  }
  db.run("UPDATE events SET status = 'open' WHERE id = ?", id)
  note(db, { event: id, actor: '(data contoh)', action: 'buat lomba', detail: name })
  return readEvent(db, id)
}

function judge({ id, categories, participants }: EventDetail, db: Database, judges: User[], finished: number): void {
  for (const [team, participant] of participants.slice(0, finished).entries()) {
    for (const [i, person] of judges.entries()) {
      for (const [c, { aspects }] of categories.entries()) {
        for (const [a, aspect] of aspects.entries()) {
          const key = randomBytes(16).toString('hex')
          saveScore(db, person, { key, participant: participant.id, aspect: aspect.id, value: value(team, TEAMS[team]![2][c]!, a, i) })
        }
      }
      submitSheet(db, person, participant.id)
    }
  }
  for (const [team, category, kind, points, reason] of DEDUCTIONS.filter(([team]) => team < finished)) {
    db.run('INSERT INTO deductions (participant_id, category_id, kind, points, reason, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      participants[team]!.id, categories[category]!.id, kind, points, reason, Date.now(), 'operator-demo')
    note(db, { event: id, actor: 'operator-demo', action: 'kurangi nilai', participant: participants[team], detail: `${categories[category]!.name}: −${points} (${KINDS[kind]}) ${reason}` })
  }
}

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

const db = openDatabase(loadSettings().databasePath)
if (PEOPLE.some(([username]) => findByUsername(db, username))) {
  console.error('Data contoh sudah ada.')
  process.exit(1)
}

console.log('Akun contoh. Kata sandinya hanya ditampilkan sekali:\n')
const judges: User[] = []
for (const [username, name, role] of PEOPLE) {
  const password = randomBytes(12).toString('base64url')
  const user = createUser(db, username, name, role)
  await setPassword(db, user.id, password)
  if (role === 'judge') judges.push(user)
  console.log(username.padEnd(16), password)
}
console.log('\nAkun yang belum diaktifkan, untuk mencoba kode sekali pakai:\n')
console.log('juri-cadangan'.padEnd(16), invite(db, createUser(db, 'juri-cadangan', 'Juri Karangan Cadangan', 'judge').id).code)

const past = createEvent(db, 'Piala Khayalan I', day(-30), 'mean', judges, 6)
judge(past, db, judges, 6)
seal(db, past.id, 'panitia-demo')
for (const { id } of past.categories) announceCategory(db, past.id, id, null)
announceOverall(db, past.id)

const today = createEvent(db, 'Piala Khayalan II', day(0), 'trimmed', judges, 8)
judge(today, db, judges, 5)
for (const { id } of today.participants.slice(0, 4)) announceCategory(db, today.id, today.categories[0]!.id, id)
for (const { id } of today.participants.slice(0, 3)) announceCategory(db, today.id, today.categories[1]!.id, id)
db.close()
