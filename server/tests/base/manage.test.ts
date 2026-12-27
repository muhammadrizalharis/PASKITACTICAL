import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AuditEntry, User } from '../../../shared/base.ts'
import type { Access } from '../../src/base/http.ts'
import { PASSWORD, start } from '../help.ts'

test('setiap peran hanya bisa membuka jalurnya', async (t) => {
  const app = await start(t)
  const people = { admin: await app.signIn('panitia', 'admin'), operator: await app.signIn('operator', 'operator'), judge: await app.signIn('juri') }
  const allowed: Record<Access, (keyof typeof people)[]> = {
    public: ['admin', 'operator', 'judge'], user: ['admin', 'operator', 'judge'], staff: ['admin', 'operator'], admin: ['admin'], judge: ['judge'],
  }
  for (const { method, path, access } of app.routes.filter((route) => !route.path.startsWith('/api/auth/') && !route.path.endsWith('/live'))) {
    const target = path.slice('/api'.length).replace(/:\w+/g, '99')
    for (const [role, person] of Object.entries(people)) {
      const { status } = await person.call(method, target)
      assert.equal(status === 403, !allowed[access].includes(role as keyof typeof people), `${role}: ${method} ${path} menjawab ${status}`)
    }
  }
})

test('menonaktifkan akun mengakhiri sesinya', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const judge = await app.signIn('juri')
  const changed = await admin.put<User>(`/manage/users/${judge.user.id}`, { active: false })
  assert.equal(changed.body.active, false)
  assert.equal((await judge.get('/auth/me')).status, 401)
  assert.equal((await judge.post('/auth/login', { username: 'juri', password: PASSWORD })).status, 401)

  await admin.put(`/manage/users/${judge.user.id}`, { active: true })
  assert.equal((await judge.post('/auth/login', { username: 'juri', password: PASSWORD })).status, 200)
})

test('panitia aktif terakhir tidak bisa dinonaktifkan', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const second = await app.signIn('wakil', 'admin')
  // Akun yang belum diaktifkan tidak dihitung, karena belum ada yang bisa masuk dengannya.
  await admin.post('/manage/users', { username: 'calon', name: 'Calon Panitia', role: 'admin' })
  assert.equal((await admin.put(`/manage/users/${second.user.id}`, { active: false })).status, 200)
  assert.equal((await admin.put(`/manage/users/${admin.user.id}`, { active: false })).status, 409)
  assert.equal((await admin.get('/auth/me')).body.active, true)
})

test('peran tidak bisa diubah, dan tindakan pada akun tercatat', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const judge = await app.signIn('juri')
  assert.equal((await admin.put(`/manage/users/${judge.user.id}`, { active: true, role: 'admin' })).status, 422)
  assert.equal((await admin.put('/manage/users/999', { active: true })).status, 404)
  assert.equal((await admin.post('/manage/users/999/code')).status, 404)
  await admin.put(`/manage/users/${judge.user.id}`, { active: false })
  const { body: audit } = await admin.get<AuditEntry[]>('/manage/audit?limit=1')
  assert.deepEqual(audit.map(({ actor, action, detail }) => [actor, action, detail]), [['panitia', 'nonaktifkan akun', 'juri']])
})

test('nama yang tidak terdaftar tidak masuk catatan audit', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  await app.guest().post('/auth/login', { username: 'sandi-salah-kolom', password: 'salah' })
  await app.guest().post('/auth/login', { username: 'panitia', password: 'salah' })
  const { body: audit } = await admin.get<AuditEntry[]>('/manage/audit')
  assert.deepEqual(audit.filter(({ action }) => action === 'gagal masuk').map(({ actor }) => actor), ['panitia', '(tidak dikenal)'])
})
