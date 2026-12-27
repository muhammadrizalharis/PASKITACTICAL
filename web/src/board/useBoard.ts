import { useEffect, useState } from 'react'
import type { Board, BoardEvent } from '../../../shared/api.ts'
import type { ApiError } from '../base/api.ts'
import { api } from '../lib.ts'

/** `live`: pengumuman langsung tampil. `polling`: dimuat ulang berkala. `lost`: server tidak terjangkau. */
export type Link = 'live' | 'polling' | 'lost'

const RETRY = 10_000

/** Papan skor yang memperbarui diri. Bila sambungan langsung ditolak, misalnya penuh, papannya dimuat ulang berkala. */
export function useBoard(id: number): { board: Board | null; link: Link; missing: boolean } {
  const [board, setBoard] = useState<Board | null>(null)
  const [link, setLink] = useState<Link>('live')
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let source: EventSource
    let timer: ReturnType<typeof setTimeout> | undefined
    let left = false

    function show(next: Board, by: Link) {
      if (left) return
      setBoard(next)
      setLink(by)
      setMissing(false)
    }

    function connect() {
      source = new EventSource(`/api/board/${id}/live`)
      source.onmessage = ({ data }) => {
        const event = JSON.parse(data) as BoardEvent
        if (event.type === 'board') show(event.board, 'live')
      }
      source.onerror = () => {
        // Selain CLOSED, peramban sudah mencoba menyambung lagi sendiri.
        if (source.readyState !== EventSource.CLOSED) return setLink('lost')
        timer = setTimeout(connect, RETRY)
        api.board(id).then(
          (next) => show(next, 'polling'),
          (error: ApiError) => !left && (error.status === 404 ? setMissing(true) : setLink('lost')),
        )
      }
    }

    connect()
    return () => {
      left = true
      source.close()
      clearTimeout(timer)
    }
  }, [id])

  return { board, link, missing }
}
