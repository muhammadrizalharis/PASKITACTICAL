/**
 * Mengikuti papan skor dari terminal lewat SSE, tanpa pustaka tambahan. Bisa dijadikan awal untuk teks berjalan
 * atau lapisan siaran langsung.
 *
 *   node contoh/papan-terminal.js            daftar lomba
 *   node contoh/papan-terminal.js 1          ikuti lomba nomor 1; Ctrl+C untuk berhenti
 *   node contoh/papan-terminal.js 1 --sekali tampilkan sekali, lalu selesai
 */
import { decimal, read } from '../shared/fraction.ts'

const ALAMAT = process.env.ALAMAT ?? 'http://localhost:8000'

async function buka(jalur) {
  const jawaban = await fetch(`${ALAMAT}/api${jalur}`)
  if (jawaban.ok) return jawaban
  throw new Error((await jawaban.json()).detail)
}

/** Kejadian SSE dipisah baris kosong. Satu potongan jaringan bisa berisi setengah atau beberapa kejadian. */
async function* kejadian(aliran) {
  let sisa = ''
  for await (const potongan of aliran.pipeThrough(new TextDecoderStream())) {
    const lengkap = (sisa + potongan).split('\n\n')
    sisa = lengkap.pop()
    for (const isi of lengkap) yield JSON.parse(isi.slice('data: '.length))
  }
}

function tampilkan({ event, categories, overall }) {
  const bagian = [...categories, ...(overall ? [overall] : [])].map(({ title, rows }) => {
    const baris = rows.map(({ number, name, result }) => {
      const depan = result ? `${String(result.rank).padStart(3)}. ${decimal(read(result.score)).padStart(8)}` : '  -  belum   '
      return `${depan}  ${String(number).padStart(2, '0')} ${name}${result?.tied ? ' (seri)' : ''}`
    })
    return [title.toUpperCase(), ...baris].join('\n')
  })
  console.log(`\n=== ${event.name} · ${new Date().toLocaleTimeString('id-ID')} ===\n\n${bagian.join('\n\n')}`)
}

const [nomor, pilihan] = process.argv.slice(2)
try {
  if (!nomor) {
    for (const { id, name, held_on } of await (await buka('/board')).json()) console.log(`${String(id).padStart(3)}  ${held_on}  ${name}`)
  } else if (pilihan === '--sekali') tampilkan(await (await buka(`/board/${nomor}`)).json())
  else {
    for await (const isi of kejadian((await buka(`/board/${nomor}/live`)).body)) if (isi.type === 'board') tampilkan(isi.board)
  }
} catch (galat) {
  console.error(galat.message)
  process.exitCode = 1
}
