import { useEffect, useState, type ReactNode } from 'react'
import type { User } from '../../../shared/base.ts'
import { ROLES } from './format.ts'
import { Icon } from './icons.tsx'
import { useTheme } from './theme.ts'
import { Button, Modal } from './ui.tsx'

export interface Page {
  route: string
  label: string
}

interface Props {
  brand: ReactNode
  pages: Page[]
  /** Null bila yang membuka adalah penonton. */
  user: User | null
  route: string
  onLogout: () => void
  children: ReactNode
}

/** Kerangka halaman: bilah atas seperti kepala papan skor. Di layar sempit, menunya menjadi jendela. */
export function Shell({ brand, pages, user, route, onLogout, children }: Props) {
  const [open, setOpen] = useState(false)
  const [light, toggleTheme] = useTheme()
  const key = location.hash
  useEffect(() => setOpen(false), [key])

  const links = pages.map((page) => (
    <a
      key={page.route}
      href={`#/${page.route}`}
      aria-current={route === page.route ? 'page' : undefined}
      className="flex min-h-11 items-center border-b-4 border-transparent px-3 font-papan font-bold uppercase tracking-wide text-muted hover:text-text aria-[current]:border-brand aria-[current]:text-text"
    >
      {page.label}
    </a>
  ))
  const account = (
    <>
      <Button variant="plain" aria-label={light ? 'Pakai tema gelap' : 'Pakai tema terang'} onClick={toggleTheme}>
        <Icon name={light ? 'moon' : 'sun'} />
      </Button>
      {user && (
        <>
          <span className="min-w-0 truncate text-sm" title={user.username}>{user.name} <span className="text-muted">· {ROLES[user.role]}</span></span>
          <Button variant="plain" onClick={onLogout}>Keluar</Button>
        </>
      )}
    </>
  )

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="malam sticky top-0 z-10 border-b-4 border-brand bg-panel text-text print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-3 py-1.5 sm:px-5">
          <a href="#/" className="flex min-w-0 items-center gap-2.5">{brand}</a>
          <nav aria-label="Menu utama" className="hidden flex-wrap lg:flex">{links}</nav>
          <div className="hidden min-w-0 items-center lg:flex">{account}</div>
          <Button variant="quiet" className="lg:hidden" aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="menu" />Menu</Button>
        </div>
      </header>
      {open && (
        <Modal title="Menu" onClose={() => setOpen(false)} className="malam my-0 mr-0 ml-auto h-dvh max-h-dvh w-[min(20rem,88vw)]">
          <div className="grid gap-3 p-4">
            <nav aria-label="Menu utama" className="grid">{links}</nav>
            <div className="flex flex-wrap items-center border-t border-line pt-2">{account}</div>
          </div>
        </Modal>
      )}
      <main className="flex min-w-0 flex-1 flex-col">{children}</main>
    </div>
  )
}

/** Halaman biasa dengan judul. */
export function PageBody({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-5 *:min-w-0 px-3 py-6 sm:px-5 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 text-3xl break-words">{title}</h1>
        {action}
      </div>
      {children}
    </div>
  )
}
