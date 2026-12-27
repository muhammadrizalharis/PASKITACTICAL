import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import type { Certificate, CertificateSummary, Verification } from '../../shared/api.ts'
import { contest, ok, send, type Contest } from './help.ts'

const REASON = { reason: 'Salah menyalin nilai' }

async function sealed(c: Contest): Promise<Certificate> {
  await c.sheet(0, [[80], [85]])
  await c.sheet(1, [[70], [75]])
  return ok(c.admin.post<Certificate>(`/events/${c.event.id}/seal`))
}
const check = (c: Contest, digest: string) => ok(c.app.guest().get<Verification>(`/verify?digest=${digest}`))

test('hasil hanya bisa disahkan setelah semua lembar diserahkan', async (t) => {
  const c = await contest(t)
  await c.sheet(0, [[80], [85]])
  assert.equal((await c.admin.post(`/events/${c.event.id}/seal`)).status, 409)
  assert.equal((await c.operator.post(`/events/${c.event.id}/seal`)).status, 403)
})

test('sidik adalah SHA-256 dari berita acara, dan pengesahan mengunci semuanya', async (t) => {
  const c = await contest(t)
  const certificate = await sealed(c)
  assert.equal(certificate.digest, createHash('sha256').update(certificate.document).digest('hex'))
  assert.match(certificate.document, /^BERITA ACARA HASIL LOMBA\n[^]*Uji juri-1 \(juri-1\): 1=80 2=70\n[^]*JUARA UMUM\n1\. 01 Pasukan 1 \| 82,500 \(165\/2\) \| pengurangan 0\n/)
  const file = await send(c.app.port, { path: `/api/certificates/${certificate.id}/text`, headers: { Cookie: c.admin.cookie } })
  assert.equal(file.body, certificate.document)
  assert.equal(file.headers['content-disposition'], `attachment; filename="berita-acara-${certificate.id}.txt"`)

  const participant = c.event.participants[0]!.id
  const locked: [Contest['admin'], string, string, unknown][] = [
    [c.admin, 'POST', `/participants/${participant}/unlock`, { judge: c.judges[0]!.user.id, ...REASON }],
    [c.operator, 'POST', `/participants/${participant}/deductions`, { category: c.event.categories[0]!.id, kind: 'line', points: 1, ...REASON }],
    [c.operator, 'PUT', `/participants/${participant}`, { number: 1, name: 'x', origin: '' }],
    [c.operator, 'PUT', `/participants/${participant}/absent`, { absent: true, ...REASON }],
    [c.admin, 'POST', `/events/${c.event.id}/pause`, REASON],
    [c.admin, 'POST', `/events/${c.event.id}/seal`, {}],
  ]
  for (const [person, method, path, body] of locked) {
    const answer = await person.call(method, path, body)
    assert.deepEqual([answer.status, /disahkan/.test(answer.body.detail)], [409, true], `${method} ${path}`)
  }
})

test('pemeriksaan sidik: berlaku, dibatalkan, dan tidak dikenal', async (t) => {
  const c = await contest(t)
  const first = await sealed(c)
  const valid = await check(c, first.digest)
  assert.deepEqual([valid.status, 'revision' in valid && valid.revision], ['valid', 1])
  assert.deepEqual(await check(c, '0'.repeat(64)), { status: 'unknown' })
  assert.equal((await c.app.guest().get('/verify?digest=abc')).status, 422)

  assert.equal((await c.admin.post(`/events/${c.event.id}/unseal`, {})).status, 422)
  await ok(c.admin.post(`/events/${c.event.id}/unseal`, REASON))
  assert.equal((await c.admin.post(`/events/${c.event.id}/unseal`, REASON)).status, 409)
  const revoked = await check(c, first.digest)
  assert.equal(revoked.status, 'revoked')
  assert.ok(!JSON.stringify(revoked).includes(REASON.reason))

  const second = await ok(c.admin.post<Certificate>(`/events/${c.event.id}/seal`))
  // Nilainya sama, tetapi waktu dan angka acaknya berbeda, jadi sidiknya tidak bisa ditebak dari hasil.
  assert.notEqual(second.digest, first.digest)
  assert.deepEqual([(await check(c, second.digest)).status, (await check(c, first.digest)).status], ['valid', 'revoked'])
  const list = await ok(c.admin.get<CertificateSummary[]>(`/events/${c.event.id}/certificates`))
  assert.deepEqual(list.map(({ revision, revoke_reason }) => [revision, revoke_reason]), [[2, null], [1, REASON.reason]])
})

test('perubahan langsung di basis data setelah pengesahan terlihat', async (t) => {
  const c = await contest(t)
  const { digest, id } = await sealed(c)
  const tampering = [
    ['UPDATE scores SET value = value + 5 WHERE judge_id = ?', 'UPDATE scores SET value = value - 5 WHERE judge_id = ?', c.judges[0]!.user.id],
    ["UPDATE participants SET name = name || 'x' WHERE id = ?", 'UPDATE participants SET name = rtrim(name, \'x\') WHERE id = ?', c.event.participants[1]!.id],
    ['UPDATE participants SET absent = 1 WHERE id = ?', 'UPDATE participants SET absent = 0 WHERE id = ?', c.event.participants[1]!.id],
    ["UPDATE certificates SET document = document || ' ' WHERE id = ?", 'UPDATE certificates SET document = rtrim(document, \' \') WHERE id = ?', id],
  ] as const
  for (const [change, undo, value] of tampering) {
    c.app.db.run(change, value)
    assert.equal((await check(c, digest)).status, 'altered', change)
    c.app.db.run(undo, value)
    assert.equal((await check(c, digest)).status, 'valid', undo)
  }
  c.app.db.run('DELETE FROM submissions')
  assert.equal((await check(c, digest)).status, 'altered')
})

test('hasil yang sudah disahkan masih bisa diumumkan', async (t) => {
  const c = await contest(t)
  await sealed(c)
  await ok(c.admin.post(`/events/${c.event.id}/announce`))
  const board = await ok(c.app.guest().get(`/board/${c.event.id}`))
  assert.deepEqual([board.event.status, board.overall.rows[0].result.score], ['sealed', '165/2'])
})
