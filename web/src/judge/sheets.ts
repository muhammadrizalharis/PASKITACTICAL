/** Keadaan lembar nilai seorang juri, disimpan di luar komponen supaya pengiriman jalan terus saat halaman berganti. */
import type { JudgeEvent, Participant } from '../../../shared/api.ts'
import type { ApiError } from '../base/api.ts'
import type { ScoreInput } from '../lib.ts'
import { ScoreQueue, type Entry } from './queue.ts'

interface Server {
  sheets(): Promise<JudgeEvent[]>
  score(entry: ScoreInput): Promise<unknown>
  submit(participant: number): Promise<unknown>
}

export interface Sheets {
  /** Null sebelum pertama kali terbaca. */
  events: JudgeEvent[] | null
  /** Nilai yang belum sampai ke server. */
  pending: Entry[]
  /** Gangguan terakhir saat menghubungi server. */
  trouble: ApiError | null
  /** Nilai yang ditolak server dan sudah dibuang dari antrean. */
  refused: string | null
}

export class JudgeSheets {
  readonly #server: Server
  readonly #queue: ScoreQueue
  readonly #listeners = new Set<() => void>()
  /** Naik setiap ada nilai yang berubah, untuk mengenali jawaban server yang sudah ketinggalan. */
  #edits = 0
  state: Sheets

  constructor(user: number, store: Storage, server: Server) {
    this.#server = server
    this.#queue = new ScoreQueue(user, store, (entry) => server.score(entry))
    this.state = { events: null, pending: this.#queue.entries, trouble: null, refused: null }
  }

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener)
    return () => void this.#listeners.delete(listener)
  }

  #update(change: Partial<Sheets>): void {
    this.state = { ...this.state, ...change }
    for (const listener of this.#listeners) listener()
  }

  /** Baca ulang dari server, kecuali ada nilai yang berubah selama menunggu jawabannya. */
  async #load(): Promise<void> {
    const edits = this.#edits
    try {
      const events = await this.#server.sheets()
      if (edits === this.#edits) this.#update({ events, trouble: null })
    } catch (error) {
      this.#update({ trouble: error as ApiError })
    }
  }

  /** Kirim yang tertunda, lalu baca keadaan terbaru. Aman dipanggil kapan saja. */
  async sync(): Promise<void> {
    const trouble = await this.#flush()
    if (!trouble) await this.#load()
  }

  async #flush(): Promise<ApiError | null> {
    const trouble = await this.#queue.flush((entry, refused) => {
      if (refused) this.#update({ refused: `Nilai ${entry.value} tidak tersimpan. ${refused.message}` })
      else this.#keep(entry)
      this.#update({ pending: this.#queue.entries })
    })
    this.#update({ trouble, pending: this.#queue.entries })
    return trouble
  }

  #keep({ participant, aspect, value }: Entry): void {
    this.#edits++
    this.#update({
      events: this.state.events?.map((event) => event.aspects.some(({ id }) => id === aspect)
        ? {
            ...event,
            scores: [
              ...event.scores.filter((score) => score.participant_id !== participant || score.aspect_id !== aspect),
              { participant_id: participant, aspect_id: aspect, value },
            ],
          }
        : event) ?? null,
    })
  }

  set(participant: number, aspect: number, value: number): void {
    this.#edits++
    this.#queue.add(participant, aspect, value)
    this.#update({ pending: this.#queue.entries, refused: null })
    void this.#flush()
  }

  /** Serahkan lembar setelah semua nilainya pasti sudah di server. */
  async submit(participant: number): Promise<void> {
    const trouble = await this.#flush()
    if (trouble) throw trouble
    await this.#server.submit(participant)
    await this.#load()
  }
}

/** Nilai yang terlihat juri: yang masih di antrean didahulukan dari yang tersimpan. */
export function valueOf({ pending }: Sheets, { scores }: JudgeEvent, participant: number, aspect: number): number | undefined {
  return pending.findLast((entry) => entry.participant === participant && entry.aspect === aspect)?.value
    ?? scores.find((score) => score.participant_id === participant && score.aspect_id === aspect)?.value
}

export type SheetState = 'empty' | 'partial' | 'ready' | 'submitted'

export function sheetState(sheets: Sheets, event: JudgeEvent, { id }: Participant): SheetState {
  if (event.submitted.includes(id)) return 'submitted'
  const filled = event.aspects.filter((aspect) => valueOf(sheets, event, id, aspect.id) !== undefined).length
  return filled === 0 ? 'empty' : filled < event.aspects.length ? 'partial' : 'ready'
}
