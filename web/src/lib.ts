/** Jalur API lomba, dan cara menulis nilainya. */
import type {
  AnnouncementState, Aspect, Board, Category, Certificate, CertificateSummary, Deduction, DeductionKind, EventDetail, EventStatus,
  EventSummary, HistoryEntry, JudgeEvent, Method, Participant, Progress, Recap, Verification,
} from '../../shared/api.ts'
import { decimal, read } from '../../shared/fraction.ts'
import { request } from './base/api.ts'

export type EventInput = Pick<EventSummary, 'name' | 'place' | 'held_on' | 'method'>
export type AspectInput = Pick<Aspect, 'name' | 'weight' | 'min' | 'max' | 'step'>
export type ParticipantInput = Pick<Participant, 'number' | 'name' | 'origin'>
export interface ScoreInput {
  key: string
  participant: number
  aspect: number
  value: number
}

export const api = {
  boards: () => request<EventSummary[]>('/board'),
  board: (id: number) => request<Board>(`/board/${id}`),
  verify: (digest: string) => request<Verification>(`/verify?digest=${encodeURIComponent(digest)}`),

  sheets: () => request<JudgeEvent[]>('/judge/sheets'),
  score: (entry: ScoreInput) => request('/judge/scores', 'POST', entry),
  submit: (participant: number) => request('/judge/submit', 'POST', { participant }),

  events: () => request<EventSummary[]>('/events'),
  event: (id: number) => request<EventDetail>(`/events/${id}`),
  createEvent: (input: EventInput) => request<EventSummary>('/events', 'POST', input),
  updateEvent: (id: number, input: EventInput) => request(`/events/${id}`, 'PUT', input),
  deleteEvent: (id: number) => request(`/events/${id}`, 'DELETE'),
  openEvent: (id: number) => request(`/events/${id}/open`, 'POST'),
  pauseEvent: (id: number, reason: string) => request(`/events/${id}/pause`, 'POST', { reason }),
  draw: (id: number) => request(`/events/${id}/draw`, 'POST'),

  saveCategory: (event: number, id: number | null, name: string, weight: number) =>
    request<Category>(id ? `/categories/${id}` : `/events/${event}/categories`, id ? 'PUT' : 'POST', { name, weight }),
  deleteCategory: (id: number) => request(`/categories/${id}`, 'DELETE'),
  saveAspect: (category: number, id: number | null, input: AspectInput) =>
    request<Aspect>(id ? `/aspects/${id}` : `/categories/${category}/aspects`, id ? 'PUT' : 'POST', input),
  deleteAspect: (id: number) => request(`/aspects/${id}`, 'DELETE'),
  assign: (aspect: number, judge: number, assigned: boolean) => request(`/aspects/${aspect}/judges/${judge}`, assigned ? 'PUT' : 'DELETE'),

  saveParticipant: (event: number, id: number | null, input: ParticipantInput) =>
    request<Participant>(id ? `/participants/${id}` : `/events/${event}/participants`, id ? 'PUT' : 'POST', input),
  deleteParticipant: (id: number) => request(`/participants/${id}`, 'DELETE'),
  setAbsent: (id: number, absent: boolean, reason: string) => request(`/participants/${id}/absent`, 'PUT', { absent, reason }),

  progress: (event: number) => request<Progress>(`/events/${event}/progress`),
  unlock: (participant: number, judge: number, reason: string) => request(`/participants/${participant}/unlock`, 'POST', { judge, reason }),
  deductions: (event: number) => request<Deduction[]>(`/events/${event}/deductions`),
  deduct: (participant: number, input: { category: number; kind: DeductionKind; points: number; reason: string }) =>
    request<Deduction>(`/participants/${participant}/deductions`, 'POST', input),
  cancelDeduction: (id: number, reason: string) => request(`/deductions/${id}/cancel`, 'POST', { reason }),

  recap: (event: number) => request<Recap>(`/events/${event}/recap`),
  history: (event: number, participant: number | null, before?: number) =>
    request<HistoryEntry[]>(`/events/${event}/history?${new URLSearchParams({
      ...(participant && { participant: String(participant) }), ...(before && { before: String(before) }),
    })}`),
  announcements: (event: number) => request<AnnouncementState>(`/events/${event}/announcements`),
  announce: (category: number, participant: number | null) => request(`/categories/${category}/announce`, 'POST', { participant }),
  withdraw: (category: number, participant: number | null, reason: string) =>
    request(`/categories/${category}/withdraw`, 'POST', { participant, reason }),
  announceOverall: (event: number) => request(`/events/${event}/announce`, 'POST'),
  withdrawOverall: (event: number, reason: string) => request(`/events/${event}/withdraw`, 'POST', { reason }),

  certificates: (event: number) => request<CertificateSummary[]>(`/events/${event}/certificates`),
  certificate: (id: number) => request<Certificate>(`/certificates/${id}`),
  seal: (event: number) => request<Certificate>(`/events/${event}/seal`, 'POST'),
  unseal: (event: number, reason: string) => request(`/events/${event}/unseal`, 'POST', { reason }),
}

/** Tulis pecahan tepat sebagai angka tiga desimal. */
export const points = (exact: string) => decimal(read(exact))
export const lot = (number: number) => String(number).padStart(2, '0')

export const METHODS: Record<Method, string> = {
  mean: 'Rata-rata semua juri',
  trimmed: 'Buang nilai tertinggi dan terendah, lalu rata-rata',
}
export const STATUSES: Record<EventStatus, string> = { draft: 'Persiapan', open: 'Penilaian', sealed: 'Disahkan' }
export const KINDS: Record<DeductionKind, string> = { time: 'Waktu', line: 'Garis', count: 'Jumlah', other: 'Lainnya' }
