/** Tanpa Docker, aplikasi hanya boleh terjangkau dari komputer yang menjalankannya. */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { connect, createServer, type AddressInfo } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'

const MAIN = fileURLToPath(new URL('../../src/main.ts', import.meta.url))
const outside = Object.values(networkInterfaces()).flat().find((address) => address?.family === 'IPv4' && !address.internal)?.address

async function freePort(): Promise<number> {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  await new Promise((resolve) => server.close(resolve))
  return port
}

/** Jalankan main.ts seperti pengguna, lalu kembalikan portnya setelah siap. */
async function run(t: TestContext, extra: Record<string, string>): Promise<number> {
  const folder = mkdtempSync(join(tmpdir(), 'paski-uji-'))
  const port = await freePort()
  const { LISTEN_ADDRESS: _, ...env } = process.env
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', MAIN], {
    env: { ...env, PORT: String(port), DATABASE_PATH: join(folder, 'uji.db'), ...extra },
  })
  t.after(async () => {
    child.kill()
    await once(child, 'exit')
    rmSync(folder, { recursive: true })
  })
  await once(child.stdout, 'data')
  return port
}

const reachable = (host: string, port: number) => new Promise<boolean>((resolve) => {
  const socket = connect({ host, port, timeout: 2000 }, () => (socket.destroy(), resolve(true)))
  socket.on('error', () => resolve(false)).on('timeout', () => (socket.destroy(), resolve(false)))
})

test('bawaannya hanya mendengarkan di komputer ini', { skip: !outside && 'tidak ada alamat jaringan' }, async (t) => {
  const port = await run(t, {})
  assert.deepEqual([await reachable('127.0.0.1', port), await reachable(outside!, port)], [true, false])
})

test('LISTEN_ADDRESS membukanya bila memang diminta', { skip: !outside && 'tidak ada alamat jaringan' }, async (t) => {
  const port = await run(t, { LISTEN_ADDRESS: '0.0.0.0' })
  assert.deepEqual([await reachable('127.0.0.1', port), await reachable(outside!, port)], [true, true])
})

test('hanya Dockerfile yang membukanya, dan compose membatasi portnya ke komputer ini', () => {
  const read = (name: string) => readFileSync(new URL(`../../../${name}`, import.meta.url), 'utf8')
  assert.match(read('Dockerfile'), /LISTEN_ADDRESS=0\.0\.0\.0/)
  assert.match(read('compose.yaml'), /ports: \["127\.0\.0\.1:/)
  for (const name of ['compose.yaml', 'package.json', 'scripts/kembangkan.sh', 'scripts/mulai.sh']) assert.doesNotMatch(read(name), /LISTEN_ADDRESS/, name)
})
