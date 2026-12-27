/**
 * Tulis docs/API.md dari kode, supaya dokumentasinya tidak pernah tertinggal.
 *
 *   npm run api                  menulis
 *   npm run api -- --periksa     gagal bila berkasnya sudah usang
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { build } from '../server/src/app.ts'
import { loadSettings } from '../server/src/settings.ts'

const BERKAS = new URL('../docs/API.md', import.meta.url)

const PEMBUKA = `# API

> Berkas ini dibuat otomatis oleh \`scripts/tulis-api.js\`. Jangan disunting langsung.

- Semua jalur selain bertanda 🔓 butuh cookie sesi dari \`POST /api/auth/login\`.
- Tanda lainnya: 🛡️ khusus panitia, 📋 panitia dan operator, ✍️ khusus juri. Tanpa tanda berarti semua yang sudah masuk.
- Permintaan selain \`GET\` wajib menyertakan header \`X-Requested-With: paski\`, dan isinya dikirim sebagai JSON.
- Isian yang tidak dikenal ditolak. Kesalahan dikirim sebagai \`{"detail": "pesan"}\`.
- Bentuk jawabannya ada di \`shared/base.ts\` dan \`shared/api.ts\`. Nilai hasil hitungan dikirim sebagai pecahan tepat,
  misalnya \`"250/3"\`. Contoh pemakaiannya ada di \`contoh/papan-terminal.js\`.
`

const KELOMPOK = [
  ['Umum', /^\/api\/(health|board|verify)/],
  ['Akun', /^\/api\/auth\//],
  ['Juri', /^\/api\/judge\//],
  ['Susunan lomba', /^\/api\/(events(\/:id)?$|events\/:id\/(categories|draw|open|pause)$|categories\/:id(\/aspects)?$|aspects\/)/],
  ['Peserta dan penilaian', /^\/api\/(participants\/|events\/:id\/(participants|progress|deductions)$|deductions\/)/],
  ['Hasil dan pengumuman', /^\/api\/(events\/:id\/(recap|scores|history|announcements|announce|withdraw)|categories\/:id\/(announce|withdraw))/],
  ['Berita acara', /^\/api\/(certificates\/|events\/:id\/(certificates|seal|unseal)$)/],
  ['Pengelolaan akun', /^\/api\/manage\//],
]

const TANDA = { public: ' 🔓', user: '', judge: ' ✍️', staff: ' 📋', admin: ' 🛡️' }

function tulisJalur({ method, path, access, summary, query, body }) {
  const isian = Object.entries(query ?? body ?? {}).map(
    ([nama, { shape, required }]) => `| \`${nama}\` | ${shape.replaceAll('|', '\\|')} | ${required ? 'ya' : 'tidak'} |`,
  )
  const tabel = isian.length ? ['', '| Isian | Bentuk | Wajib |', '|---|---|---|', ...isian] : []
  return [`### \`${method} ${path}\`${TANDA[access]}`, '', summary, ...tabel, ''].join('\n')
}

function susun() {
  const app = build({ ...loadSettings({}), databasePath: ':memory:' })
  app.close()
  const bagian = KELOMPOK.map(([nama, pola]) => {
    const jalur = app.routes.filter(({ path }) => pola.test(path))
    return `## ${nama}\n\n${jalur.map(tulisJalur).join('\n')}`
  })
  const salah = app.routes.find(({ path }) => KELOMPOK.filter(([, pola]) => pola.test(path)).length !== 1)
  if (salah) throw new Error(`${salah.path} harus masuk tepat satu kelompok.`)
  return [PEMBUKA, ...bagian].join('\n')
}

const isi = susun()
if (!process.argv.includes('--periksa')) writeFileSync(BERKAS, isi)
else if (readFileSync(BERKAS, 'utf8') !== isi) {
  console.error('docs/API.md sudah usang. Jalankan: npm run api')
  process.exitCode = 1
}
