import { useCallback, useEffect, useRef, useState } from 'react'

/** Halaman yang sedang dibuka, disimpan di alamat (#/lomba/3/rekap) supaya tombol kembali berfungsi. */
export function useRoute(): string[] {
  const [route, setRoute] = useState(() => location.hash.slice(2))
  useEffect(() => {
    const update = () => setRoute(location.hash.slice(2))
    addEventListener('hashchange', update)
    return () => removeEventListener('hashchange', update)
  }, [])
  return route.split('/')
}

export interface Loaded<T> {
  data: T | null
  error: string
  reload: () => Promise<void>
}

/** Ambil data saat `load` berubah. Jawaban yang datang terlambat dari permintaan lama diabaikan. */
export function useData<T>(load: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ data: T | null; error: string }>({ data: null, error: '' })
  const latest = useRef(0)

  const reload = useCallback(async () => {
    const turn = ++latest.current
    const next = await load().then(
      (data) => ({ data, error: '' }),
      (error: Error) => ({ data: null, error: error.message }),
    )
    if (turn === latest.current) setState(next)
  }, [load])

  useEffect(() => {
    void reload()
    return () => void latest.current++
  }, [reload])

  return { ...state, reload }
}

/** Panggil `action` secara berkala selama halamannya terlihat. */
export function useRepeat(action: () => unknown, seconds: number): void {
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === 'visible' && action(), seconds * 1000)
    return () => clearInterval(timer)
  }, [action, seconds])
}

/** Jalankan tindakan sambil mencatat kesalahan dan mencegah klik ganda. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = useCallback(async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true)
    setError('')
    try {
      await action()
      return true
    } catch (reason) {
      setError((reason as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }, [])
  return { busy, error, run }
}
