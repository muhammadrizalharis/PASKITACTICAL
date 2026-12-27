/** Mengaktifkan akun, masuk, keluar, dan pengelolaan akun sendiri. Akun dibuat panitia, jadi tidak ada pendaftaran. */
import {
  activate, authenticate, checkPassword, closeSession, closeSessions, findByUsername, openSession, setPassword,
} from '../accounts.ts'
import { record } from '../audit.ts'
import type { Database } from '../database.ts'
import { secret, text } from '../fields.ts'
import { route, type Route } from '../http.ts'
import { Limiter } from '../limiter.ts'
import { HttpError, json } from '../reply.ts'
import type { BaseSettings } from '../settings.ts'

export const username = text('Nama pengguna', {
  min: 3,
  max: 32,
  pattern: /^[a-z0-9][a-z0-9.-]*$/,
  rule: 'Nama pengguna harus 3–32 huruf kecil, angka, titik, atau tanda hubung.',
})
export const fullName = text('Nama lengkap', { max: 60, pattern: /^\p{L}/u, rule: 'Nama lengkap harus diawali huruf.' })
export const newPassword = secret('Kata sandi', 10)

const TOO_MANY = 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.'

export function authRoutes(db: Database, settings: BaseSettings): Route[] {
  const byAccount = new Limiter(5, 15)
  const byAddress = new Limiter(50, 15)

  function cookie(token: string, seconds: number): Record<string, string> {
    const secure = settings.cookieSecure ? '; Secure' : ''
    return { 'Set-Cookie': `${settings.cookie}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure}` }
  }

  const signIn = (userId: number) =>
    cookie(openSession(db, userId, settings.sessionHours), settings.sessionHours * 3600)

  /** Alamat diperiksa lebih dulu, supaya satu alamat tidak bisa mengunci akun orang tanpa batas. */
  function attempt(account: string, address: string): () => void {
    if (!byAddress.take(address) || !byAccount.take(account)) throw new HttpError(429, TOO_MANY)
    return () => {
      byAccount.reset(account)
      byAddress.refund(address)
    }
  }

  // Nama yang tidak terdaftar tidak dicatat: orang kadang mengetik kata sandi di kolom nama.
  const known = (name: string) => findByUsername(db, name)?.username ?? '(tidak dikenal)'

  return [
    route({
      method: 'POST',
      path: '/api/auth/login',
      access: 'public',
      summary: 'Masuk. Sesinya disimpan di cookie.',
      body: { username, password: secret('Kata sandi', 1) },
      async handle({ body, address }) {
        const succeeded = attempt(`masuk:${body.username}`, address)
        const user = await authenticate(db, body.username, body.password)
        if (!user) {
          record(db, known(body.username), 'gagal masuk')
          throw new HttpError(401, 'Nama pengguna atau kata sandi salah.')
        }
        succeeded()
        record(db, user.username, 'masuk')
        return json(user, 200, signIn(user.id))
      },
    }),
    route({
      method: 'POST',
      path: '/api/auth/activate',
      access: 'public',
      summary: 'Tukar kode sekali pakai dari panitia dengan kata sandi, lalu langsung masuk.',
      body: {
        username,
        code: text('Kode', { max: 20, pattern: /^[0-9A-Z-]+$/, rule: 'Kode hanya berisi huruf besar, angka, dan tanda hubung.' }),
        password: newPassword,
      },
      async handle({ body, address }) {
        const succeeded = attempt(`kode:${body.username}`, address)
        const user = await activate(db, body.username, body.code, body.password)
        if (!user) {
          record(db, known(body.username), 'gagal memakai kode')
          throw new HttpError(401, 'Nama pengguna atau kodenya salah, sudah dipakai, atau kedaluwarsa.')
        }
        succeeded()
        record(db, user.username, 'pakai kode')
        return json(user, 200, signIn(user.id))
      },
    }),
    route({
      method: 'POST',
      path: '/api/auth/logout',
      access: 'user',
      summary: 'Akhiri sesi ini.',
      handle({ token }) {
        closeSession(db, token)
        return json({ ok: true }, 200, cookie('', 0))
      },
    }),
    route({
      method: 'POST',
      path: '/api/auth/logout-others',
      access: 'user',
      summary: 'Akhiri semua sesi lain milik akun ini.',
      handle: ({ user, token }) => ({ closed: closeSessions(db, user.id, token) }),
    }),
    route({
      method: 'GET',
      path: '/api/auth/me',
      access: 'user',
      summary: 'Akun yang sedang masuk.',
      handle: ({ user }) => user,
    }),
    route({
      method: 'POST',
      path: '/api/auth/password',
      access: 'user',
      summary: 'Ganti kata sandi. Sesi di perangkat lain berakhir.',
      body: { old: secret('Kata sandi sekarang', 1), new: secret('Kata sandi baru', 10) },
      async handle({ user, token, body }) {
        // Ikut dibatasi, supaya sesi yang tertinggal tidak bisa dipakai menebak kata sandinya.
        const key = `ulang:${user.id}`
        if (!byAccount.take(key)) throw new HttpError(429, TOO_MANY)
        await checkPassword(db, user.id, body.old)
        byAccount.reset(key)
        await setPassword(db, user.id, body.new, token)
        record(db, user.username, 'ganti kata sandi')
      },
    }),
  ]
}
