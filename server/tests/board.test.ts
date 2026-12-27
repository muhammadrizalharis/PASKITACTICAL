/** Papan skor publik, dan jaminan bahwa nilai yang belum diumumkan tidak keluar lewat jalur mana pun. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import type { AnnouncementState, Board, BoardEvent } from '../../shared/api.ts'
import { contest, ok, start, type Client, type Contest } from './help.ts'

const PLAN = { judges: 3, teams: 3, categories: [{ weight: 2, aspects: [1, 1] }, { weight: 1, aspects: [1] }] }
const board = (person: Client, { event }: Contest) => ok(person.get<Board>(`/board/${event.id}`))
const announce = (c: Contest, category: number, participant: number | null) =>
  ok(c.admin.post(`/categories/${c.event.categories[category]!.id}/announce`, { participant: participant === null ? null : c.event.participants[participant]!.id }))

/** Baca kejadian SSE satu per satu. */
async function* live(c: Contest, signal: AbortSignal) {
  const response = await fetch(`http://127.0.0.1:${c.app.port}/api/board/${c.event.id}/live`, { signal })
  assert.equal(response.headers.get('content-type'), 'text/event-stream; charset=utf-8')
  let rest = ''
  for await (const piece of response.body!.pipeThrough(new TextDecoderStream())) {
    rest += piece
    for (let end; (end = rest.indexOf('\n\n')) >= 0; rest = rest.slice(end + 2)) yield JSON.parse(rest.slice('data: '.length, end)) as BoardEvent
  }
}

async function next(events: AsyncGenerator<BoardEvent>): Promise<Board> {
  const { value } = await events.next()
  assert.equal(value.type, 'board')
  return value.board
}

/** Tanda waktu dan nomor sesi memang berbeda di tiap percobaan. */
const withoutTimes = (text: string) => text.replace(/\b1\d{12}\b/g, 'WAKTU')

test('nilai yang belum diumumkan tidak memengaruhi satu huruf pun dari jawaban publik, operator, dan juri lain', async (t) => {
  /** Jalankan lomba yang sama dengan nilai rahasia yang berbeda, lalu kumpulkan semua yang bisa dilihat orang lain. */
  async function observe(secret: (judge: number, participant: number) => number): Promise<Record<string, string>> {
    const c = await contest(t, PLAN)
    const stop = new AbortController()
    const stream = live(c, stop.signal)
    const seen: Record<string, string> = { 'SSE awal': JSON.stringify(await next(stream)) }
    // Peserta pertama sama di kedua percobaan dan diumumkan. Sisanya rahasia.
    await c.sheet(0, [[80, 85, 90], [75, 80, 85], [90, 70, 80]])
    await announce(c, 0, 0)
    seen['SSE setelah pengumuman'] = JSON.stringify(await next(stream))
    // Juri pertama memberi nilai yang sama di kedua percobaan, karena ia ikut menjadi pengamat.
    for (const participant of [1, 2]) await c.sheet(participant, [[70, 75, 80], ...[1, 2].map((judge) => [0, 1, 2].map(() => secret(judge, participant)))])
    // Tidak boleh ada kejadian baru: jeda pun akan memberi tahu bahwa ada nilai yang masuk.
    const pending = stream.next().then(() => 'ada kejadian', () => 'diputus')
    assert.equal(await Promise.race([pending, new Promise((resolve) => setTimeout(resolve, 100, 'sepi'))]), 'sepi')
    stop.abort()

    for (const [name, person] of Object.entries({ publik: c.app.guest(), operator: c.operator, juri: c.judges[0]! })) {
      for (const { method, path } of c.app.routes.filter((route) => route.method === 'GET' && !route.path.endsWith('/live'))) {
        const target = path.slice('/api'.length).replace(':id', String(c.event.id))
        const { status, body } = await person.call(method, target)
        seen[`${name}: ${target}`] = withoutTimes(`${status} ${JSON.stringify(body)}`)
      }
    }
    return seen
  }
  const low = await observe((judge, participant) => 5 * (judge + participant))
  const high = await observe((judge, participant) => 100 - 5 * (judge * participant))
  assert.ok(Object.keys(low).length > 60)
  assert.ok(low['publik: /board/1']!.includes('"score"'))
  assert.deepEqual(high, low)
})

test('papan hanya memuat yang sudah diumumkan, dengan peringkat di antara mereka', async (t) => {
  const c = await contest(t, PLAN)
  await c.sheet(0, [[80, 80, 80], [80, 80, 80], [80, 80, 80]])
  await c.sheet(1, [[90, 90, 90], [90, 90, 90], [90, 90, 90]])
  const results = async () => (await board(c.app.guest(), c)).categories[0]!.rows.map(({ number, result }) => [number, result && [result.rank, result.score]])
  assert.deepEqual(await results(), [[1, null], [2, null], [3, null]])
  await announce(c, 0, 0)
  assert.deepEqual(await results(), [[1, [1, '80']], [2, null], [3, null]])
  assert.deepEqual(await announce(c, 0, null), { announced: 2 })
  assert.deepEqual(await results(), [[2, [1, '90']], [1, [2, '80']], [3, null]])
  assert.equal((await board(c.app.guest(), c)).overall, null)
  assert.ok(!JSON.stringify(await board(c.app.guest(), c)).includes('keys'))
})

test('nilai yang berubah setelah diumumkan baru tampil setelah diumumkan lagi', async (t) => {
  const c = await contest(t)
  await c.sheet(0, [[80], [80]])
  await announce(c, 0, 0)
  const participant = c.event.participants[0]!.id
  await ok(c.admin.post(`/participants/${participant}/unlock`, { judge: c.judges[0]!.user.id, reason: 'Salah tekan' }))
  await ok(c.score(0, 0, 0, 100))
  await ok(c.judges[0]!.post('/judge/submit', { participant }))

  const shown = async () => (await board(c.app.guest(), c)).categories[0]!.rows[0]!.result!.score
  const state = () => ok(c.admin.get<AnnouncementState>(`/events/${c.event.id}/announcements`))
  assert.equal(await shown(), '80')
  assert.deepEqual((await state()).cells.map(({ score, stale }) => [score, stale]), [['80', true]])
  await announce(c, 0, 0)
  assert.equal(await shown(), '90')
  assert.equal((await state()).cells[0]!.stale, false)
})

test('juara umum baru bisa diumumkan setelah lengkap, dan bisa ditarik', async (t) => {
  const c = await contest(t, { categories: [{ weight: 3, aspects: [1] }, { weight: 1, aspects: [1] }] })
  await c.sheet(0, [[80, 60], [80, 60]])
  assert.equal((await c.admin.post(`/events/${c.event.id}/announce`)).status, 409)
  assert.equal((await c.admin.post(`/categories/${c.event.categories[0]!.id}/announce`, { participant: c.event.participants[1]!.id })).status, 409)
  await c.sheet(1, [[70, 100], [70, 100]])
  await ok(c.admin.post(`/events/${c.event.id}/announce`))
  const { overall } = await board(c.app.guest(), c)
  assert.deepEqual(overall!.rows.map(({ number, result }) => [number, result!.rank, result!.score]), [[2, 1, '155/2'], [1, 2, '75']])

  assert.equal((await c.admin.post(`/events/${c.event.id}/pause`, { reason: 'Mengganti juri' })).status, 409)
  assert.equal((await c.admin.post(`/events/${c.event.id}/withdraw`, {})).status, 422)
  await ok(c.admin.post(`/events/${c.event.id}/withdraw`, { reason: 'Keliru menekan' }))
  assert.equal((await board(c.app.guest(), c)).overall, null)
  await ok(c.admin.post(`/events/${c.event.id}/pause`, { reason: 'Mengganti juri' }))
  assert.equal((await c.app.guest().get(`/board/${c.event.id}`)).status, 404)
  assert.deepEqual(await ok(c.app.guest().get('/board')), [])
})

test('papan langsung: setiap pengumuman sampai ke semua penonton', async (t) => {
  const c = await contest(t)
  await c.sheet(0, [[80], [80]])
  const stop = new AbortController()
  const viewers = [live(c, stop.signal), live(c, stop.signal)]
  for (const viewer of viewers) assert.equal((await next(viewer)).categories[0]!.rows[0]!.result, null)
  await announce(c, 0, 0)
  for (const viewer of viewers) assert.equal((await next(viewer)).categories[0]!.rows[0]!.result!.score, '80')
  await ok(c.admin.post(`/categories/${c.event.categories[0]!.id}/withdraw`, { participant: null, reason: 'Salah kategori' }))
  for (const viewer of viewers) assert.equal((await next(viewer)).categories[0]!.rows[0]!.result, null)
  await ok(c.operator.put(`/participants/${c.event.participants[0]!.id}`, { number: 1, name: 'Nama Baru', origin: '' }))
  for (const viewer of viewers) assert.equal((await next(viewer)).categories[0]!.rows[0]!.name, 'Nama Baru')
  // Susunan yang diubah di persiapan sampai ke penonton lama begitu penilaian dimulai lagi.
  await ok(c.admin.post(`/events/${c.event.id}/pause`, { reason: 'Mengganti nama kategori' }))
  await ok(c.admin.put(`/categories/${c.event.categories[0]!.id}`, { name: 'Kategori Baru', weight: 1 }))
  await ok(c.admin.post(`/events/${c.event.id}/open`))
  for (const viewer of viewers) assert.equal((await next(viewer)).categories[0]!.title, 'Kategori Baru')
  stop.abort()
})

async function seats(t: TestContext, limit: number) {
  const app = await start(t, { maxViewers: limit })
  app.db.run("INSERT INTO events (name, place, held_on, method, status) VALUES ('Lomba', '', '2027-02-14', 'mean', 'open')")
  const open = async () => {
    const stop = new AbortController()
    const response = await fetch(`http://127.0.0.1:${app.port}/api/board/1/live`, { signal: stop.signal })
    await response.body!.getReader().read()
    return { status: response.status, leave: () => stop.abort() }
  }
  return { app, open }
}

test('penonton dibatasi, dan tempatnya kembali setelah pergi', async (t) => {
  const { app, open } = await seats(t, 2)
  const [first, second] = [await open(), await open()]
  assert.deepEqual([first.status, second.status, (await open()).status], [200, 200, 503])
  assert.equal((await app.guest().get('/board/1')).status, 200)
  first.leave()
  for (let i = 0; i < 50 && (await open()).status !== 200; i++) await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal((await open()).status, 503)
  second.leave()
})

test('menutup aplikasi mengakhiri papan langsung', async (t) => {
  const { app } = await seats(t, 5)
  const response = await fetch(`http://127.0.0.1:${app.port}/api/board/1/live`)
  const reader = response.body!.getReader()
  await reader.read()
  app.close()
  assert.equal((await reader.read()).done, true)
})
