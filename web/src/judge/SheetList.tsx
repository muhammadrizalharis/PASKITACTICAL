import type { ReactNode } from 'react'
import type { JudgeEvent } from '../../../shared/api.ts'
import type { User } from '../../../shared/base.ts'
import { PageBody } from '../base/Shell.tsx'
import { Card, Empty } from '../base/ui.tsx'
import { lot } from '../lib.ts'
import { Connection } from './Connection.tsx'
import { sheetState, type SheetState } from './sheets.ts'
import { useSheets } from './useSheets.ts'

const STATES: Record<SheetState, [label: string, tone: string]> = {
  empty: ['Belum dinilai', 'text-muted'],
  partial: ['Belum lengkap', 'text-danger'],
  ready: ['Siap diserahkan', 'text-accent'],
  submitted: ['Diserahkan', 'text-good'],
}

function EventCard({ event, children }: { event: JudgeEvent; children: ReactNode }) {
  return (
    <Card title={event.event.name}>
      <p className="text-sm text-muted">Tugas Anda: {event.aspects.map(({ name }) => name).join(', ')}.</p>
      <ul className="grid gap-2 sm:grid-cols-2">{children}</ul>
    </Card>
  )
}

export function SheetList({ user }: { user: User }) {
  const sheets = useSheets(user.id)
  return (
    <PageBody title="Lembar nilai">
      <Connection sheets={sheets} />
      {sheets.events?.length === 0 && <Empty>Belum ada lomba yang bisa dinilai. Halaman ini memeriksa sendiri tiap beberapa detik.</Empty>}
      {sheets.events?.map((event) => (
        <EventCard key={event.event.id} event={event}>
          {event.participants.map((participant) => {
            const [label, tone] = STATES[sheetState(sheets, event, participant)]
            return (
              <li key={participant.id}>
                <a href={`#/nilai/${participant.id}`} className="flex min-h-16 items-center gap-3 border-2 border-line bg-ink px-3 py-2 hover:border-brand">
                  <span className="angka w-12 shrink-0 text-center text-4xl">{lot(participant.number)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block leading-tight font-medium break-words">{participant.name}</span>
                    <span className={`text-sm font-medium ${tone}`}>{label}</span>
                  </span>
                </a>
              </li>
            )
          })}
        </EventCard>
      ))}
    </PageBody>
  )
}
