import { useEffect, useState, type ReactNode } from 'react'
import type { Role, User } from '../../shared/base.ts'
import { Account } from './base/Account.tsx'
import { ApiError, baseApi } from './base/api.ts'
import { Audit } from './base/Audit.tsx'
import { useRoute } from './base/hooks.ts'
import { Login } from './base/Login.tsx'
import { PageBody, Shell, type Page } from './base/Shell.tsx'
import { Card, Confirm, Notice } from './base/ui.tsx'
import { Users } from './base/Users.tsx'
import { BoardList } from './board/BoardList.tsx'
import { BoardPage } from './board/BoardPage.tsx'
import { EventList } from './events/EventList.tsx'
import { EventPage } from './events/EventPage.tsx'
import { SheetList } from './judge/SheetList.tsx'
import { SheetPage } from './judge/SheetPage.tsx'
import { sheetsOf, useSync } from './judge/useSheets.ts'
import { Help } from './pages/Help.tsx'
import { VerifyPage } from './pages/VerifyPage.tsx'

const SCORES: Page = { route: '', label: 'Papan skor' }
const CHECK: Page = { route: 'periksa', label: 'Periksa' }
const HELP: Page = { route: 'bantuan', label: 'Bantuan' }
const ACCOUNT: Page = { route: 'akun', label: 'Akun' }
const EVENTS: Page = { route: 'lomba', label: 'Lomba' }

const PAGES: Record<Role | 'guest', Page[]> = {
  guest: [SCORES, CHECK, HELP, { route: 'masuk', label: 'Masuk' }],
  judge: [{ route: 'nilai', label: 'Lembar nilai' }, SCORES, HELP, ACCOUNT],
  operator: [EVENTS, SCORES, CHECK, HELP, ACCOUNT],
  admin: [EVENTS, { route: 'pengguna', label: 'Pengguna' }, SCORES, CHECK, HELP, ACCOUNT],
}
const HOME: Record<Role, string> = { judge: '/nilai', operator: '/lomba', admin: '/lomba' }

const BRAND = (
  <>
    <img src="/logo.png" alt="" width={56} height={40} className="h-10 w-14 bg-white object-contain p-0.5" />
    <span className="font-papan text-xl font-bold tracking-wider uppercase sm:text-2xl">Paski<span className="text-brand">tactical</span></span>
  </>
)

/** Mengirim nilai yang tertunda selama juri masuk, di halaman mana pun ia berada. */
function JudgeSync({ user }: { user: User }) {
  useSync(user.id)
  return null
}

export default function App() {
  const [route = '', item, part] = useRoute()
  // undefined: masih diperiksa; null: penonton
  const [user, setUser] = useState<User | null>()
  const [error, setError] = useState('')
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    baseApi.me().then(setUser, (reason: ApiError) => (reason.status === 401 ? setUser(null) : setError(reason.message)))
  }, [])

  function signedIn(next: User) {
    location.hash = HOME[next.role]
    setUser(next)
  }

  /** Muat ulang halamannya, supaya tidak ada data orang sebelumnya yang tertinggal di memori. */
  async function leave() {
    await baseApi.logout().catch(() => undefined)
    location.hash = '/'
    location.reload()
  }

  const unsent = (user: User) => (user.role === 'judge' ? sheetsOf(user.id).state.pending.length : 0)

  if (error) return <div className="mx-auto max-w-md p-6"><Notice>{error}</Notice></div>
  if (user === undefined) return null

  const id = Number(item) > 0 ? Number(item) : null
  function page(): ReactNode {
    switch (route) {
      case '': return <BoardList />
      case 'papan': if (id) return <BoardPage key={id} id={id} />; break
      case 'periksa': return <VerifyPage key={item} digest={item} />
      case 'bantuan': return <Help />
    }
    // Halaman lain butuh masuk. Yang sesinya habis juga masuk lagi dari sini, tanpa kehilangan nilai di HP-nya.
    if (!user || route === 'masuk' || route === 'aktifkan') {
      return <Login key={route} activating={route === 'aktifkan'} username={item} onSignedIn={signedIn} />
    }
    if (route === 'akun') return <Account user={user} />
    if (route === 'nilai' && user.role === 'judge') return id ? <SheetPage user={user} id={id} /> : <SheetList user={user} />
    if (route === 'lomba' && user.role !== 'judge') return id ? <EventPage key={id} user={user} id={id} tab={part} /> : <EventList user={user} />
    if (route === 'pengguna' && user.role === 'admin') {
      return <PageBody title="Pengguna"><Users me={user} /><Card title="Catatan audit akun"><Audit /></Card></PageBody>
    }
    return <PageBody title="Tidak ditemukan"><Notice>Halaman ini tidak ada, atau bukan untuk akun Anda.</Notice></PageBody>
  }

  return (
    <Shell
      brand={BRAND}
      pages={PAGES[user?.role ?? 'guest']}
      user={user}
      route={route === 'papan' ? '' : route}
      onLogout={() => (user && unsent(user) ? setLeaving(true) : void leave())}
    >
      {user?.role === 'judge' && <JudgeSync user={user} />}
      {page()}
      {leaving && user && (
        <Confirm title="Masih ada nilai yang belum terkirim" action="Keluar saja" onClose={() => setLeaving(false)} onConfirm={leave}>
          {unsent(user)} nilai masih menunggu koneksi. Nilai itu tetap tersimpan di HP ini dan terkirim setelah Anda masuk lagi di sini.
        </Confirm>
      )}
    </Shell>
  )
}
