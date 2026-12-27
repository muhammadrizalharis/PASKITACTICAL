/** Bentuk data lomba. Nilai hasil hitungan dikirim sebagai pecahan tepat, misalnya "250/3". */

/** `mean`: rata-rata semua juri. `trimmed`: satu nilai tertinggi dan satu terendah dibuang dulu. */
export type Method = 'mean' | 'trimmed'
export type EventStatus = 'draft' | 'open' | 'sealed'
export type DeductionKind = 'time' | 'line' | 'count' | 'other'

export interface EventSummary {
  id: number
  name: string
  place: string
  /** Tanggal lomba, YYYY-MM-DD. */
  held_on: string
  method: Method
  status: EventStatus
}

export interface JudgeName {
  id: number
  name: string
  username: string
  active: boolean
}

export interface Aspect {
  id: number
  name: string
  weight: number
  min: number
  max: number
  /** Jarak antarpilihan nilai. */
  step: number
  judges: JudgeName[]
}

export interface Category {
  id: number
  name: string
  /** Bobot untuk juara umum. Nol berarti tidak ikut dihitung. */
  weight: number
  aspects: Aspect[]
}

export interface Participant {
  id: number
  number: number
  name: string
  origin: string
  /** Tidak tampil atau gugur: tidak ikut dihitung. */
  absent: boolean
}

export interface EventDetail extends EventSummary {
  categories: Category[]
  participants: Participant[]
}

export interface Deduction {
  id: number
  participant_id: number
  category_id: number
  kind: DeductionKind
  points: number
  reason: string
  created_at: number
  created_by: string
}

/** Satu juri dan satu peserta. Isi nilainya sengaja tidak ada di sini. */
export interface SheetProgress {
  participant_id: number
  judge_id: number
  filled: number
  submitted: boolean
}

export interface Progress {
  judges: (JudgeName & { aspects: number })[]
  sheets: SheetProgress[]
}

export interface JudgeAspect {
  id: number
  name: string
  category: string
  min: number
  max: number
  step: number
}

/** Semua yang boleh dilihat seorang juri di satu lomba: tugasnya dan nilainya sendiri. */
export interface JudgeEvent {
  event: EventSummary
  aspects: JudgeAspect[]
  participants: Participant[]
  scores: { participant_id: number; aspect_id: number; value: number }[]
  /** Peserta yang lembarnya sudah diserahkan. */
  submitted: number[]
}

export interface JudgeMark {
  judge_id: number
  value: number
  /** Tidak ikut dihitung karena tertinggi atau terendah. */
  dropped: boolean
}

export interface AspectResult {
  aspect_id: number
  marks: JudgeMark[]
  score: string
}

/** Sebab sebuah peserta kalah dari peserta tepat di atasnya walau nilainya sama. */
export type TieBreak = string | null

export interface CategoryResult {
  participant_id: number
  aspects: AspectResult[]
  deduction: string
  score: string
  rank: number
  tied: boolean
  tie_break: TieBreak
}

export interface OverallResult {
  participant_id: number
  deduction: string
  score: string
  rank: number
  tied: boolean
  tie_break: TieBreak
}

export interface CategoryRecap {
  category_id: number
  results: CategoryResult[]
  /** Peserta yang nilainya belum lengkap. */
  incomplete: number[]
}

export interface Recap {
  event: EventDetail
  deductions: Deduction[]
  categories: CategoryRecap[]
  /** Null bila masih ada nilai yang belum lengkap, atau tidak ada kategori berbobot. */
  overall: OverallResult[] | null
}

export interface AnnouncedCell {
  category_id: number
  participant_id: number
  score: string
  /** Hasil sekarang berbeda dari yang diumumkan. */
  stale: boolean
}

export interface AnnouncementState {
  cells: AnnouncedCell[]
  overall: { at: number; stale: boolean } | null
}

export interface BoardRow {
  number: number
  name: string
  origin: string
  /** Null bila nilainya belum diumumkan. */
  result: { rank: number; tied: boolean; score: string; deduction: string; tie_break: TieBreak } | null
}

export interface BoardTable {
  title: string
  rows: BoardRow[]
}

/** Papan skor publik. Hanya disusun dari yang sudah diumumkan. */
export interface Board {
  event: EventSummary
  categories: BoardTable[]
  overall: BoardTable | null
}

export type BoardEvent = { type: 'board'; board: Board } | { type: 'ping' }

export interface HistoryEntry {
  id: number
  at: number
  actor: string
  action: string
  subject: string
  detail: string
}

export interface CertificateSummary {
  id: number
  revision: number
  digest: string
  sealed_at: number
  sealed_by: string
  revoked_at: number | null
  revoke_reason: string | null
}

export interface Certificate extends CertificateSummary {
  document: string
}

/**
 * `valid`: cocok dan masih berlaku. `revoked`: pernah disahkan, lalu dibatalkan panitia.
 * `altered`: disahkan, tetapi data di aplikasi sekarang berbeda. `unknown`: tidak pernah diterbitkan.
 */
export type Verification =
  | { status: 'unknown' }
  | { status: 'valid' | 'revoked' | 'altered'; event: string; held_on: string; revision: number; sealed_at: number; revoked_at: number | null }
