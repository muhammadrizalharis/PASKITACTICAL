/** Pengelolaan akun dan catatan audit. Khusus panitia. */
import { createUser, findUser, invite, listUsers, setActive } from '../accounts.ts'
import { recent, record } from '../audit.ts'
import type { Database } from '../database.ts'
import { choice, integer, optional, toggle } from '../fields.ts'
import { route, type Route } from '../http.ts'
import { HttpError, json } from '../reply.ts'
import { fullName, username } from './auth.ts'

export function manageRoutes(db: Database): Route[] {
  function existing(id: number) {
    const user = findUser(db, id)
    if (!user) throw new HttpError(404, 'Akun tidak ditemukan.')
    return user
  }

  return [
    route({
      method: 'GET',
      path: '/api/manage/users',
      access: 'admin',
      summary: 'Semua akun.',
      handle: () => listUsers(db),
    }),
    route({
      method: 'POST',
      path: '/api/manage/users',
      access: 'admin',
      summary: 'Buat akun. Jawabannya memuat kode sekali pakai yang berlaku tiga hari. Perannya tidak bisa diubah lagi.',
      body: { username, name: fullName, role: choice('Peran', ['judge', 'operator', 'admin']) },
      handle({ body, user: admin }) {
        const user = createUser(db, body.username, body.name, body.role)
        record(db, admin.username, 'buat akun', `${user.username}: ${user.role}`)
        return json(invite(db, user.id), 201)
      },
    }),
    route({
      method: 'PUT',
      path: '/api/manage/users/:id',
      access: 'admin',
      summary: 'Aktifkan atau nonaktifkan akun. Akun yang dinonaktifkan langsung keluar.',
      body: { active: toggle('Aktif') },
      handle({ params, body, user: admin }) {
        const user = setActive(db, existing(params.id).id, body.active)
        record(db, admin.username, body.active ? 'aktifkan akun' : 'nonaktifkan akun', user.username)
        return user
      },
    }),
    route({
      method: 'POST',
      path: '/api/manage/users/:id/code',
      access: 'admin',
      summary: 'Terbitkan kode baru untuk orang yang lupa kata sandi. Kata sandi dan sesi lamanya langsung tidak berlaku.',
      handle({ params, user: admin }) {
        const user = existing(params.id)
        if (user.id === admin.id) throw new HttpError(409, 'Untuk akun sendiri, pakai menu Akun.')
        record(db, admin.username, 'terbitkan kode baru', user.username)
        return invite(db, user.id)
      },
    }),
    route({
      method: 'GET',
      path: '/api/manage/audit',
      access: 'admin',
      summary: 'Catatan audit akun terbaru.',
      query: { limit: optional(integer('Batas', 1, 500)) },
      handle: ({ query }) => recent(db, query.limit ?? 100),
    }),
  ]
}
