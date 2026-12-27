import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Recap } from '../../shared/api.ts'
import { contest, ok, send } from './help.ts'

test('rekap menandai nilai yang dibuang, dan CSV memuat angka yang sama', async (t) => {
  const c = await contest(t, { method: 'trimmed', judges: 3 })
  await c.sheet(0, [[80], [100], [85]])
  await c.sheet(1, [[85], [85], [85]])
  await ok(c.operator.put(`/participants/${c.event.participants[1]!.id}`, { number: 2, name: '=1+1', origin: '@asal' }))
  await ok(c.operator.post(`/participants/${c.event.participants[1]!.id}/deductions`, {
    category: c.event.categories[0]!.id, kind: 'count', points: 1, reason: 'Kurang satu orang',
  }))

  const recap = await ok(c.admin.get<Recap>(`/events/${c.event.id}/recap`))
  const [first, second] = recap.categories[0]!.results
  assert.deepEqual(first!.aspects[0]!.marks.map(({ value, dropped }) => [value, dropped]), [[80, true], [100, true], [85, false]])
  assert.deepEqual([first!.score, second!.score, second!.deduction], ['85', '84', '1'])

  const csv = async (path: string) => {
    const { headers, body } = await send(c.app.port, { path: `/api/events/${c.event.id}${path}`, headers: { Cookie: c.admin.cookie } })
    assert.match(String(headers['content-disposition']), /^attachment; filename="[\w-]+\.csv"$/)
    return body.trimEnd().split('\r\n')
  }
  assert.deepEqual(await csv('/recap/csv'), [
    'bagian,peringkat,nomor,peserta,asal,pengurangan,nilai_akhir,pecahan_tepat,keterangan',
    'Kategori 1,1,1,Pasukan 1,Sekolah Uji,0,85,85,',
    "Kategori 1,2,2,'=1+1,'@asal,1,84,84,",
    'Juara umum,1,1,Pasukan 1,Sekolah Uji,0,85,85,',
    "Juara umum,2,2,'=1+1,'@asal,1,84,84,",
  ])
  const scores = await csv('/scores/csv')
  assert.equal(scores.length, 7)
  assert.equal(scores[1], 'Kategori 1,1,Aspek 1.1,1,1,Pasukan 1,juri-1,80,tidak')
})

test('pecahan di CSV ditulis tanpa garis miring supaya tidak dibaca sebagai tanggal', async (t) => {
  const c = await contest(t, { judges: 3 })
  await c.sheet(0, [[80], [85], [85]])
  const { body } = await send(c.app.port, { path: `/api/events/${c.event.id}/recap/csv`, headers: { Cookie: c.admin.cookie } })
  assert.match(body, /,83\.333,250 per 3,/)
})
