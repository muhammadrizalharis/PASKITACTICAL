/** Mengatur lomba, kategori, aspek, dan juri. Khusus panitia, dan hanya selama persiapan. */
import { randomInt } from 'node:crypto'
import type { EventDetail } from '../../../shared/api.ts'
import { findUser } from '../base/accounts.ts'
import type { Database } from '../base/database.ts'
import { choice, integer, text } from '../base/fields.ts'
import { route, type Route } from '../base/http.ts'
import { HttpError, json } from '../base/reply.ts'
import { note } from '../history.ts'
import { MIN_TRIMMED } from '../scoring/calculate.ts'
import { findAspect, findCategory, findEvent, listEvents, listParticipants, readEvent, requireStatus } from './store.ts'

export const reason = text('Alasan', { min: 5, max: 200 })

/** Semua hasil dihitung ulang dari nilai mentah setiap kali diminta, jadi ukuran lombanya dibatasi. */
const LIMITS = { events: 200, categories: 12, aspects: 60, judges: 15 }
/** Setiap pilihan menjadi satu tombol di HP juri. */
const MAX_CHOICES = 21

const eventFields = {
  name: text('Nama lomba', { max: 80 }),
  place: text('Tempat', { min: 0, max: 80 }),
  held_on: text('Tanggal', { max: 10, pattern: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, rule: 'Tanggal harus berbentuk TTTT-BB-HH.' }),
  method: choice('Cara hitung', ['mean', 'trimmed']),
}
const categoryFields = { name: text('Nama kategori', { max: 60 }), weight: integer('Bobot kategori', 0, 1000) }
const aspectFields = {
  name: text('Nama aspek', { max: 60 }),
  weight: integer('Bobot aspek', 1, 1000),
  min: integer('Nilai terendah', 0, 1000),
  max: integer('Nilai tertinggi', 1, 1000),
  step: integer('Kelipatan', 1, 1000),
}

function checkRange({ min, max, step }: { min: number; max: number; step: number }): void {
  if (max <= min || (max - min) % step) throw new HttpError(422, 'Rentang nilai harus habis dibagi kelipatannya.')
  if ((max - min) / step + 1 > MAX_CHOICES) {
    throw new HttpError(422, `Paling banyak ${MAX_CHOICES} pilihan nilai per aspek, supaya tombolnya tetap besar di HP. Perbesar kelipatannya.`)
  }
}

/** Sebab lomba belum bisa dimulai, atau null bila sudah siap. */
function notReady({ categories, participants, method }: EventDetail): string | null {
  if (!participants.length) return 'Belum ada peserta.'
  if (!categories.length) return 'Belum ada kategori.'
  if (categories.every(({ weight }) => !weight)) return 'Paling sedikit satu kategori harus punya bobot untuk juara umum.'
  const needed = method === 'trimmed' ? MIN_TRIMMED : 1
  for (const { name, aspects } of categories) {
    if (!aspects.length) return `Kategori ${name} belum punya aspek.`
    const short = aspects.find(({ judges }) => judges.length < needed)
    if (short) return `Aspek ${short.name} (${name}) butuh paling sedikit ${needed} juri.`
  }
  return null
}

/** `onBoard` dipanggil saat penilaian dimulai lagi, karena susunan di papan skor bisa sudah berbeda. */
export function setupRoutes(db: Database, onBoard: (event: number) => void): Route[] {
  const count = (sql: string, id: number) => db.get<{ total: number }>(`SELECT count(*) AS total ${sql}`, id)!.total

  function refuseScored(sql: string, id: number, what: string): void {
    if (count(sql, id)) throw new HttpError(409, `${what} sudah punya nilai atau pengurangan, jadi tidak bisa diubah atau dihapus.`)
  }
  const aspectScored = (id: number) => refuseScored('FROM scores WHERE aspect_id = ?', id, 'Aspek ini')

  function draftEvent(id: number) {
    const event = findEvent(db, id)
    requireStatus(event, 'draft')
    return event
  }
  function draftCategory(id: number) {
    const found = findCategory(db, id)
    requireStatus(found.event, 'draft')
    return found
  }
  function draftAspect(id: number) {
    const found = findAspect(db, id)
    requireStatus(found.event, 'draft')
    return found
  }

  return [
    route({
      method: 'GET',
      path: '/api/events',
      access: 'staff',
      summary: 'Semua lomba.',
      handle: () => listEvents(db),
    }),
    route({
      method: 'POST',
      path: '/api/events',
      access: 'admin',
      summary: 'Buat lomba. `mean` memakai rata-rata semua juri, `trimmed` membuang satu nilai tertinggi dan satu terendah dulu.',
      body: eventFields,
      handle({ body, user }) {
        if (listEvents(db).length >= LIMITS.events) throw new HttpError(409, `Paling banyak ${LIMITS.events} lomba.`)
        const id = db.insert('INSERT INTO events (name, place, held_on, method) VALUES (?, ?, ?, ?)', body.name, body.place, body.held_on, body.method)
        note(db, { event: id, actor: user.username, action: 'buat lomba', detail: body.name })
        return json(findEvent(db, id), 201)
      },
    }),
    route({
      method: 'GET',
      path: '/api/events/:id',
      access: 'staff',
      summary: 'Susunan lomba: kategori, aspek, juri, dan peserta.',
      handle: ({ params }) => readEvent(db, params.id),
    }),
    route({
      method: 'PUT',
      path: '/api/events/:id',
      access: 'admin',
      summary: 'Ubah nama, tempat, tanggal, atau cara hitung. Hanya selama persiapan.',
      body: eventFields,
      handle({ params, body, user }) {
        draftEvent(params.id)
        db.run('UPDATE events SET name = ?, place = ?, held_on = ?, method = ? WHERE id = ?', body.name, body.place, body.held_on, body.method, params.id)
        note(db, { event: params.id, actor: user.username, action: 'ubah lomba', detail: `${body.name}, ${body.held_on}, ${body.method}` })
        return findEvent(db, params.id)
      },
    }),
    route({
      method: 'DELETE',
      path: '/api/events/:id',
      access: 'admin',
      summary: 'Hapus lomba yang belum punya nilai. Riwayatnya tetap disimpan.',
      handle({ params, user }) {
        const event = draftEvent(params.id)
        refuseScored('FROM scores s JOIN participants p ON p.id = s.participant_id WHERE p.event_id = ?', event.id, 'Lomba ini')
        refuseScored('FROM deductions d JOIN participants p ON p.id = d.participant_id WHERE p.event_id = ?', event.id, 'Lomba ini')
        refuseScored('FROM certificates WHERE event_id = ?', event.id, 'Lomba ini')
        db.transaction(() => {
          db.run('DELETE FROM events WHERE id = ?', event.id)
          note(db, { event: event.id, actor: user.username, action: 'hapus lomba', detail: event.name })
        })
      },
    }),
    route({
      method: 'POST',
      path: '/api/events/:id/categories',
      access: 'admin',
      summary: 'Tambah kategori. Kategori berbobot 0 punya peringkat sendiri tetapi tidak ikut juara umum.',
      body: categoryFields,
      handle({ params, body, user }) {
        const event = draftEvent(params.id)
        if (count('FROM categories WHERE event_id = ?', event.id) >= LIMITS.categories) throw new HttpError(409, `Paling banyak ${LIMITS.categories} kategori.`)
        const id = db.insert('INSERT INTO categories (event_id, name, weight) VALUES (?, ?, ?)', event.id, body.name, body.weight)
        note(db, { event: event.id, actor: user.username, action: 'tambah kategori', detail: `${body.name}, bobot ${body.weight}` })
        return json(findCategory(db, id).category, 201)
      },
    }),
    route({
      method: 'PUT',
      path: '/api/categories/:id',
      access: 'admin',
      summary: 'Ubah nama atau bobot kategori.',
      body: categoryFields,
      handle({ params, body, user }) {
        const { category, event } = draftCategory(params.id)
        db.run('UPDATE categories SET name = ?, weight = ? WHERE id = ?', body.name, body.weight, category.id)
        note(db, { event: event.id, actor: user.username, action: 'ubah kategori', detail: `${category.name}, bobot ${category.weight} → ${body.name}, bobot ${body.weight}` })
      },
    }),
    route({
      method: 'DELETE',
      path: '/api/categories/:id',
      access: 'admin',
      summary: 'Hapus kategori yang belum punya nilai, beserta aspeknya.',
      handle({ params, user }) {
        const { category, event } = draftCategory(params.id)
        refuseScored('FROM scores s JOIN aspects a ON a.id = s.aspect_id WHERE a.category_id = ?', category.id, 'Kategori ini')
        refuseScored('FROM deductions WHERE category_id = ?', category.id, 'Kategori ini')
        db.run('DELETE FROM categories WHERE id = ?', category.id)
        note(db, { event: event.id, actor: user.username, action: 'hapus kategori', detail: category.name })
      },
    }),
    route({
      method: 'POST',
      path: '/api/categories/:id/aspects',
      access: 'admin',
      summary: `Tambah aspek penilaian. Pilihan nilainya dari \`min\` sampai \`max\` tiap \`step\`, paling banyak ${MAX_CHOICES} pilihan.`,
      body: aspectFields,
      handle({ params, body, user }) {
        const { category, event } = draftCategory(params.id)
        checkRange(body)
        if (count('FROM aspects a JOIN categories c ON c.id = a.category_id WHERE c.event_id = ?', event.id) >= LIMITS.aspects) throw new HttpError(409, `Paling banyak ${LIMITS.aspects} aspek per lomba.`)
        const id = db.insert('INSERT INTO aspects (category_id, name, weight, min, max, step) VALUES (?, ?, ?, ?, ?, ?)',
          category.id, body.name, body.weight, body.min, body.max, body.step)
        note(db, { event: event.id, actor: user.username, action: 'tambah aspek', detail: `${category.name}: ${body.name}, bobot ${body.weight}, ${body.min}–${body.max}` })
        return json(findAspect(db, id).aspect, 201)
      },
    }),
    route({
      method: 'PUT',
      path: '/api/aspects/:id',
      access: 'admin',
      summary: 'Ubah aspek. Rentang nilai tidak bisa diubah lagi setelah ada nilai masuk.',
      body: aspectFields,
      handle({ params, body, user }) {
        const { aspect, event } = draftAspect(params.id)
        checkRange(body)
        if (aspect.min !== body.min || aspect.max !== body.max || aspect.step !== body.step) aspectScored(aspect.id)
        db.run('UPDATE aspects SET name = ?, weight = ?, min = ?, max = ?, step = ? WHERE id = ?', body.name, body.weight, body.min, body.max, body.step, aspect.id)
        note(db, { event: event.id, actor: user.username, action: 'ubah aspek', detail: `${aspect.name}, bobot ${aspect.weight} → ${body.name}, bobot ${body.weight}, ${body.min}–${body.max}` })
      },
    }),
    route({
      method: 'DELETE',
      path: '/api/aspects/:id',
      access: 'admin',
      summary: 'Hapus aspek yang belum punya nilai.',
      handle({ params, user }) {
        const { aspect, event } = draftAspect(params.id)
        aspectScored(aspect.id)
        db.run('DELETE FROM aspects WHERE id = ?', aspect.id)
        note(db, { event: event.id, actor: user.username, action: 'hapus aspek', detail: aspect.name })
      },
    }),
    route({
      method: 'PUT',
      path: '/api/aspects/:id/judges/:judge',
      access: 'admin',
      summary: 'Tugaskan juri ke sebuah aspek. Lembar juri itu yang sudah diserahkan terbuka lagi, karena tugasnya bertambah.',
      handle({ params, user }) {
        const { aspect, event } = draftAspect(params.id)
        const judge = findUser(db, params.judge)
        if (judge?.role !== 'judge' || !judge.active) throw new HttpError(404, 'Juri tidak ditemukan atau tidak aktif.')
        if (count('FROM assignments WHERE aspect_id = ?', aspect.id) >= LIMITS.judges) throw new HttpError(409, `Paling banyak ${LIMITS.judges} juri per aspek.`)
        db.transaction(() => {
          if (!db.run('INSERT OR IGNORE INTO assignments (aspect_id, judge_id) VALUES (?, ?)', aspect.id, judge.id)) return
          db.run('DELETE FROM submissions WHERE judge_id = ? AND participant_id IN (SELECT id FROM participants WHERE event_id = ?)', judge.id, event.id)
          note(db, { event: event.id, actor: user.username, action: 'tugaskan juri', detail: `${judge.name} (${judge.username}): ${aspect.name}` })
        })
      },
    }),
    route({
      method: 'DELETE',
      path: '/api/aspects/:id/judges/:judge',
      access: 'admin',
      summary: 'Lepas juri dari sebuah aspek. Nilainya tetap disimpan tetapi tidak dihitung lagi, untuk semua peserta.',
      handle({ params, user }) {
        const { aspect, event } = draftAspect(params.id)
        const judge = findUser(db, params.judge)
        if (!judge || !db.run('DELETE FROM assignments WHERE aspect_id = ? AND judge_id = ?', aspect.id, judge.id)) {
          throw new HttpError(404, 'Juri itu tidak ditugaskan di sini.')
        }
        note(db, { event: event.id, actor: user.username, action: 'lepas juri', detail: `${judge.name} (${judge.username}): ${aspect.name}` })
      },
    }),
    route({
      method: 'POST',
      path: '/api/events/:id/draw',
      access: 'admin',
      summary: 'Acak nomor undian semua peserta.',
      handle({ params, user }) {
        const event = draftEvent(params.id)
        refuseScored('FROM scores s JOIN participants p ON p.id = s.participant_id WHERE p.event_id = ?', event.id, 'Peserta lomba ini')
        const drawn = listParticipants(db, event.id)
        for (let i = drawn.length - 1; i > 0; i--) {
          const other = randomInt(i + 1)
          ;[drawn[i], drawn[other]] = [drawn[other]!, drawn[i]!]
        }
        db.transaction(() => {
          // Dikosongkan dulu, karena nomor yang sama tidak boleh ada dua walau hanya sesaat.
          db.run('UPDATE participants SET number = -id WHERE event_id = ?', event.id)
          for (const [i, { id }] of drawn.entries()) db.run('UPDATE participants SET number = ? WHERE id = ?', i + 1, id)
          note(db, { event: event.id, actor: user.username, action: 'undi nomor', detail: drawn.map(({ name }, i) => `${i + 1} ${name}`).join(', ') })
        })
        return listParticipants(db, event.id)
      },
    }),
    route({
      method: 'POST',
      path: '/api/events/:id/open',
      access: 'admin',
      summary: 'Mulai penilaian. Susunan dan bobot terkunci, dan juri bisa mengisi.',
      handle({ params, user }) {
        const event = draftEvent(params.id)
        const problem = notReady(readEvent(db, event.id))
        if (problem) throw new HttpError(409, problem)
        db.run("UPDATE events SET status = 'open' WHERE id = ?", event.id)
        note(db, { event: event.id, actor: user.username, action: 'mulai penilaian' })
        onBoard(event.id)
        return findEvent(db, event.id)
      },
    }),
    route({
      method: 'POST',
      path: '/api/events/:id/pause',
      access: 'admin',
      summary: 'Kembalikan ke persiapan, misalnya karena seorang juri berhalangan. Semua pengumuman harus ditarik dulu.',
      body: { reason },
      handle({ params, body, user }) {
        const event = findEvent(db, params.id)
        requireStatus(event, 'open')
        const announced = count('FROM announcements n JOIN categories c ON c.id = n.category_id WHERE c.event_id = ?', event.id) +
          count('FROM overall_announcements WHERE event_id = ?', event.id)
        if (announced) throw new HttpError(409, 'Tarik dulu semua pengumuman, supaya papan skor tidak menampilkan hasil dari aturan lama.')
        db.run("UPDATE events SET status = 'draft' WHERE id = ?", event.id)
        note(db, { event: event.id, actor: user.username, action: 'kembali ke persiapan', detail: body.reason })
        return findEvent(db, event.id)
      },
    }),
  ]
}
