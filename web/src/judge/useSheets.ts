import { useEffect, useSyncExternalStore } from 'react'
import { api } from '../lib.ts'
import { JudgeSheets } from './sheets.ts'

let current: { user: number; sheets: JudgeSheets } | undefined

/** Satu keadaan untuk seluruh tab, dibuat saat juri masuk. Keluar memuat ulang halaman, jadi tidak pernah tertukar orang. */
export function sheetsOf(user: number): JudgeSheets {
  if (current?.user !== user) current = { user, sheets: new JudgeSheets(user, localStorage, api) }
  return current.sheets
}

export const useSheets = (user: number) => {
  const sheets = sheetsOf(user)
  return useSyncExternalStore(sheets.subscribe, () => sheets.state)
}

/** Coba kirim ulang saat koneksi kembali, dan baca keadaan terbaru secara berkala, misalnya bila panitia membuka kunci. */
export function useSync(user: number): void {
  useEffect(() => {
    const sheets = sheetsOf(user)
    const sync = () => void sheets.sync()
    sync()
    addEventListener('online', sync)
    const timer = setInterval(sync, 8_000)
    return () => {
      removeEventListener('online', sync)
      clearInterval(timer)
    }
  }, [user])
}
