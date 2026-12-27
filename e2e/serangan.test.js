/** Percobaan serangan sederhana terhadap container yang sedang berjalan. Semuanya harus ditolak. */
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { before, test } from 'node:test'
import { account, ADDRESS, call, contest, PASSWORD } from './bantu.js'

const { port } = new URL(ADDRESS)
const HEADERS = { 'X-Requested-With': 'paski', 'Content-Type': 'application/json' }

/** Permintaan mentah, karena `fetch` merapikan alamat dan menolak header Host palsu. */
function send(options, body = '') {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Length': Buffer.byteLength(body), ...options.headers }
    const outgoing = request({ host: '127.0.0.1', port, ...options, headers }, (incoming) => {
      let text = ''
      incoming.setEncoding('utf8').on('data', (chunk) => (text += chunk))
      incoming.on('end', () => resolve({ status: incoming.statusCode, body: text }))
    })
    outgoing.on('error', reject)
    outgoing.end(body)
  })
}

const post = (path, body, cookie = '', headers = HEADERS) =>
  send({ method: 'POST', path, headers: { ...headers, Cookie: cookie } }, JSON.stringify(body))
const key = () => crypto.randomUUID().replaceAll('-', '')

let lomba
let operator
let orangLuar
before(async () => {
  lomba = await contest('serangan')
  operator = await account('serangan-operator', 'operator')
  orangLuar = await account('serangan-luar')
  // Nilai 85 dari juri pertama tidak boleh diketahui siapa pun selain dia dan panitia.
  for (const { id } of lomba.event.categories[0].aspects) {
    await call(lomba.judges[0].cookie, 'POST', '/judge/scores', { key: key(), participant: lomba.event.participants[0].id, aspect: id, value: 85 })
  }
})

test('keluar dari folder tampilan', async () => {
  for (const path of ['/../../data/paski.db', '/..%2f..%2fdata%2fpaski.db', '/%2e%2e/server/src/main.ts', '/assets/../../package.json', '//data/paski.db', '/server/src/main.ts']) {
    const answer = await send({ path })
    assert.ok([400, 404].includes(answer.status), `${path}: ${answer.status}`)
    assert.doesNotMatch(answer.body, /SQLite|import/)
  }
})

test('host palsu', async () => {
  assert.equal((await send({ path: '/api/health', headers: { Host: 'jahat.example' } })).status, 400)
})

test('permintaan dari situs lain, tanpa header wajib', async () => {
  const isi = { participant: lomba.event.participants[0].id }
  const answer = await post('/api/judge/submit', isi, lomba.judges[0].cookie, { 'Content-Type': 'text/plain', Origin: 'https://jahat.example' })
  assert.equal(answer.status, 403)
})

test('isi terlalu besar', async () => {
  // Diulang, karena sambungan yang diputus terlalu cepat hanya kadang-kadang menghilangkan jawabannya.
  for (let i = 0; i < 20; i++) {
    assert.equal((await post('/api/judge/submit', { participant: 'x'.repeat(3_000_000) }, orangLuar.cookie)).status, 413)
  }
})

test('nilai juri lain dan nilai yang belum diumumkan', async () => {
  const { event, judges } = lomba
  const orang = { tamu: '', operator: operator.cookie, 'juri lain': judges[1].cookie, 'juri luar': orangLuar.cookie }
  const jalur = [
    '/api/board', `/api/board/${event.id}`, '/api/judge/sheets', `/api/events/${event.id}`, `/api/events/${event.id}/progress`,
    `/api/events/${event.id}/deductions`, `/api/events/${event.id}/recap`, `/api/events/${event.id}/recap/csv`, `/api/events/${event.id}/scores/csv`,
    `/api/events/${event.id}/history`, `/api/events/${event.id}/announcements`, `/api/events/${event.id}/certificates`, '/api/certificates/1', '/api/certificates/1/text',
  ]
  for (const [nama, cookie] of Object.entries(orang)) {
    for (const path of jalur) {
      const { status, body } = await send({ path, headers: { Cookie: cookie } })
      assert.ok([200, 401, 403].includes(status), `${nama} ${path}: ${status}`)
      assert.doesNotMatch(body, /"value":|"score":"|:85\b/, `${nama} ${path}`)
    }
  }
  const milikSendiri = await send({ path: '/api/judge/sheets', headers: { Cookie: judges[0].cookie } })
  assert.match(milikSendiri.body, /"value":85/)
})

test('menilai peserta yang bukan tugasnya, atau atas nama juri lain', async () => {
  const { event, judges } = lomba
  const entry = { key: key(), participant: event.participants[0].id, aspect: event.categories[0].aspects[0].id, value: 100 }
  assert.equal((await post('/api/judge/scores', entry, orangLuar.cookie)).status, 404)
  assert.equal((await post('/api/judge/scores', { ...entry, judge: judges[0].id }, judges[1].cookie)).status, 422)
  assert.equal((await post('/api/judge/scores', entry, operator.cookie)).status, 403)
  assert.equal((await post('/api/judge/scores', { ...entry, value: 9999 }, judges[1].cookie)).status, 422)
})

test('tindakan panitia oleh orang lain, dan mengangkat diri', async () => {
  const { event, judges } = lomba
  const alasan = { reason: 'mencoba saja' }
  const tindakan = [
    ['POST', `/api/events/${event.id}/seal`, {}], ['POST', `/api/events/${event.id}/pause`, alasan], ['POST', `/api/events/${event.id}/announce`, {}],
    ['POST', `/api/categories/${event.categories[0].id}/announce`, { participant: null }],
    ['POST', `/api/participants/${event.participants[0].id}/unlock`, { judge: judges[0].id, ...alasan }],
    ['POST', '/api/manage/users', { username: 'penyusup', name: 'Penyusup', role: 'admin' }], ['POST', `/api/manage/users/${judges[0].id}/code`, {}],
    ['PUT', `/api/manage/users/${judges[0].id}`, { active: false }], ['GET', '/api/manage/users'], ['GET', '/api/manage/audit'],
  ]
  for (const [method, path, body] of tindakan) {
    for (const [cookie, status] of [[judges[1].cookie, 403], [operator.cookie, 403], ['', 401]]) {
      const answer = await send({ method, path, headers: { ...HEADERS, Cookie: cookie } }, body ? JSON.stringify(body) : '')
      assert.equal(answer.status, status, `${method} ${path}`)
    }
  }
  assert.equal((await post('/api/auth/register', { username: 'uji-naik', name: 'X', password: PASSWORD })).status, 404)
  assert.equal((await post('/api/auth/activate', { username: 'serangan-luar', code: 'AAAA-BBBB-CCCC', password: PASSWORD, role: 'admin' })).status, 422)
})

test('SQL di isian diperlakukan sebagai teks', async () => {
  const jahat = "'; DROP TABLE users; --"
  assert.equal((await post('/api/auth/login', { username: jahat, password: 'x' })).status, 422)
  assert.equal((await send({ path: `/api/verify?digest=${encodeURIComponent(jahat)}` })).status, 422)
  const dibuat = await call(lomba.admin.cookie, 'POST', '/events', { name: jahat, place: jahat, held_on: '2027-02-14', method: 'mean' })
  assert.equal(dibuat.name, jahat)
  assert.equal((await send({ path: '/api/health' })).status, 200)
})

test('menebak kata sandi dan kode', async () => {
  const sandi = await Promise.all(Array.from({ length: 12 }, (_, i) => post('/api/auth/login', { username: 'serangan-luar', password: `tebakan-${i}` })))
  assert.deepEqual([401, 429].map((status) => sandi.filter((answer) => answer.status === status).length), [5, 7])
  const kode = await Promise.all(Array.from({ length: 12 }, () => post('/api/auth/activate', { username: 'serangan-luar', code: 'AAAA-BBBB-CCCC', password: PASSWORD })))
  assert.deepEqual([401, 429].map((status) => kode.filter((answer) => answer.status === status).length), [5, 7])
})
