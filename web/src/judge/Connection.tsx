import { Notice } from '../base/ui.tsx'
import type { Sheets } from './sheets.ts'

/** Selalu terlihat saat menilai, supaya juri tahu apakah nilainya sudah aman. */
export function Connection({ sheets: { pending, trouble, refused } }: { sheets: Sheets }) {
  const [text, tone, dot] = pending.length
    ? [`${pending.length} nilai menunggu koneksi. Tersimpan di HP ini.`, 'text-danger', 'bg-danger']
    : trouble?.status === 0
      ? ['Koneksi putus. Anda tetap bisa menilai.', 'text-danger', 'bg-danger']
      : ['Semua nilai tersimpan', 'text-good', 'bg-good']
  return (
    <>
      <p role="status" className={`flex min-h-9 items-center gap-2 text-sm font-medium ${tone}`}>
        <span aria-hidden="true" className={`size-3 shrink-0 ${dot}`} />{text}
      </p>
      {trouble?.status === 401
        ? <Notice>Sesi Anda sudah berakhir. Nilai di HP ini aman. <a className="font-bold underline" href="#/masuk">Masuk lagi</a>, lalu nilainya terkirim sendiri.</Notice>
        : <Notice>{trouble && trouble.status > 0 && trouble.message}</Notice>}
      <Notice>{refused}</Notice>
    </>
  )
}
