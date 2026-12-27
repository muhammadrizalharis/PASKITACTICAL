/**
 * Antrean nilai di HP juri. Setiap ketukan disimpan dulu di peramban, baru dikirim. Bila jawabannya tidak
 * sampai, kiriman yang sama diulang dengan kunci yang sama, sehingga server tahu itu bukan nilai baru.
 */
import type { ApiError } from '../base/api.ts'
import type { ScoreInput } from '../lib.ts'

export interface Entry extends ScoreInput {
  /** Penentu urutan kirim. */
  at: number
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

/** crypto.randomUUID tidak ada di alamat http biasa, padahal lomba sering memakai jaringan lokal. */
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')

/** Ditolak karena isinya, bukan karena jaringan atau sesi. Mengirim ulang tidak akan menolong. */
const isFinal = ({ status }: ApiError) => status >= 400 && status < 500 && ![401, 408, 429].includes(status)

export class ScoreQueue {
  readonly #prefix: string
  readonly #store: Store
  readonly #send: (entry: ScoreInput) => Promise<unknown>
  #sending: Promise<void> | null = null

  constructor(user: number, store: Store, send: (entry: ScoreInput) => Promise<unknown>) {
    this.#prefix = `nilai:${user}:`
    this.#store = store
    this.#send = send
  }

  /**
   * Dari yang paling lama. Selalu dibaca ulang, dan tiap nilai punya tempat sendiri, supaya dua tab
   * milik juri yang sama tidak saling menimpa.
   */
  get entries(): Entry[] {
    return Array.from({ length: this.#store.length }, (_, i) => this.#store.key(i)!)
      .filter((name) => name.startsWith(this.#prefix))
      .map((name) => JSON.parse(this.#store.getItem(name)!) as Entry)
      .sort((a, b) => a.at - b.at)
  }

  add(participant: number, aspect: number, value: number): void {
    const last = this.entries.at(-1)?.at ?? 0
    const entry: Entry = { key: newKey(), participant, aspect, value, at: Math.max(Date.now(), last + 1) }
    this.#store.setItem(this.#prefix + entry.key, JSON.stringify(entry))
  }

  #remove({ key }: Entry): void {
    this.#store.removeItem(this.#prefix + key)
  }

  /**
   * Kirim satu per satu menurut urutan, dan berhenti pada gangguan pertama. Hasilnya gangguan itu, atau null.
   * `onSettled` dipanggil untuk tiap nilai yang sudah pasti: diterima, atau ditolak dengan alasannya.
   */
  async flush(onSettled: (entry: Entry, refused?: ApiError) => void): Promise<ApiError | null> {
    let trouble: ApiError | null = null
    // Hanya satu pengiriman berjalan. Yang datang belakangan menunggu giliran, lalu mengirim sisanya.
    while (this.#sending) await this.#sending
    this.#sending = (async () => {
      for (let entry; !trouble && (entry = this.entries[0]); ) {
        try {
          await this.#send({ key: entry.key, participant: entry.participant, aspect: entry.aspect, value: entry.value })
          this.#remove(entry)
          onSettled(entry)
        } catch (error) {
          if (isFinal(error as ApiError)) {
            this.#remove(entry)
            onSettled(entry, error as ApiError)
          } else trouble = error as ApiError
        }
      }
    })()
    await this.#sending
    this.#sending = null
    return trouble
  }
}
