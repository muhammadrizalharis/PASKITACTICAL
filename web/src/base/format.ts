import type { Role } from '../../../shared/base.ts'

const timeFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
const dayFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' })

export const dateTime = (at: number) => timeFormat.format(at)
/** Tanggal lomba, YYYY-MM-DD. */
export const day = (date: string) => dayFormat.format(new Date(date))

export const ROLES: Record<Role, string> = { admin: 'Panitia', operator: 'Operator', judge: 'Juri' }
