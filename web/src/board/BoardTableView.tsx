import type { BoardRow, BoardTable } from '../../../shared/api.ts'
import { lot, points } from '../lib.ts'

const MEDALS: Record<number, string> = { 1: 'bg-brand text-on-brand', 2: 'bg-[#cbd6ea] text-[#0b1b3b]', 3: 'bg-[#d18a4a] text-[#1d0f02]' }

function Row({ row: { number, name, origin, result } }: { row: BoardRow }) {
  return (
    <li
      // Nilai baru membuat barisnya digambar ulang, sehingga kilatannya terputar.
      key={result?.score}
      className={`grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-stretch gap-x-3 border-l-8 bg-panel sm:grid-cols-[5.5rem_4.5rem_minmax(0,1fr)_auto] sm:gap-x-5 ${result ? 'baru border-brand' : 'border-line opacity-75'}`}
    >
      <span className={`angka miring hidden items-center justify-center text-5xl sm:flex ${(result && MEDALS[result.rank]) ?? 'bg-raised'}`}>
        <span className="sr-only">Peringkat </span>{result?.rank ?? '–'}
      </span>
      <span className="grid content-center justify-items-center py-2">
        <span className={`angka px-1.5 text-xl sm:hidden ${(result && MEDALS[result.rank]) ?? 'bg-raised'}`}><span className="sr-only">Peringkat </span>{result?.rank ?? '–'}</span>
        <span className="angka text-xl text-muted sm:text-4xl"><span className="sr-only">Nomor undian </span>{lot(number)}</span>
      </span>
      <span className="min-w-0 self-center py-2">
        <span className="block font-papan text-xl leading-tight font-bold break-words uppercase sm:text-3xl">{name}</span>
        <span className="block text-sm text-muted sm:text-lg">{origin}</span>
        {result && (result.tied || result.tie_break || result.deduction !== '0') && (
          <span className="block text-sm text-accent sm:text-base">
            {[
              result.deduction !== '0' && `Pengurangan ${result.deduction}`,
              result.tied && 'Seri',
              result.tie_break && `Nilai akhir sama; yang di atasnya unggul karena ${result.tie_break}`,
            ].filter(Boolean).join(' · ')}
          </span>
        )}
      </span>
      <span className="grid content-center bg-ink px-3 py-2 text-right sm:min-w-52 sm:px-5">
        {result
          ? <span className="angka text-3xl text-brand sm:text-6xl">{points(result.score)}</span>
          : <span className="text-xs text-muted sm:text-base">Belum<br className="sm:hidden" /> diumumkan</span>}
      </span>
    </li>
  )
}

export function BoardTableView({ table }: { table: BoardTable }) {
  return (
    <ol aria-label={`Papan ${table.title}`} className="grid gap-1.5 sm:gap-2">
      {table.rows.map((row) => <Row key={`${row.number}-${row.result?.score}`} row={row} />)}
    </ol>
  )
}
