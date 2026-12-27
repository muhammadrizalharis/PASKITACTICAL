import { useState } from 'react'

/** Tema disimpan di peramban. Saat halaman dibuka, public/tema.js memasangnya lebih dulu. */
export function useTheme(): [light: boolean, toggle: () => void] {
  const [light, setLight] = useState(() => document.documentElement.dataset.tema === 'terang')
  return [light, () => {
    const next = light ? 'gelap' : 'terang'
    document.documentElement.dataset.tema = next
    localStorage.setItem('tema', next)
    setLight(!light)
  }]
}
