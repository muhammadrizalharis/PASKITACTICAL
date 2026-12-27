import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Aspect, Category, Deduction, EventDetail, EventSummary, Participant, Recap } from '../../shared/api.ts'
import { contest, ok, start } from './help.ts'

const lomba = { name: 'Lomba Uji', place: '', held_on: '2027-02-14', method: 'trimmed' }

test('lomba hanya bisa dimulai setelah susunannya lengkap', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const judges = await Promise.all([1, 2, 3].map((i) => app.signIn(`juri-${i}`)))
  const { id } = await ok(admin.post<EventSummary>('/events', lomba))
  const refused = async (reason: RegExp) => {
    const { status, body } = await admin.post(`/events/${id}/open`)
    assert.equal(status, 409)
    assert.match(body.detail, reason)
  }
  await refused(/Belum ada peserta/)
  await ok(admin.post(`/events/${id}/participants`, { number: 1, name: 'Pasukan Satu', origin: '' }))
  await refused(/Belum ada kategori/)
  const category = await ok(admin.post<Category>(`/events/${id}/categories`, { name: 'PBB', weight: 0 }))
  await refused(/bobot untuk juara umum/)
  await ok(admin.put(`/categories/${category.id}`, { name: 'PBB', weight: 1 }))
  await refused(/belum punya aspek/)
  const aspect = await ok(admin.post<Aspect>(`/categories/${category.id}/aspects`, { name: 'Sikap', weight: 1, min: 1, max: 10, step: 1 }))
  for (const { user } of judges.slice(0, 2)) await ok(admin.put(`/aspects/${aspect.id}/judges/${user.id}`, {}))
  await refused(/butuh paling sedikit 3 juri/)
  await ok(admin.put(`/aspects/${aspect.id}/judges/${judges[2]!.user.id}`, {}))
  assert.equal((await ok(admin.post<EventSummary>(`/events/${id}/open`))).status, 'open')
})

test('isian lomba dan aspek diperiksa', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  for (const change of [{ name: '' }, { held_on: '14-02-2027' }, { held_on: '2027-13-01' }, { method: 'median' }, { status: 'open' }]) {
    assert.equal((await admin.post('/events', { ...lomba, ...change })).status, 422, JSON.stringify(change))
  }
  const { id } = await ok(admin.post<EventSummary>('/events', lomba))
  const category = await ok(admin.post<Category>(`/events/${id}/categories`, { name: 'PBB', weight: 1 }))
  const aspect = { name: 'Sikap', weight: 1, min: 60, max: 100, step: 2 }
  for (const change of [{ weight: 0 }, { min: 100 }, { step: 3 }, { step: 1 }, { max: 60 }]) {
    assert.equal((await admin.post(`/categories/${category.id}/aspects`, { ...aspect, ...change })).status, 422, JSON.stringify(change))
  }
  assert.equal((await admin.post(`/categories/${category.id}/aspects`, aspect)).status, 201)
})

test('hanya akun juri yang aktif yang bisa ditugaskan', async (t) => {
  const c = await contest(t)
  await ok(c.admin.post(`/events/${c.event.id}/pause`, { reason: 'Mengatur juri' }))
  const aspect = c.event.categories[0]!.aspects[0]!.id
  const idle = await c.app.signIn('juri-pasif')
  await ok(c.admin.put(`/manage/users/${idle.user.id}`, { active: false }))
  for (const id of [c.operator.user.id, c.admin.user.id, idle.user.id, 99]) {
    assert.equal((await c.admin.put(`/aspects/${aspect}/judges/${id}`, {})).status, 404)
  }
})

test('susunan terkunci selama penilaian, dan yang sudah bernilai tidak bisa dihapus', async (t) => {
  const c = await contest(t)
  const [category] = c.event.categories as [Category]
  const aspect = category.aspects[0]!
  const participant = c.event.participants[0]!
  await ok(c.score(0, 0, 0, 80))
  const range = { name: aspect.name, weight: 1, min: 0, max: 50, step: 5 }
  const changes = (): [string, string, unknown][] => [
    ['DELETE', `/events/${c.event.id}`, {}], ['DELETE', `/categories/${category.id}`, {}], ['DELETE', `/aspects/${aspect.id}`, {}],
    ['PUT', `/aspects/${aspect.id}`, range], ['POST', `/events/${c.event.id}/draw`, {}], ['DELETE', `/participants/${participant.id}`, {}],
  ]
  for (const [method, path, body] of changes()) {
    const answer = await c.admin.call(method, path, body)
    assert.equal(answer.status, 409, `${method} ${path}`)
    assert.match(answer.body.detail, /Penilaian sedang berjalan/)
  }
  await ok(c.admin.post(`/events/${c.event.id}/pause`, { reason: 'Memeriksa susunan' }))
  for (const [method, path, body] of changes()) {
    const answer = await c.admin.call(method, path, body)
    assert.equal(answer.status, 409, `${method} ${path}`)
    assert.match(answer.body.detail, /sudah punya nilai/)
  }
  // Nama dan bobot masih boleh, karena tidak membuat nilai yang ada menjadi salah.
  await ok(c.admin.put(`/aspects/${aspect.id}`, { name: 'Sikap', weight: 3, min: aspect.min, max: aspect.max, step: aspect.step }))
})

test('undian memberi nomor 1 sampai n tanpa kembar', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const { id } = await ok(admin.post<EventSummary>('/events', lomba))
  for (const number of [3, 7, 12, 40, 41]) await ok(admin.post(`/events/${id}/participants`, { number, name: `Pasukan ${number}`, origin: '' }))
  const drawn = await ok(admin.post<Participant[]>(`/events/${id}/draw`))
  assert.deepEqual(drawn.map(({ number }) => number), [1, 2, 3, 4, 5])
  assert.equal(new Set(drawn.map(({ name }) => name)).size, 5)
})

test('nomor undian tidak bisa kembar, dan nama masih bisa diperbaiki saat penilaian', async (t) => {
  const c = await contest(t)
  const [first] = c.event.participants as [Participant]
  assert.equal((await c.operator.put(`/participants/${first.id}`, { number: 2, name: 'x', origin: '' })).status, 409)
  assert.equal((await c.operator.put(`/participants/${first.id}`, { number: 9, name: 'x', origin: '' })).status, 409)
  const fixed = await ok(c.operator.put<Participant>(`/participants/${first.id}`, { number: 1, name: 'Pasukan Benar', origin: 'SMA' }))
  assert.equal(fixed.name, 'Pasukan Benar')
})

test('peserta yang tidak tampil tidak menghalangi hasil', async (t) => {
  const c = await contest(t)
  await c.sheet(0, [[80], [80]])
  const recap = () => ok(c.admin.get<Recap>(`/events/${c.event.id}/recap`))
  assert.equal((await recap()).overall, null)
  const path = `/participants/${c.event.participants[1]!.id}/absent`
  assert.equal((await c.operator.put(path, { absent: true })).status, 422)
  await ok(c.operator.put(path, { absent: true, reason: 'Mengundurkan diri' }))
  assert.equal((await recap()).overall!.length, 1)
  assert.equal((await c.score(0, 1, 0, 80)).status, 404)
})

test('pengurangan dicatat dengan alasan, dihitung, dan bisa dibatalkan', async (t) => {
  const c = await contest(t, { categories: [{ weight: 1, aspects: [1] }, { weight: 1, aspects: [1] }] })
  await c.sheet(0, [[80, 80], [80, 80]])
  const path = `/participants/${c.event.participants[0]!.id}/deductions`
  const body = { category: c.event.categories[1]!.id, kind: 'time', points: 5, reason: 'Lewat 20 detik' }
  for (const change of [{ reason: '' }, { points: 0 }, { points: -5 }, { kind: 'cuaca' }]) {
    assert.equal((await c.operator.post(path, { ...body, ...change })).status, 422, JSON.stringify(change))
  }
  assert.equal((await c.operator.post(path, { ...body, category: 99 })).status, 404)
  assert.equal((await c.judges[0]!.post(path, body)).status, 403)
  const { id } = await ok(c.operator.post<Deduction>(path, body))
  const scores = async () => (await ok(c.admin.get<Recap>(`/events/${c.event.id}/recap`))).categories.map(({ results }) => results[0]!.score)
  assert.deepEqual(await scores(), ['80', '75'])
  assert.equal((await c.operator.post(`/deductions/${id}/cancel`, {})).status, 422)
  await ok(c.operator.post(`/deductions/${id}/cancel`, { reason: 'Salah catat waktu' }))
  assert.deepEqual(await scores(), ['80', '80'])
})

test('kategori dari lomba lain tidak bisa dipakai', async (t) => {
  const c = await contest(t)
  const other = await ok(c.admin.post<EventSummary>('/events', lomba))
  const category = await ok(c.admin.post<Category>(`/events/${other.id}/categories`, { name: 'Lain', weight: 1 }))
  const answer = await c.admin.post(`/participants/${c.event.participants[0]!.id}/deductions`, { category: category.id, kind: 'line', points: 1, reason: 'Salah lomba' })
  assert.equal(answer.status, 404)
})

test('lomba kosong bisa dihapus beserta susunannya', async (t) => {
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const { id } = await ok(admin.post<EventSummary>('/events', lomba))
  await ok(admin.post(`/events/${id}/categories`, { name: 'PBB', weight: 1 }))
  assert.equal((await ok(admin.get<EventDetail>(`/events/${id}`))).categories.length, 1)
  assert.equal((await admin.remove(`/events/${id}`)).status, 204)
  assert.equal((await admin.get(`/events/${id}`)).status, 404)
  assert.deepEqual(app.db.all('SELECT * FROM categories'), [])
})
