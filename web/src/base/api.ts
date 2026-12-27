/** Permintaan ke server, serta jalur akun dan admin yang dipakai semua aplikasi dengan dasar ini. */
import type { AuditEntry, Invitation, Role, User } from '../../../shared/base.ts'

export const PRODUCT = 'paski'

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function send(path: string, method = 'GET', body?: unknown): Promise<Response> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: { 'X-Requested-With': PRODUCT, 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    // Di lapangan, sinyal lemah lebih sering menggantung daripada putus.
    signal: AbortSignal.timeout(15_000),
  }).catch(() => {
    throw new ApiError('Tidak bisa terhubung ke server.', 0)
  })
  if (response.ok) return response
  const { detail } = (await response.json().catch(() => ({}))) as { detail?: string }
  throw new ApiError(detail ?? 'Server tidak merespons. Coba lagi.', response.status)
}

export async function request<T>(path: string, method?: string, body?: unknown): Promise<T> {
  const response = await send(path, method, body)
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T)
}

export const baseApi = {
  me: () => request<User>('/auth/me'),
  login: (username: string, password: string) => request<User>('/auth/login', 'POST', { username, password }),
  activate: (username: string, code: string, password: string) =>
    request<User>('/auth/activate', 'POST', { username, code, password }),
  logout: () => request('/auth/logout', 'POST'),
  logoutOthers: () => request<{ closed: number }>('/auth/logout-others', 'POST'),
  changePassword: (old: string, next: string) => request('/auth/password', 'POST', { old, new: next }),
  users: () => request<User[]>('/manage/users'),
  createUser: (username: string, name: string, role: Role) => request<Invitation>('/manage/users', 'POST', { username, name, role }),
  setActive: (id: number, active: boolean) => request<User>(`/manage/users/${id}`, 'PUT', { active }),
  newCode: (id: number) => request<Invitation>(`/manage/users/${id}/code`, 'POST'),
  audit: () => request<AuditEntry[]>('/manage/audit'),
}
