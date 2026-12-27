import { useCallback, useState } from 'react'
import type { Deduction, DeductionKind } from '../../../shared/api.ts'
import { dateTime } from '../base/format.ts'
import { useAction, useData } from '../base/hooks.ts'
import { AskReason, Button, Card, Empty, Input, Notice, Select } from '../base/ui.tsx'
import { api, KINDS, lot } from '../lib.ts'
import type { EventProps } from './EventPage.tsx'

export function DeductionPage({ event }: EventProps) {
  const { data, error, reload } = useData(useCallback(() => api.deductions(event.id), [event.id]))
  const [cancelling, setCancelling] = useState<Deduction | null>(null)
  const { busy, error: failure, run } = useAction()
  const participant = (id: number) => event.participants.find((item) => item.id === id)!
  const open = event.status === 'open'

  return (
    <>
      {!open && <p className="text-sm text-muted">Pengurangan hanya bisa dicatat selama penilaian berjalan.</p>}
      {open && (
        <Card title="Catat pelanggaran">
          <form
            className="grid items-end gap-3 sm:grid-cols-4"
            onSubmit={async (submitted) => {
              submitted.preventDefault()
              const form = submitted.currentTarget
              const values = new FormData(form)
              const number = (name: string) => Number(values.get(name))
              const input = { category: number('category'), kind: values.get('kind') as DeductionKind, points: number('points'), reason: String(values.get('reason')) }
              if (await run(() => api.deduct(number('participant'), input))) form.reset()
              await reload()
            }}
          >
            <div className="sm:col-span-2">
              <Select label="Peserta" name="participant" required>
                {event.participants.filter(({ absent }) => !absent).map(({ id, number, name }) => <option key={id} value={id}>{lot(number)} {name}</option>)}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Select label="Kategori" name="category" required>
                {event.categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </Select>
            </div>
            <Select label="Pelanggaran" name="kind">
              {Object.entries(KINDS).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
            </Select>
            <Input label="Dikurangi" name="points" type="number" inputMode="numeric" min={1} max={1000} required />
            <div className="sm:col-span-2"><Input label="Alasan" name="reason" minLength={5} maxLength={200} placeholder="Lewat batas waktu 12 detik" required /></div>
            <Button type="submit" className="justify-self-start" disabled={busy}>Kurangi nilai</Button>
          </form>
          {!cancelling && <Notice>{failure}</Notice>}
        </Card>
      )}
      <Card title="Pengurangan">
        <Notice>{error}</Notice>
        {data?.length === 0 && <Empty>Belum ada pengurangan.</Empty>}
        <ul className="divide-y divide-line">
          {data?.map((item) => {
            const { number, name } = participant(item.participant_id)
            return (
              <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                <span className="angka w-14 text-3xl text-danger">−{item.points}</span>
                <span className="min-w-52 flex-1 break-words">
                  <b>{lot(number)} {name}</b> · {event.categories.find(({ id }) => id === item.category_id)!.name}
                  <span className="block text-sm text-muted">{KINDS[item.kind]}: {item.reason} · {item.created_by}, {dateTime(item.created_at)}</span>
                </span>
                {open && <Button variant="plain" aria-label={`Batalkan pengurangan ${item.points} untuk ${name}`} onClick={() => setCancelling(item)}>Batalkan</Button>}
              </li>
            )
          })}
        </ul>
      </Card>
      {cancelling && (
        <AskReason
          title="Batalkan pengurangan?"
          action="Batalkan pengurangan"
          busy={busy}
          error={failure}
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (await run(() => api.cancelDeduction(cancelling.id, reason))) setCancelling(null)
            await reload()
          }}
        />
      )}
    </>
  )
}
