import type { ReactNode } from 'react'
import type { EventStatus } from '../../../shared/api.ts'

const TONES: Record<EventStatus, string> = { draft: 'bg-raised text-text', open: 'bg-brand text-on-brand', sealed: 'bg-good text-panel' }

export const StatusBadge = ({ status, children }: { status: EventStatus; children: ReactNode }) => (
  <span className={`angka miring px-5 py-1 uppercase print:hidden ${TONES[status]}`}>{children}</span>
)
