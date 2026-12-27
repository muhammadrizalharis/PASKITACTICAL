/** Perintah terminal, dijalankan sebagai proses terpisah seperti di server. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { openDatabase } from '../../src/app.ts'
import { authenticate, createUser, findByUsername } from '../../src/base/accounts.ts'

function terminal(t: TestContext) {
  const folder = mkdtempSync(join(tmpdir(), 'paski-uji-'))
  t.after(() => rmSync(folder, { recursive: true }))
  const path = join(folder, 'uji.db')
  const run = (script: string, args: string[], input: string | Buffer = '') => {
    const file = fileURLToPath(new URL(`../../src/${script}.ts`, import.meta.url))
    const { status, stdout, stderr } = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', file, ...args], {
      env: { ...process.env, DATABASE_PATH: path }, input, maxBuffer: 50_000_000,
    })
    return { status, output: stdout, message: stderr.toString() }
  }
  return { folder, path, run, cli: (args: string[], input?: string | Buffer) => run('cli', args, input) }
}

test('buat akun panitia dan ganti kata sandinya', async (t) => {
  const { path, cli } = terminal(t)
  assert.equal(cli(['buat-admin', 'kepala', 'Kepala', 'Panitia'], 'sandi-admin-uji\n').status, 0)
  assert.match(cli(['buat-admin', 'kepala'], 'sandi-admin-uji\n').message, /sudah ada/)
  assert.match(cli(['buat-admin', 'wakil'], 'pendek\n').message, /10–128 huruf/)
  assert.match(cli(['buat-admin', 'wakil']).message, /tidak diisi/)
  assert.match(cli(['ganti-sandi', 'tidak-ada'], 'sandi-baru-uji\n').message, /tidak ditemukan/)
  assert.equal(cli(['ganti-sandi', 'kepala'], 'sandi-baru-uji\n').status, 0)
  assert.equal(cli([]).status, 1)

  const db = openDatabase(path)
  const admin = await authenticate(db, 'kepala', 'sandi-baru-uji')
  assert.deepEqual([admin?.role, admin?.name], ['admin', 'Kepala Panitia'])
  assert.equal(findByUsername(db, 'wakil'), null)
  db.close()
})

test('cadangkan saat aplikasi memakai basis data, lalu pulihkan', (t) => {
  const { folder, path, cli } = terminal(t)
  const db = openDatabase(path)
  createUser(db, 'ani', 'Ani', 'judge')
  const copy = cli(['cadangkan'])
  assert.equal(copy.status, 0, copy.message)
  createUser(db, 'budi', 'Budi', 'judge')
  db.close()

  for (const wrong of [Buffer.from('bukan basis data'), copy.output.subarray(0, 5000), Buffer.alloc(0)]) {
    assert.equal(cli(['pulihkan'], wrong).status, 1)
  }
  assert.equal(cli(['pulihkan'], copy.output).status, 0)
  assert.deepEqual(readdirSync(folder), ['uji.db'])
  const restored = openDatabase(path)
  assert.deepEqual([findByUsername(restored, 'ani')?.name, findByUsername(restored, 'budi')], ['Ani', null])
  restored.close()
})

test('data contoh memakai kata sandi acak dan hanya diisi sekali', async (t) => {
  const { path, run } = terminal(t)
  const first = run('demo', [])
  assert.equal(first.status, 0, first.message)
  const accounts = [...first.output.toString().matchAll(/^(\S+)\s+(\S{16})$/gm)]
  assert.equal(accounts.length, 6)
  assert.equal(run('demo', []).status, 1)
  const db = openDatabase(path)
  for (const [, username, password] of accounts) assert.ok(await authenticate(db, username!, password!))
  assert.deepEqual(db.all<{ status: string }>('SELECT status FROM events ORDER BY id').map(({ status }) => status), ['sealed', 'open'])
  db.close()
})
