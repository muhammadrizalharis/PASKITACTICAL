/** Skrip cadangan, dengan `docker` tiruan supaya bisa diuji tanpa container. */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const SKRIP = fileURLToPath(new URL('cadangkan.sh', import.meta.url))

function siapkan(t, docker) {
  const folder = mkdtempSync(join(tmpdir(), 'paski-uji-'))
  t.after(() => rmSync(folder, { recursive: true }))
  writeFileSync(join(folder, 'docker'), `#!/usr/bin/env bash\n${docker}\n`, { mode: 0o755 })
  const tujuan = join(folder, 'cadangan')
  return {
    isi: () => readdirSync(tujuan).map((nama) => readFileSync(join(tujuan, nama), 'utf8').trim()).sort(),
    cadangkan: (urutan) => new Promise((selesai) => {
      const env = { ...process.env, PATH: `${folder}${delimiter}${process.env.PATH}`, URUTAN: String(urutan) }
      execFile(SKRIP, [tujuan], { env }, (galat, keluaran) => selesai({ kode: galat?.code ?? 0, keluaran }))
    }),
  }
}

test('cadangan yang dibuat bersamaan tidak saling menimpa', async (t) => {
  const { cadangkan, isi } = siapkan(t, 'sleep 0.2; echo "cadangan $URUTAN"')
  const hasil = await Promise.all([1, 2, 3].map(cadangkan))
  assert.deepEqual(hasil.map(({ kode }) => kode), [0, 0, 0])
  assert.equal(new Set(hasil.map(({ keluaran }) => keluaran)).size, 3)
  assert.deepEqual(isi(), ['cadangan 1', 'cadangan 2', 'cadangan 3'])
})

test('cadangan yang gagal tidak meninggalkan berkas kosong atau setengah jadi', async (t) => {
  const { cadangkan, isi } = siapkan(t, 'echo setengah; exit 7')
  assert.equal((await cadangkan(1)).kode, 7)
  assert.deepEqual(isi(), [])
})
