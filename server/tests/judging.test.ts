import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { HistoryEntry, JudgeEvent, Progress, Recap } from '../../shared/api.ts'
import { contest, newKey, ok, type Contest } from './help.ts'

const ids = ({ event }: Contest) => ({ participant: event.participants[0]!.id, aspect: event.categories[0]!.aspects[0]!.id })
const history = async ({ admin, event }: Contest) => ok(admin.get<HistoryEntry[]>(`/events/${event.id}/history`))
const mine = async (judge: Contest['judges'][number]) => (await ok(judge.get<JudgeEvent[]>('/judge/sheets')))[0]!

test('kiriman ulang dengan kunci yang sama tidak menggandakan nilai atau riwayat', async (t) => {
  const c = await contest(t)
  const [judge] = c.judges as [Contest['judges'][number]]
  const entry = { key: newKey(), ...ids(c), value: 80 }
  // Seperti HP yang tidak menerima jawaban pertama, lalu mengirim lagi beberapa kali sekaligus.
  const answers = await Promise.all(Array.from({ length: 8 }, () => judge.post<{ saved: boolean }>('/judge/scores', entry)))
  assert.deepEqual(answers.map(({ status }) => status), Array(8).fill(200))
  assert.equal(answers.filter(({ body }) => body.saved).length, 1)
  assert.deepEqual((await mine(judge)).scores.map(({ value }) => value), [80])
  assert.equal((await history(c)).filter(({ action }) => action === 'isi nilai').length, 1)
})

test('kiriman lama yang datang terlambat tidak menimpa nilai yang lebih baru', async (t) => {
  const c = await contest(t)
  const judge = c.judges[0]!
  const first = { key: newKey(), ...ids(c), value: 70 }
  await ok(judge.post('/judge/scores', first))
  await ok(judge.post('/judge/scores', { key: newKey(), ...ids(c), value: 90 }))
  assert.deepEqual(await ok(judge.post('/judge/scores', first)), { saved: false })
  assert.deepEqual((await mine(judge)).scores.map(({ value }) => value), [90])
  assert.deepEqual((await history(c)).filter(({ action }) => action === 'isi nilai').map(({ detail }) => detail), ['Aspek 1.1: 70 → 90', 'Aspek 1.1: 70'])
})

test('kiriman yang terlalu cepat ditahan, bukan ditolak selamanya', async (t) => {
  const c = await contest(t)
  const entry = { key: newKey(), ...ids(c), value: 80 }
  const answers = await Promise.all(Array.from({ length: 305 }, () => c.judges[0]!.post('/judge/scores', entry)))
  assert.deepEqual([200, 429].map((status) => answers.filter((answer) => answer.status === status).length), [300, 5])
  assert.equal((await c.judges[1]!.post('/judge/scores', { ...entry, key: newKey() })).status, 200)
})

test('kunci yang sama untuk isi yang lain ditolak, termasuk dari juri lain', async (t) => {
  const c = await contest(t)
  const entry = { key: newKey(), ...ids(c), value: 80 }
  await ok(c.judges[0]!.post('/judge/scores', entry))
  assert.equal((await c.judges[0]!.post('/judge/scores', { ...entry, value: 85 })).status, 409)
  assert.equal((await c.judges[1]!.post('/judge/scores', entry)).status, 409)
  assert.deepEqual((await mine(c.judges[1]!)).scores, [])
})

test('kiriman ulang tetap dijawab berhasil setelah lembarnya diserahkan', async (t) => {
  const c = await contest(t)
  const judge = c.judges[0]!
  const entry = { key: newKey(), ...ids(c), value: 80 }
  await ok(judge.post('/judge/scores', entry))
  await ok(judge.post('/judge/submit', { participant: entry.participant }))
  assert.deepEqual(await ok(judge.post('/judge/scores', entry)), { saved: false })
})

test('nilai harus salah satu pilihan resmi, dan hanya untuk tugas sendiri', async (t) => {
  const c = await contest(t)
  const { participant, aspect } = ids(c)
  const post = (change: object) => c.judges[0]!.post('/judge/scores', { key: newKey(), participant, aspect, value: 80, ...change })
  for (const value of [101, 105, 81, -5, 80.5, '80x', null]) assert.equal((await post({ value })).status, 422, String(value))
  for (const change of [{ participant: 99 }, { aspect: 99 }]) assert.equal((await post(change)).status, 404)
  assert.equal((await post({ key: 'pendek' })).status, 422)

  const outsider = await c.app.signIn('juri-lain')
  assert.deepEqual(await ok(outsider.get('/judge/sheets')), [])
  assert.equal((await outsider.post('/judge/scores', { key: newKey(), participant, aspect, value: 80 })).status, 404)
  assert.equal((await outsider.post('/judge/submit', { participant })).status, 404)
})

test('lembar terkunci setelah diserahkan, dan hanya panitia yang bisa membukanya dengan alasan', async (t) => {
  const c = await contest(t, { categories: [{ weight: 1, aspects: [1, 1] }] })
  const judge = c.judges[0]!
  const { participant } = ids(c)
  const submit = () => judge.post('/judge/submit', { participant })
  await ok(c.score(0, 0, 0, 80))
  const early = await submit()
  assert.deepEqual([early.status, early.body.detail], [409, 'Masih ada 1 aspek yang belum dinilai.'])
  await ok(c.score(0, 0, 1, 75))
  assert.equal((await submit()).status, 204)
  assert.equal((await submit()).status, 204)
  assert.equal((await c.score(0, 0, 0, 95)).status, 409)

  const unlock = (person: Contest['admin'], body: object) => person.post(`/participants/${participant}/unlock`, { judge: judge.user.id, ...body })
  assert.equal((await unlock(judge, { reason: 'ingin mengubah' })).status, 403)
  assert.equal((await unlock(c.operator, { reason: 'ingin mengubah' })).status, 403)
  assert.equal((await unlock(c.admin, {})).status, 422)
  assert.equal((await unlock(c.admin, { reason: 'Juri salah menekan tombol' })).status, 204)
  assert.equal((await unlock(c.admin, { reason: 'Juri salah menekan tombol' })).status, 409)
  await ok(c.score(0, 0, 0, 95))
  const [change, opened, handed] = await history(c)
  assert.equal(change!.detail, 'Aspek 1.1: 80 → 95')
  assert.deepEqual([opened!.actor, opened!.action, opened!.subject, opened!.detail], ['panitia', 'buka kunci lembar', '01 Pasukan 1', 'juri-1: Juri salah menekan tombol'])
  assert.equal(handed!.action, 'serahkan lembar')
})

test('juri hanya menerima nilainya sendiri', async (t) => {
  const c = await contest(t)
  await ok(c.score(0, 0, 0, 80))
  await ok(c.score(1, 0, 0, 65))
  assert.deepEqual((await mine(c.judges[0]!)).scores.map(({ value }) => value), [80])
  assert.deepEqual((await mine(c.judges[1]!)).scores.map(({ value }) => value), [65])
})

test('operator memantau kemajuan tanpa melihat nilainya', async (t) => {
  const c = await contest(t)
  await c.sheet(0, [[80], [65]])
  await ok(c.score(0, 1, 0, 70))
  const progress = await ok(c.operator.get<Progress>(`/events/${c.event.id}/progress`))
  assert.deepEqual(progress.sheets.map(({ filled, submitted }) => [filled, submitted]), [[1, true], [1, true], [1, false], [0, false]])
  assert.deepEqual(progress.sheets.map((sheet) => Object.keys(sheet).sort().join()), Array(4).fill('filled,judge_id,participant_id,submitted'))
})

test('penilaian hanya bisa diisi selama dibuka', async (t) => {
  const c = await contest(t)
  await ok(c.admin.post(`/events/${c.event.id}/pause`, { reason: 'Hujan deras' }))
  assert.equal((await c.score(0, 0, 0, 80)).status, 409)
  assert.deepEqual(await ok(c.judges[0]!.get('/judge/sheets')), [])
})

test('riwayat tidak bisa diubah atau dihapus, bahkan lewat SQL', async (t) => {
  const c = await contest(t)
  await ok(c.score(0, 0, 0, 80))
  assert.throws(() => c.app.db.run("UPDATE history SET detail = 'x'"), /tidak bisa diubah/)
  assert.throws(() => c.app.db.run('DELETE FROM history'), /tidak bisa dihapus/)
})

test('riwayat dibaca bertahap dan bisa disaring menurut peserta', async (t) => {
  const c = await contest(t)
  for (let i = 0; i < 60; i++) for (const participant of [0, 1]) await ok(c.score(0, participant, 0, (i % 20) * 5))
  const page = await history(c)
  assert.equal(page.length, 100)
  const rest = await ok(c.admin.get<HistoryEntry[]>(`/events/${c.event.id}/history?before=${page.at(-1)!.id}`))
  assert.ok(rest.length > 20 && rest[0]!.id < page.at(-1)!.id)
  const one = await ok(c.admin.get<HistoryEntry[]>(`/events/${c.event.id}/history?participant=${ids(c).participant}`))
  assert.ok(one.length >= 60 && one.every(({ subject }) => subject === '01 Pasukan 1'))
})

test('melepas juri membuat nilainya tidak dihitung untuk semua peserta, tetapi tidak menghapusnya', async (t) => {
  const c = await contest(t, { judges: 3 })
  for (const participant of [0, 1]) await c.sheet(participant, [[80], [90], [10]])
  const recap = () => ok(c.admin.get<Recap>(`/events/${c.event.id}/recap`))
  assert.deepEqual((await recap()).categories[0]!.results.map(({ score }) => score), ['60', '60'])
  await ok(c.admin.post(`/events/${c.event.id}/pause`, { reason: 'Juri 3 sakit' }))
  const path = `/aspects/${ids(c).aspect}/judges/${c.judges[2]!.user.id}`
  await ok(c.admin.remove(path))
  assert.equal((await c.admin.remove(path)).status, 404)
  assert.deepEqual((await recap()).categories[0]!.results.map(({ score }) => score), ['85', '85'])

  // Ditugaskan lagi: nilainya kembali, tetapi lembarnya harus diserahkan ulang.
  await ok(c.admin.put(path, {}))
  assert.equal((await recap()).categories[0]!.incomplete.length, 2)
  await ok(c.admin.post(`/events/${c.event.id}/open`))
  for (const { id } of c.event.participants) await ok(c.judges[2]!.post('/judge/submit', { participant: id }))
  assert.deepEqual((await recap()).categories[0]!.results.map(({ score }) => score), ['60', '60'])
})
