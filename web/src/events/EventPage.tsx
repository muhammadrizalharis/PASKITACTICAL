import { useCallback, type ReactNode } from 'react'
import type { EventDetail } from '../../../shared/api.ts'
import type { User } from '../../../shared/base.ts'
import { day } from '../base/format.ts'
import { useData } from '../base/hooks.ts'
import { PageBody } from '../base/Shell.tsx'
import { Notice } from '../base/ui.tsx'
import { api, STATUSES } from '../lib.ts'
import { AnnouncePage } from './AnnouncePage.tsx'
import { CertificatePage } from './CertificatePage.tsx'
import { DeductionPage } from './DeductionPage.tsx'
import { HistoryPage } from './HistoryPage.tsx'
import { ParticipantPage } from './ParticipantPage.tsx'
import { ProgressPage } from './ProgressPage.tsx'
import { RecapPage } from './RecapPage.tsx'
import { SetupPage } from './SetupPage.tsx'
import { StatusBadge } from './StatusBadge.tsx'

export interface EventProps {
  event: EventDetail
  user: User
  /** Baca ulang susunan lomba setelah diubah. */
  reload: () => Promise<void>
}

const TABS: { route: string; label: string; adminOnly?: boolean; page: (props: EventProps) => ReactNode }[] = [
  { route: 'susunan', label: 'Susunan', adminOnly: true, page: SetupPage },
  { route: 'peserta', label: 'Peserta', page: ParticipantPage },
  { route: 'pantauan', label: 'Pantauan', page: ProgressPage },
  { route: 'pengurangan', label: 'Pengurangan', page: DeductionPage },
  { route: 'rekap', label: 'Rekap', adminOnly: true, page: RecapPage },
  { route: 'pengumuman', label: 'Pengumuman', adminOnly: true, page: AnnouncePage },
  { route: 'berita-acara', label: 'Berita acara', adminOnly: true, page: CertificatePage },
  { route: 'riwayat', label: 'Riwayat', adminOnly: true, page: HistoryPage },
]

export function EventPage({ user, id, tab }: { user: User; id: number; tab?: string }) {
  const { data: event, error, reload } = useData(useCallback(() => api.event(id), [id]))
  if (!event) return <PageBody title="Lomba"><Notice>{error}</Notice></PageBody>
  const tabs = TABS.filter(({ adminOnly }) => !adminOnly || user.role === 'admin')
  // Tanpa tab: langsung ke pekerjaan yang cocok dengan tahap lombanya.
  const wanted = tab ?? (event.status === 'open' ? 'pantauan' : tabs[0]!.route)
  const current = tabs.find(({ route }) => route === wanted)
  return (
    <PageBody title={event.name} action={<StatusBadge status={event.status}>{STATUSES[event.status]}</StatusBadge>}>
      <p className="-mt-4 text-muted">{[event.place, day(event.held_on)].filter(Boolean).join(' · ')}</p>
      <nav aria-label="Bagian lomba" className="flex flex-wrap border-b-2 border-line print:hidden">
        {tabs.map(({ route, label }) => (
          <a
            key={route}
            href={`#/lomba/${id}/${route}`}
            aria-current={route === wanted ? 'page' : undefined}
            className="-mb-0.5 flex min-h-11 items-center border-b-4 border-transparent px-3 font-papan font-bold uppercase text-muted hover:text-text aria-[current]:border-brand aria-[current]:text-text"
          >
            {label}
          </a>
        ))}
      </nav>
      {current ? <current.page event={event} user={user} reload={reload} /> : <Notice>Halaman ini tidak ada.</Notice>}
    </PageBody>
  )
}
