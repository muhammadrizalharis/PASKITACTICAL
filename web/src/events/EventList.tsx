import type { User } from '../../../shared/base.ts'
import { day } from '../base/format.ts'
import { useData } from '../base/hooks.ts'
import { PageBody } from '../base/Shell.tsx'
import { Card, Empty, Notice } from '../base/ui.tsx'
import { api, STATUSES } from '../lib.ts'
import { EventForm } from './EventForm.tsx'
import { StatusBadge } from './StatusBadge.tsx'

export function EventList({ user }: { user: User }) {
  const { data, error } = useData(api.events)
  return (
    <PageBody title="Lomba">
      <Notice>{error}</Notice>
      {data?.length === 0 && <Empty>Belum ada lomba.</Empty>}
      <ul className="grid gap-2">
        {data?.map((event) => (
          <li key={event.id}>
            <a href={`#/lomba/${event.id}`} className="flex flex-wrap items-center justify-between gap-3 border-2 border-line bg-panel px-4 py-3 hover:border-brand">
              <span className="min-w-0">
                <span className="block font-papan text-2xl leading-tight font-bold break-words uppercase">{event.name}</span>
                <span className="text-sm text-muted">{[event.place, day(event.held_on)].filter(Boolean).join(' · ')}</span>
              </span>
              <StatusBadge status={event.status}>{STATUSES[event.status]}</StatusBadge>
            </a>
          </li>
        ))}
      </ul>
      {user.role === 'admin' && (
        <Card title="Buat lomba">
          <EventForm action="Buat lomba" onSave={async (input) => { location.hash = `/lomba/${(await api.createEvent(input)).id}/susunan` }} />
        </Card>
      )}
    </PageBody>
  )
}
