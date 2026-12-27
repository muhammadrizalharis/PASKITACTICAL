import { findUser } from '../base/accounts.ts'
import type { Database } from '../base/database.ts'
import { integer, text } from '../base/fields.ts'
import { route, type Route } from '../base/http.ts'
import { Limiter } from '../base/limiter.ts'
import { HttpError } from '../base/reply.ts'
import { reason } from '../events/setup.ts'
import { judgeEvents, readProgress, saveScore, submitSheet, unlockSheet } from './sheets.ts'

const id = (label: string) => integer(label, 1, Number.MAX_SAFE_INTEGER)

export function judgingRoutes(db: Database): Route[] {
  // Jauh di atas kecepatan orang menekan, tetapi cukup untuk mencegah riwayat dipenuhi. HP juri mengirim ulang sendiri.
  const pace = new Limiter(300, 1)
  return [
    route({
      method: 'GET',
      path: '/api/judge/sheets',
      access: 'judge',
      summary: 'Tugas juri ini di lomba yang sedang dinilai, beserta nilainya sendiri.',
      handle: ({ user }) => judgeEvents(db, user.id),
    }),
    route({
      method: 'POST',
      path: '/api/judge/scores',
      access: 'judge',
      summary: 'Simpan satu nilai. Mengirim ulang `key` yang sama aman: nilainya tidak ditulis dua kali.',
      body: {
        key: text('Kunci kiriman', { max: 32, pattern: /^[0-9a-f]{32}$/, rule: 'Kunci kiriman harus 32 angka heksadesimal.' }),
        participant: id('Peserta'),
        aspect: id('Aspek'),
        value: integer('Nilai', 0, 1000),
      },
      handle({ user, body }) {
        if (!pace.take(String(user.id))) throw new HttpError(429, 'Terlalu banyak kiriman. Coba lagi sebentar.')
        return saveScore(db, user, body)
      },
    }),
    route({
      method: 'POST',
      path: '/api/judge/submit',
      access: 'judge',
      summary: 'Serahkan lembar satu peserta. Setelah ini terkunci.',
      body: { participant: id('Peserta') },
      handle: ({ user, body }) => submitSheet(db, user, body.participant),
    }),
    route({
      method: 'GET',
      path: '/api/events/:id/progress',
      access: 'staff',
      summary: 'Lembar mana yang sudah diisi dan diserahkan. Isi nilainya tidak ikut dikirim.',
      handle: ({ params }) => readProgress(db, params.id),
    }),
    route({
      method: 'POST',
      path: '/api/participants/:id/unlock',
      access: 'admin',
      summary: 'Buka kunci lembar seorang juri untuk peserta ini. Alasannya masuk riwayat.',
      body: { judge: id('Juri'), reason },
      handle({ params, body, user }) {
        const judge = findUser(db, body.judge)
        if (!judge) throw new HttpError(404, 'Juri tidak ditemukan.')
        unlockSheet(db, user.username, params.id, judge, body.reason)
      },
    }),
  ]
}
