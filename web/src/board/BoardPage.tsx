import { useEffect, useRef, useState } from 'react'
import { day } from '../base/format.ts'
import { Icon } from '../base/icons.tsx'
import { Button, Checkbox, Empty } from '../base/ui.tsx'
import { BoardTableView } from './BoardTableView.tsx'
import { useBoard, type Link } from './useBoard.ts'

const LINKS: Record<Link, [label: string, tone: string]> = {
  live: ['Langsung', 'bg-good'],
  polling: ['Dimuat ulang tiap 10 detik', 'bg-brand'],
  lost: ['Koneksi terputus, mencoba lagi', 'bg-danger'],
}

const ROTATE = 12_000

export function BoardPage({ id }: { id: number }) {
  const { board, link, missing } = useBoard(id)
  const [chosen, setChosen] = useState<string | null>(null)
  const [rotating, setRotating] = useState(false)
  const screen = useRef<HTMLDivElement>(null)

  const tables = board ? [...(board.overall ? [board.overall] : []), ...board.categories] : []
  const at = Math.max(tables.findIndex(({ title }) => title === chosen), 0)
  const table = tables[at]
  const following = tables[(at + 1) % tables.length]?.title ?? null
  useEffect(() => {
    if (!rotating) return
    const timer = setTimeout(() => setChosen(following), ROTATE)
    return () => clearTimeout(timer)
  }, [rotating, following])

  if (missing) return <Empty>Papan skor ini tidak ada, atau lombanya belum dimulai.</Empty>
  if (!board || !table) return <p role="status" className="py-10 text-center text-muted">Membuka papan skor…</p>
  const announced = table.rows.filter(({ result }) => result).length
  const [label, tone] = LINKS[link]

  return (
    <div ref={screen} className="malam flex-1 overflow-auto bg-ink text-text">
      <div className="mx-auto grid max-w-7xl gap-4 px-3 py-4 sm:px-6 sm:py-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <p className="text-sm text-muted sm:text-lg">{[board.event.place, day(board.event.held_on)].filter(Boolean).join(' · ')}</p>
            <h1 className="text-3xl leading-none break-words sm:text-6xl">{board.event.name}</h1>
          </div>
          <p role="status" className="flex items-center gap-2 text-sm sm:text-base">
            <span aria-hidden="true" className={`size-3 ${tone}`} />{label}
          </p>
        </div>
        <nav aria-label="Bagian papan" className="flex flex-wrap gap-2">
          {tables.map(({ title }) => (
            <button
              key={title}
              type="button"
              aria-pressed={title === table.title}
              onClick={() => setChosen(title)}
              className="min-h-11 cursor-pointer border-2 border-line bg-panel px-4 font-papan text-lg font-bold uppercase hover:border-brand aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-on-brand"
            >
              {title}
            </button>
          ))}
        </nav>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6">
          <h2 className="text-2xl text-brand sm:text-4xl">{table.title}</h2>
          <p className="text-sm text-muted sm:text-lg">
            {announced < table.rows.length ? `Peringkat sementara: ${announced} dari ${table.rows.length} peserta sudah diumumkan` : board.event.status === 'sealed' ? 'Hasil sudah disahkan' : 'Semua peserta sudah diumumkan'}
          </p>
        </div>
        <BoardTableView table={table} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted">
          <Checkbox label="Ganti bagian otomatis tiap 12 detik" checked={rotating} onChange={(event) => setRotating(event.target.checked)} />
          <Button variant="quiet" onClick={() => document.fullscreenElement ? document.exitFullscreen() : screen.current?.requestFullscreen()}>
            <Icon name="full" />Layar penuh
          </Button>
        </div>
      </div>
    </div>
  )
}
