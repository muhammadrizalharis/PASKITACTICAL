import { useEffect, useState } from 'react'
import type { HistoryEntry } from '../../../shared/api.ts'
import { dateTime } from '../base/format.ts'
import { useAction } from '../base/hooks.ts'
import { Button, Card, Empty, Notice, Select } from '../base/ui.tsx'
import { api, lot } from '../lib.ts'
import type { EventProps } from './EventPage.tsx'

/** Banyaknya baris yang dikirim server sekali ambil. */
const PAGE = 100

function Entries({ event, participant }: { event: number; participant: number | null }) {
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [more, setMore] = useState(false)
  const { busy, error, run } = useAction()
  const load = (shown: HistoryEntry[]) => run(async () => {
    const next = await api.history(event, participant, shown.at(-1)?.id)
    setEntries([...shown, ...next])
    setMore(next.length === PAGE)
  })
  useEffect(() => void load([]), [event, participant])

  return (
    <>
      <Notice>{error}</Notice>
      {!busy && !error && !entries.length && <Empty>Belum ada riwayat.</Empty>}
      <ol className="divide-y divide-line text-sm">
        {entries.map(({ id, at, actor, action, subject, detail }) => (
          <li key={id} className="grid gap-x-4 py-2 sm:grid-cols-[11rem_1fr]">
            <span className="text-muted">{dateTime(at)}</span>
            <span className="min-w-0 break-words"><b>{actor}</b> {action}{subject && ` · ${subject}`}{detail && <span className="text-muted"> · {detail}</span>}</span>
          </li>
        ))}
      </ol>
      {more && <Button variant="quiet" className="justify-self-start" disabled={busy} onClick={() => load(entries)}>Muat yang lebih lama</Button>}
    </>
  )
}

export function HistoryPage({ event }: EventProps) {
  const [participant, setParticipant] = useState<number | null>(null)
  return (
    <Card title="Riwayat">
      <Select label="Tampilkan" value={participant ?? ''} onChange={(change) => setParticipant(Number(change.target.value) || null)}>
        <option value="">Semua perubahan</option>
        {event.participants.map(({ id, number, name }) => <option key={id} value={id}>{lot(number)} {name}</option>)}
      </Select>
      <Entries key={participant} event={event.id} participant={participant} />
    </Card>
  )
}
