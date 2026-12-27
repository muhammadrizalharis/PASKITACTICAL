/** Akun, kode sekali pakai, dan sesi. */
import type { Invitation, Role, User } from '../../../shared/base.ts'
import type { Database } from './database.ts'
import { hashPassword, newCode, newToken, tokenDigest, verifyPassword } from './passwords.ts'
import { HttpError } from './reply.ts'

type UserRow = Omit<User, 'active' | 'activated'> & { active: number; activated: number }

const COLUMNS = 'u.id, u.username, u.name, u.role, u.active, u.password_hash IS NOT NULL AS activated, u.created_at'
const CODE_LIFETIME = 72 * 3_600_000

/** Tanda hubung hanya untuk memudahkan membaca, jadi boleh tidak diketik. */
const codeDigest = (code: string) => tokenDigest(code.replaceAll('-', ''))

const toUser = (row: UserRow | undefined): User | null =>
  row ? { ...row, active: row.active === 1, activated: row.activated === 1 } : null

export function findUser(db: Database, id: number): User | null {
  return toUser(db.get<UserRow>(`SELECT ${COLUMNS} FROM users u WHERE u.id = ?`, id))
}

export function findByUsername(db: Database, username: string): User | null {
  return toUser(db.get<UserRow>(`SELECT ${COLUMNS} FROM users u WHERE u.username = ?`, username))
}

export function listUsers(db: Database): User[] {
  return db.all<UserRow>(`SELECT ${COLUMNS} FROM users u ORDER BY u.role, u.username`).map((row) => toUser(row)!)
}

/** Peran ditentukan di sini dan tidak bisa diubah sesudahnya. */
export function createUser(db: Database, username: string, name: string, role: Role): User {
  if (findByUsername(db, username)) throw new HttpError(409, 'Nama pengguna sudah dipakai.')
  const id = db.insert('INSERT INTO users (username, name, role, created_at) VALUES (?, ?, ?, ?)', username, name, role, Date.now())
  return findUser(db, id)!
}

/** Terbitkan kode baru. Kata sandi, sesi, dan kode lamanya langsung tidak berlaku. */
export function invite(db: Database, userId: number): Invitation {
  const code = newCode()
  const expires_at = Date.now() + CODE_LIFETIME
  return db.transaction(() => {
    db.run('UPDATE users SET password_hash = NULL WHERE id = ?', userId)
    closeSessions(db, userId)
    db.run('INSERT OR REPLACE INTO invitations (user_id, digest, expires_at) VALUES (?, ?, ?)', userId, codeDigest(code), expires_at)
    return { user: findUser(db, userId)!, code, expires_at }
  })
}

/** Tukar kode dengan kata sandi. Hasilnya null bila nama atau kodenya salah, sudah dipakai, atau kedaluwarsa. */
export async function activate(db: Database, username: string, code: string, password: string): Promise<User | null> {
  // Hash dihitung lebih dulu, supaya lama jawabannya sama untuk kode yang benar dan yang salah.
  const hash = await hashPassword(password)
  return db.transaction(() => {
    const row = db.get<{ user_id: number }>(
      `SELECT i.user_id FROM invitations i JOIN users u ON u.id = i.user_id
       WHERE u.username = ? AND u.active = 1 AND i.digest = ? AND i.expires_at > ?`,
      username, codeDigest(code), Date.now(),
    )
    if (!row) return null
    db.run('DELETE FROM invitations WHERE user_id = ?', row.user_id)
    db.run('UPDATE users SET password_hash = ? WHERE id = ?', hash, row.user_id)
    return findUser(db, row.user_id)
  })
}

async function passwordMatches(db: Database, column: 'id' | 'username', value: string | number, password: string): Promise<boolean> {
  const row = db.get<{ password_hash: string | null }>(`SELECT password_hash FROM users WHERE ${column} = ?`, value)
  return verifyPassword(password, row?.password_hash ?? undefined)
}

export async function authenticate(db: Database, username: string, password: string): Promise<User | null> {
  const user = (await passwordMatches(db, 'username', username, password)) ? findByUsername(db, username) : null
  return user?.active ? user : null
}

/** Mengembalikan token untuk cookie. Basis data hanya menyimpan sidiknya. */
export function openSession(db: Database, userId: number, hours: number): string {
  const token = newToken()
  db.run('DELETE FROM sessions WHERE expires_at < ?', Date.now())
  db.run('INSERT INTO sessions (digest, user_id, expires_at) VALUES (?, ?, ?)',
    tokenDigest(token), userId, Date.now() + hours * 3_600_000)
  return token
}

export function sessionUser(db: Database, token: string): User | null {
  return toUser(db.get<UserRow>(
    `SELECT ${COLUMNS} FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.digest = ? AND s.expires_at > ? AND u.active = 1`,
    tokenDigest(token), Date.now(),
  ))
}

export function closeSession(db: Database, token: string): void {
  db.run('DELETE FROM sessions WHERE digest = ?', tokenDigest(token))
}

/** Tutup semua sesi seseorang, kecuali sesi `keep` bila diisi. */
export function closeSessions(db: Database, userId: number, keep = ''): number {
  return db.run('DELETE FROM sessions WHERE user_id = ? AND digest <> ?', userId, tokenDigest(keep))
}

export async function checkPassword(db: Database, userId: number, password: string): Promise<void> {
  if (!(await passwordMatches(db, 'id', userId, password))) throw new HttpError(400, 'Kata sandi sekarang salah.')
}

export async function setPassword(db: Database, userId: number, password: string, keepToken = ''): Promise<void> {
  const hash = await hashPassword(password)
  db.transaction(() => {
    db.run('UPDATE users SET password_hash = ? WHERE id = ?', hash, userId)
    db.run('DELETE FROM invitations WHERE user_id = ?', userId)
    closeSessions(db, userId, keepToken)
  })
}

export function setActive(db: Database, userId: number, active: boolean): User {
  return db.transaction(() => {
    const admins = db.all<{ id: number }>("SELECT id FROM users WHERE role = 'admin' AND active = 1 AND password_hash IS NOT NULL")
    if (!active && admins.length === 1 && admins[0]!.id === userId) {
      throw new HttpError(409, 'Harus ada paling sedikit satu panitia yang aktif.')
    }
    db.run('UPDATE users SET active = ? WHERE id = ?', active ? 1 : 0, userId)
    if (!active) closeSessions(db, userId)
    return findUser(db, userId)!
  })
}
