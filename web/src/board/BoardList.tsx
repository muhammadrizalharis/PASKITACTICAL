import type { EventSummary } from '../../../shared/api.ts'
import { day } from '../base/format.ts'
import { useData } from '../base/hooks.ts'
import { Notice } from '../base/ui.tsx'
import { api } from '../lib.ts'

export function BoardList() {
  const { data, error } = useData<EventSummary[]>(api.boards)
  return (
    <div className="malam flex-1 bg-ink text-text">
      <div className="mx-auto grid max-w-5xl gap-6 px-3 py-8 sm:px-6">
        <div className="grid gap-2">
          <h1 className="text-5xl leading-none sm:text-7xl">Papan <span className="text-brand">skor</span></h1>
          <p className="text-muted sm:text-lg">Nilai tampil di sini begitu diumumkan panitia. Tidak perlu memuat ulang halaman.</p>
        </div>
        <Notice>{error}</Notice>
        {data?.length === 0 && <p className="border-l-8 border-line bg-panel p-5 text-muted">Belum ada lomba yang berjalan.</p>}
        <ul className="grid gap-2">
          {data?.map((event) => (
            <li key={event.id}>
              <a href={`#/papan/${event.id}`} className="flex flex-wrap items-center justify-between gap-3 border-l-8 border-brand bg-panel px-4 py-4 hover:bg-raised">
                <span className="min-w-0">
                  <span className="block font-papan text-2xl leading-tight font-bold break-words uppercase sm:text-4xl">{event.name}</span>
                  <span className="text-muted">{[event.place, day(event.held_on)].filter(Boolean).join(' · ')}</span>
                </span>
                <span className={`angka miring px-5 py-1 uppercase ${event.status === 'open' ? 'bg-brand text-on-brand' : 'bg-raised'}`}>
                  {event.status === 'open' ? 'Berlangsung' : 'Selesai'}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
