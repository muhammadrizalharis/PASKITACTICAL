/** Antrean nilai juri terhadap server tiruan yang bisa putus sebelum atau sesudah menerima kiriman. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { JudgeEvent } from '../../shared/api.ts'
import { ApiError } from '../src/base/api.ts'
import type { ScoreInput } from '../src/lib.ts'
import { JudgeSheets, sheetState, valueOf } from '../src/judge/sheets.ts'

class MemoryStorage implements Storage {
  readonly #items = new Map<string, string>()
  get length() { return this.#items.size }
  key = (index: number) => [...this.#items.keys()][index] ?? null
  getItem = (name: string) => this.#items.get(name) ?? null
  setItem = (name: string, value: string) => void this.#items.set(name, value)
  removeItem = (name: string) => void this.#items.delete(name)
  clear = () => this.#items.clear()
}

/** Aturannya sama dengan server sungguhan: kunci yang sudah dikenal tidak menulis apa-apa. */
class FakeServer {
  readonly received = new Map<string, ScoreInput>()
  readonly values = new Map<string, number>()
  submitted: number[] = []
  /** `down`: tidak sampai. `lost`: sampai, tetapi jawabannya hilang di jalan. */
  network: 'up' | 'down' | 'lost' = 'up'
  refuse: ApiError | null = null

  sheets = async (): Promise<JudgeEvent[]> => {
    if (this.network !== 'up') throw new ApiError('Tidak bisa terhubung ke server.', 0)
    return [{
      event: { id: 1, name: 'Lomba', place: '', held_on: '2027-02-14', method: 'mean', status: 'open' },
      aspects: [1, 2].map((id) => ({ id, name: `Aspek ${id}`, category: 'PBB', min: 0, max: 100, step: 5 })),
      participants: [{ id: 1, number: 1, name: 'Pasukan', origin: '', absent: false }],
      scores: [...this.values].map(([cell, value]) => {
        const [participant_id, aspect_id] = cell.split(':').map(Number) as [number, number]
        return { participant_id, aspect_id, value }
      }),
      submitted: this.submitted,
    }]
  }

  score = async (entry: ScoreInput): Promise<void> => {
    if (this.network === 'down') throw new ApiError('Tidak bisa terhubung ke server.', 0)
    if (this.refuse) throw this.refuse
    if (!this.received.has(entry.key)) {
      this.received.set(entry.key, entry)
      this.values.set(`${entry.participant}:${entry.aspect}`, entry.value)
    }
    if (this.network === 'lost') throw new ApiError('Tidak bisa terhubung ke server.', 0)
  }

  submit = async (participant: number) => void this.submitted.push(participant)
}

async function setup() {
  const server = new FakeServer()
  const store = new MemoryStorage()
  const sheets = new JudgeSheets(7, store, server)
  await sheets.sync()
  const shown = (aspect: number) => valueOf(sheets.state, sheets.state.events![0]!, 1, aspect)
  return { server, store, sheets, shown }
}

test('nilai langsung terlihat, disimpan di HP, dan terkirim menurut urutan setelah koneksi kembali', async () => {
  const { server, store, sheets, shown } = await setup()
  server.network = 'down'
  for (const [aspect, value] of [[1, 70], [2, 80], [1, 90]] as const) sheets.set(1, aspect, value)
  await sheets.sync()
  assert.deepEqual([shown(1), shown(2), sheets.state.pending.length, store.length, sheets.state.trouble?.status], [90, 80, 3, 3, 0])

  // Peramban ditutup lalu dibuka lagi: antreannya masih ada.
  server.network = 'up'
  const reopened = new JudgeSheets(7, store, server)
  assert.equal(reopened.state.pending.length, 3)
  await reopened.sync()
  assert.deepEqual([...server.received.values()].map(({ aspect, value }) => [aspect, value]), [[1, 70], [2, 80], [1, 90]])
  assert.deepEqual([...server.values], [['1:1', 90], ['1:2', 80]])
  assert.deepEqual([reopened.state.pending, store.length, reopened.state.trouble], [[], 0, null])
})

test('jawaban yang hilang di jalan tidak menggandakan nilai', async () => {
  const { server, sheets, shown } = await setup()
  server.network = 'lost'
  sheets.set(1, 1, 75)
  for (let i = 0; i < 4; i++) await sheets.sync()
  assert.deepEqual([server.received.size, sheets.state.pending.length], [1, 1])
  server.network = 'up'
  await sheets.sync()
  assert.deepEqual([server.received.size, sheets.state.pending.length, shown(1)], [1, 0, 75])
})

test('nilai yang ditolak dibuang dan dilaporkan, sedangkan sesi yang habis membuatnya menunggu', async () => {
  const { server, sheets, shown } = await setup()
  server.refuse = new ApiError('Silakan masuk dulu.', 401)
  sheets.set(1, 1, 75)
  await sheets.sync()
  assert.deepEqual([sheets.state.pending.length, sheets.state.trouble?.status, sheets.state.refused], [1, 401, null])
  server.refuse = new ApiError('Lembar ini sudah diserahkan.', 409)
  await sheets.sync()
  assert.deepEqual([sheets.state.pending.length, sheets.state.refused, shown(1)], [0, 'Nilai 75 tidak tersimpan. Lembar ini sudah diserahkan.', undefined])
})

test('antrean tiap juri terpisah walau memakai HP yang sama', async () => {
  const { server, store, sheets } = await setup()
  server.network = 'down'
  sheets.set(1, 1, 75)
  await sheets.sync()
  const other = new JudgeSheets(8, store, server)
  assert.deepEqual(other.state.pending, [])
})

test('dua tab juri yang sama tidak menghilangkan nilai satu sama lain', async () => {
  const { server, store, sheets } = await setup()
  const tab = new JudgeSheets(7, store, server)
  server.network = 'down'
  sheets.set(1, 1, 75)
  tab.set(1, 2, 85)
  server.network = 'up'
  await Promise.all([sheets.sync(), tab.sync()])
  assert.deepEqual([server.received.size, store.length], [2, 0])
  assert.deepEqual([...server.values].sort(), [['1:1', 75], ['1:2', 85]])
})

test('jawaban server yang ketinggalan tidak mengembalikan nilai lama', async () => {
  const { server, sheets, shown } = await setup()
  sheets.set(1, 1, 60)
  await sheets.sync()
  const { sheets: read } = server
  let release = () => {}
  server.sheets = async () => {
    const old = await read()
    await new Promise<void>((resolve) => (release = resolve))
    return old
  }
  const loading = sheets.sync()
  await new Promise((resolve) => setTimeout(resolve, 5))
  server.sheets = read
  sheets.set(1, 1, 95)
  await new Promise((resolve) => setTimeout(resolve, 5))
  release()
  await loading
  assert.equal(shown(1), 95)
})

test('lembar hanya bisa diserahkan setelah semua nilainya sampai', async () => {
  const { server, sheets } = await setup()
  const state = () => sheetState(sheets.state, sheets.state.events![0]!, sheets.state.events![0]!.participants[0]!)
  assert.equal(state(), 'empty')
  server.network = 'down'
  sheets.set(1, 1, 75)
  assert.equal(state(), 'partial')
  sheets.set(1, 2, 80)
  assert.equal(state(), 'ready')
  await assert.rejects(sheets.submit(1), /Tidak bisa terhubung/)
  assert.deepEqual(server.submitted, [])
  server.network = 'up'
  await sheets.submit(1)
  assert.deepEqual([server.submitted, server.received.size, state()], [[1], 2, 'submitted'])
})
