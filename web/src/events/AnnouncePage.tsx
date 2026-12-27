import { useCallback, useState } from 'react'
import type { Category } from '../../../shared/api.ts'
import { dateTime } from '../base/format.ts'
import { useAction, useData } from '../base/hooks.ts'
import { AskReason, Button, Card, Notice } from '../base/ui.tsx'
import { api, lot, points } from '../lib.ts'
import type { EventProps } from './EventPage.tsx'

/** Yang akan ditarik: satu kategori, atau juara umum bila null. */
type Withdrawal = Category | null

export function AnnouncePage({ event }: EventProps) {
  const load = useCallback(async () => {
    const [state, recap] = await Promise.all([api.announcements(event.id), api.recap(event.id)])
    return { state, recap }
  }, [event.id])
  const { data, error, reload } = useData(load)
  const { busy, error: failure, run } = useAction()
  const [withdrawing, setWithdrawing] = useState<Withdrawal>()
  const change = async (action: () => Promise<unknown>) => {
    if (await run(action)) setWithdrawing(undefined)
    await reload()
  }

  if (event.status === 'draft') return <p>Pengumuman bisa dibuat setelah penilaian dimulai.</p>
  if (!data) return <Notice>{error}</Notice>
  const { state, recap } = data
  return (
    <>
      <p className="text-sm text-muted">
        Penonton hanya melihat yang diumumkan dari sini. Yang ditampilkan adalah salinan saat tombolnya ditekan, jadi nilai yang
        berubah sesudahnya harus diumumkan lagi. <a className="text-accent underline underline-offset-4" href={`#/papan/${event.id}`}>Lihat papan skor</a>
      </p>
      {withdrawing === undefined && <Notice>{failure}</Notice>}
      {event.categories.map((category, i) => {
        const cells = new Map(state.cells.filter((cell) => cell.category_id === category.id).map((cell) => [cell.participant_id, cell]))
        const { results } = recap.categories[i]!
        const scores = new Map(results.map((result) => [result.participant_id, result.score]))
        return (
          <Card
            key={category.id}
            title={category.name}
            action={(
              <div className="flex flex-wrap gap-2">
                <Button disabled={busy || !results.length} onClick={() => change(() => api.announce(category.id, null))}>Umumkan semua yang lengkap</Button>
                <Button variant="plain" disabled={busy || !cells.size} onClick={() => setWithdrawing(category)}>Tarik</Button>
              </div>
            )}
          >
            <ul className="divide-y divide-line">
              {event.participants.filter(({ absent }) => !absent).map(({ id, number, name }) => {
                const cell = cells.get(id)
                const score = scores.get(id)
                return (
                  <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                    <span className="angka w-10 text-2xl">{lot(number)}</span>
                    <span className="min-w-36 flex-1 break-words">{name}</span>
                    <span className="text-sm">
                      {cell
                        ? cell.stale
                          ? <b className="text-danger">Di papan {points(cell.score)}, sekarang {score ? points(score) : 'belum lengkap'}</b>
                          : <span className="text-good">Diumumkan: {points(cell.score)}</span>
                        : <span className="text-muted">{score ? `Siap: ${points(score)}` : 'Belum lengkap'}</span>}
                    </span>
                    <Button
                      variant="quiet"
                      disabled={busy || !score || (cell !== undefined && !cell.stale)}
                      aria-label={`Umumkan ${name} di ${category.name}`}
                      onClick={() => change(() => api.announce(category.id, id))}
                    >
                      Umumkan
                    </Button>
                  </li>
                )
              })}
            </ul>
          </Card>
        )
      })}
      <Card title="Juara umum">
        {state.overall
          ? <p className={state.overall.stale ? 'font-bold text-danger' : 'text-good'}>Diumumkan {dateTime(state.overall.at)}{state.overall.stale && '. Hasil sekarang berbeda dari yang tampil di papan.'}</p>
          : <p className="text-sm text-muted">{recap.overall ? 'Semua nilai sudah lengkap.' : 'Menunggu semua nilai lengkap.'}</p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || !recap.overall} onClick={() => change(() => api.announceOverall(event.id))}>{state.overall ? 'Umumkan lagi' : 'Umumkan juara umum'}</Button>
          <Button variant="plain" disabled={busy || !state.overall} onClick={() => setWithdrawing(null)}>Tarik</Button>
        </div>
      </Card>
      {withdrawing !== undefined && (
        <AskReason
          title={`Tarik ${withdrawing ? withdrawing.name : 'juara umum'} dari papan?`}
          action="Tarik pengumuman"
          busy={busy}
          error={failure}
          onClose={() => setWithdrawing(undefined)}
          onConfirm={(reason) => change(() => withdrawing ? api.withdraw(withdrawing.id, null, reason) : api.withdrawOverall(event.id, reason))}
        >
          Nilainya langsung hilang dari layar penonton.
        </AskReason>
      )}
    </>
  )
}
