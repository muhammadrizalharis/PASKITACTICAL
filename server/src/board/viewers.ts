/** Penonton papan skor yang sedang tersambung. Yang dikirim hanya isi papan, dan hanya saat papannya berubah. */
import type { Board, BoardEvent } from '../../../shared/api.ts'

/** Tanda hidup, supaya proksi tidak memutus sambungan yang diam. */
const PING_EVERY = 25_000

interface Viewer {
  event: number
  /** Papan terbaru yang belum dikirim. Yang lebih lama langsung digantikan. */
  next: Board | null
  resume: () => void
}

export class Viewers {
  readonly #limit: number
  readonly #read: (event: number) => Board
  readonly #viewers = new Set<Viewer>()
  #closed = false

  constructor(limit: number, read: (event: number) => Board) {
    this.#limit = limit
    this.#read = read
  }

  get full(): boolean {
    return this.#viewers.size >= this.#limit
  }

  /** Papannya disusun sekali, lalu dibagikan ke semua penonton lomba itu. */
  changed(event: number): void {
    const watching = [...this.#viewers].filter((viewer) => viewer.event === event)
    if (!watching.length) return
    const board = this.#read(event)
    for (const viewer of watching) {
      viewer.next = board
      viewer.resume()
    }
  }

  close(): void {
    this.#closed = true
    for (const { resume } of this.#viewers) resume()
  }

  /** Hasilnya wajib dibaca, karena tempat penonton baru dilepas saat alirannya berakhir. */
  watch(event: number, signal: AbortSignal): AsyncGenerator<BoardEvent> {
    const viewer: Viewer = { event, next: this.#read(event), resume: () => {} }
    const leave = () => viewer.resume()
    this.#viewers.add(viewer)
    signal.addEventListener('abort', leave)
    const release = () => {
      this.#viewers.delete(viewer)
      signal.removeEventListener('abort', leave)
    }
    return this.#stream(viewer, signal, release)
  }

  async *#stream(viewer: Viewer, signal: AbortSignal, release: () => void): AsyncGenerator<BoardEvent> {
    try {
      while (!signal.aborted && !this.#closed) {
        const board = viewer.next
        viewer.next = null
        yield board ? { type: 'board', board } : { type: 'ping' }
        if (viewer.next || signal.aborted || this.#closed) continue
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, PING_EVERY)
          viewer.resume = () => {
            clearTimeout(timer)
            resolve()
          }
        })
      }
    } finally {
      release()
    }
  }
}
