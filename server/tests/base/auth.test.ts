import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Invitation, Role, User } from '../../../shared/base.ts'
import { ok, PASSWORD, start, type Client } from '../help.ts'

const invited = (admin: Client, username: string, role: Role = 'judge') =>
  ok(admin.post<Invitation>('/manage/users', { username, name: 'Juri Uji', role }))

test('akun dibuat panitia, diaktifkan dengan kode, lalu bisa masuk dan keluar', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const { user, code, expires_at } = await invited(admin, 'juri-satu')
  assert.deepEqual([user.role, user.activated], ['judge', false])
  assert.ok(expires_at > Date.now() + 71 * 3_600_000)

  const judge = app.guest()
  const activated = await judge.post<User>('/auth/activate', { username: 'juri-satu', code: code.replaceAll('-', ''), password: PASSWORD })
  assert.equal(activated.status, 200)
  assert.ok(!JSON.stringify(activated.body).includes('hash'))
  assert.match(activated.headers['set-cookie']![0]!, /^paski_session=[\w-]{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=43200$/)
  assert.deepEqual([(await judge.get('/auth/me')).body.username, activated.body.activated], ['juri-satu', true])

  const old = judge.cookie
  assert.equal((await judge.post('/auth/logout')).status, 200)
  judge.cookie = old
  assert.equal((await judge.get('/auth/me')).status, 401)
  assert.equal((await judge.post('/auth/login', { username: 'juri-satu', password: PASSWORD })).status, 200)
})

test('kode hanya bisa dipakai sekali, dan berhenti berlaku setelah waktunya', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const { code } = await invited(admin, 'juri-satu')
  const use = (username: string, code: string) => app.guest().post('/auth/activate', { username, code, password: PASSWORD })
  const answers = await Promise.all([1, 2, 3].map(() => use('juri-satu', code)))
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 401, 401])

  const late = await invited(admin, 'juri-dua')
  app.db.run('UPDATE invitations SET expires_at = ?', Date.now() - 1)
  const expired = await use('juri-dua', late.code)
  const wrong = await use('juri-dua', 'AAAA-BBBB-CCCC')
  const missing = await use('tidak-ada', 'AAAA-BBBB-CCCC')
  assert.equal(expired.status, 401)
  assert.deepEqual([wrong.status, wrong.body], [expired.status, expired.body])
  assert.deepEqual([missing.status, missing.body], [expired.status, expired.body])
})

test('menebak kode dibatasi walau dikirim serentak', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const { code } = await invited(admin, 'juri-satu')
  const guesses = await Promise.all(Array.from({ length: 12 }, () =>
    app.guest().post('/auth/activate', { username: 'juri-satu', code: 'AAAA-BBBB-CCCC', password: PASSWORD })))
  assert.equal(guesses.filter(({ status }) => status === 401).length, 5)
  assert.equal((await app.guest().post('/auth/activate', { username: 'juri-satu', code, password: PASSWORD })).status, 429)
})

test('akun yang belum diaktifkan tidak bisa masuk dengan cara lain', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const { code } = await invited(admin, 'juri-satu')
  for (const password of [code, 'null', 'undefined', ' ']) {
    assert.equal((await app.guest().post('/auth/login', { username: 'juri-satu', password })).status, 401)
  }
})

test('kode baru mematikan kata sandi dan sesi lama', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const judge = await app.signIn('juri-satu')
  const { code } = await ok(admin.post<Invitation>(`/manage/users/${judge.user.id}/code`))
  assert.equal((await judge.get('/auth/me')).status, 401)
  assert.equal((await judge.post('/auth/login', { username: 'juri-satu', password: PASSWORD })).status, 401)
  assert.equal((await judge.post('/auth/activate', { username: 'juri-satu', code, password: 'sandi-baru-juri' })).status, 200)
  assert.equal((await admin.post(`/manage/users/${admin.user.id}/code`)).status, 409)
})

test('cookie memakai Secure bila diatur', async (t) => {
  const app = await start(t, { cookieSecure: true })
  await app.signIn('juri-satu')
  const answer = await app.guest().post('/auth/login', { username: 'juri-satu', password: PASSWORD })
  assert.match(answer.headers['set-cookie']![0]!, /; Secure$/)
})

test('isian akun diperiksa, dan peran tidak bisa diselipkan saat mengaktifkan', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const good = { username: 'juri-satu', name: 'Juri Satu', role: 'judge' }
  const wrong = [
    { ...good, username: 'A' }, { ...good, username: 'juri satu' }, { ...good, username: '-juri' }, { ...good, username: 5 },
    { ...good, name: '=1+1' }, { ...good, name: '' }, { ...good, role: 'pemilik' }, { ...good, active: true }, [], 'teks',
  ]
  for (const body of wrong) assert.equal((await admin.post('/manage/users', body)).status, 422, JSON.stringify(body))
  const { code } = await invited(admin, 'juri-satu')
  assert.equal((await admin.post('/manage/users', good)).status, 409)
  const raise = await app.guest().post('/auth/activate', { username: 'juri-satu', code, password: PASSWORD, role: 'admin' })
  assert.deepEqual([raise.status, raise.body.detail], [422, 'Isian tidak dikenal: role.'])
  assert.equal((await app.guest().post('/auth/activate', { username: 'juri-satu', code, password: 'pendek' })).status, 422)
})

test('salah sandi dan akun yang tidak ada dijawab sama', async (t) => {
  const app = await start(t)
  await app.signIn('juri-satu')
  const wrong = await app.guest().post('/auth/login', { username: 'juri-satu', password: 'salah-sekali' })
  const missing = await app.guest().post('/auth/login', { username: 'tidak-ada', password: 'salah-sekali' })
  assert.equal(wrong.status, 401)
  assert.deepEqual([wrong.status, wrong.body], [missing.status, missing.body])
})

test('percobaan per akun dibatasi walau dikirim serentak', async (t) => {
  const app = await start(t)
  await app.signIn('juri-satu')
  const answers = await Promise.all(
    Array.from({ length: 20 }, () => app.guest().post('/auth/login', { username: 'juri-satu', password: 'salah-sekali' })),
  )
  assert.equal(answers.filter(({ status }) => status === 401).length, 5)
  assert.equal(answers.filter(({ status }) => status === 429).length, 15)
  // Sandi yang benar pun ditolak sampai waktunya lewat.
  assert.equal((await app.guest().post('/auth/login', { username: 'juri-satu', password: PASSWORD })).status, 429)
})

test('percobaan per alamat dibatasi lebih longgar', async (t) => {
  const app = await start(t)
  await app.signIn('juri-satu')
  let refused = 0
  for (let i = 0; i < 52; i++) {
    const answer = await app.guest().post('/auth/login', { username: `akun-${i}`, password: 'salah-sekali' })
    if (answer.status === 429) refused++
  }
  assert.equal(refused, 2)
  assert.equal((await app.guest().post('/auth/login', { username: 'juri-satu', password: PASSWORD })).status, 429)
})

test('X-Forwarded-For hanya dipercaya dari proksi yang didaftarkan', async (t) => {
  const attempt = async (trustedProxies: string[]) => {
    const app = await start(t, { trustedProxies })
    let refused = 0
    for (let i = 0; i < 55; i++) {
      const headers = { 'X-Forwarded-For': `palsu, 198-51-100-${i}` }
      const answer = await app.guest().call('POST', '/auth/login', { username: `akun-${i}`, password: 'salah' }, headers)
      if (answer.status === 429) refused++
    }
    return refused
  }
  assert.equal(await attempt([]), 5)
  assert.equal(await attempt(['127.0.0.1']), 0)
})

test('ganti kata sandi mengakhiri sesi lain', async (t) => {
  const app = await start(t)
  const laptop = await app.signIn('juri-satu')
  const phone = app.guest()
  await phone.post('/auth/login', { username: 'juri-satu', password: PASSWORD })

  assert.equal((await laptop.post('/auth/password', { old: 'salah-sekali', new: 'sandi-baru-juri' })).status, 400)
  assert.equal((await laptop.post('/auth/password', { old: PASSWORD, new: 'pendek' })).status, 422)
  assert.equal((await laptop.post('/auth/password', { old: PASSWORD, new: 'sandi-baru-juri' })).status, 204)
  assert.equal((await laptop.get('/auth/me')).status, 200)
  assert.equal((await phone.get('/auth/me')).status, 401)
  assert.equal((await phone.post('/auth/login', { username: 'juri-satu', password: 'sandi-baru-juri' })).status, 200)

  assert.deepEqual((await laptop.post('/auth/logout-others')).body, { closed: 1 })
  assert.equal((await phone.get('/auth/me')).status, 401)
})

test('sesi yang tertinggal tidak bisa dipakai menebak kata sandi', async (t) => {
  const app = await start(t)
  const judge = await app.signIn('juri-satu')
  for (let i = 0; i < 5; i++) await judge.post('/auth/password', { old: `tebakan-${i}`, new: 'sandi-baru-juri' })
  assert.equal((await judge.post('/auth/password', { old: PASSWORD, new: 'sandi-baru-juri' })).status, 429)
})

test('sesi berakhir setelah waktunya', async (t) => {
  const app = await start(t)
  const judge = await app.signIn('juri-satu')
  app.db.run('UPDATE sessions SET expires_at = ?', Date.now() - 1)
  assert.equal((await judge.get('/auth/me')).status, 401)
})

test('basis data tidak menyimpan kata sandi, kode, atau token', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const { code } = await invited(admin, 'juri-satu')
  const stored = JSON.stringify(['users', 'sessions', 'invitations', 'audit'].map((table) => app.db.all(`SELECT * FROM ${table}`)))
  for (const secret of [PASSWORD, code, code.replaceAll('-', ''), admin.cookie.split('=')[1]!]) assert.ok(!stored.includes(secret))
})
