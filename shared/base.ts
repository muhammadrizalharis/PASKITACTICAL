/** Bentuk data dasar yang dikirim server dan dipakai tampilan. */

/** `admin` adalah panitia. */
export type Role = 'admin' | 'operator' | 'judge'

export interface User {
  id: number
  username: string
  name: string
  role: Role
  active: boolean
  /** False sampai pemiliknya memakai kode sekali pakai dan membuat kata sandi. */
  activated: boolean
  created_at: number
}

/** Kode hanya ada di jawaban ini. Basis data hanya menyimpan sidiknya. */
export interface Invitation {
  user: User
  code: string
  expires_at: number
}

export interface AuditEntry {
  id: number
  at: number
  actor: string
  action: string
  detail: string
}
