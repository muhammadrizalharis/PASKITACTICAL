import { useCallback, useState, type ReactNode } from 'react'
import type { Verification } from '../../../shared/api.ts'
import { dateTime, day } from '../base/format.ts'
import { useData } from '../base/hooks.ts'
import { PageBody } from '../base/Shell.tsx'
import { Button, Card, Input, Notice } from '../base/ui.tsx'
import { api } from '../lib.ts'

const VERDICTS: Record<Verification['status'], [title: string, tone: string, text: ReactNode]> = {
  valid: ['Cocok dan berlaku', 'border-good text-good', 'Hasil di aplikasi masih persis sama dengan yang disahkan.'],
  revoked: ['Sudah dibatalkan', 'border-danger text-danger', 'Berita acara ini pernah disahkan, lalu dibatalkan panitia. Mintalah berita acara yang terbaru.'],
  altered: ['Data sudah berubah', 'border-danger text-danger', 'Berita acara ini asli, tetapi data di aplikasi sekarang berbeda dari saat disahkan. Pegang yang tertulis di kertas, dan tanyakan ke panitia.'],
  unknown: ['Tidak dikenal', 'border-danger text-danger', 'Aplikasi ini tidak pernah menerbitkan sidik itu. Periksa lagi ketikannya.'],
}

function Verdict({ digest }: { digest: string }) {
  const { data, error } = useData(useCallback(() => api.verify(digest), [digest]))
  if (!data) return <Notice>{error}</Notice>
  const [title, tone, text] = VERDICTS[data.status]
  return (
    <section role="status" className={`grid gap-2 border-l-8 bg-panel p-5 ${tone}`}>
      <h2 className="text-3xl">{title}</h2>
      <p className="text-text">{text}</p>
      {data.status !== 'unknown' && (
        <p className="text-sm text-muted">
          {data.event}, {day(data.held_on)}. Berita acara ke-{data.revision}, disahkan {dateTime(data.sealed_at)}
          {data.revoked_at && `, dibatalkan ${dateTime(data.revoked_at)}`}.
        </p>
      )}
    </section>
  )
}

/** Hitung sidik berkas di peramban. Berkasnya tidak dikirim ke mana pun. */
async function digestOf(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function VerifyPage({ digest = '' }: { digest?: string }) {
  const [typed, setTyped] = useState(digest)
  const go = (value: string) => {
    setTyped(value)
    location.hash = `/periksa/${value.replace(/\s/g, '').toLowerCase()}`
  }
  return (
    <PageBody title="Periksa berita acara">
      <Card>
        <p className="text-sm text-muted">Setiap berita acara punya sidik SHA-256. Ketik sidik di kertas untuk mengetahui apakah hasilnya masih sama dengan yang disahkan.</p>
        <form className="grid items-end gap-3 sm:grid-cols-[1fr_auto]" onSubmit={(event) => { event.preventDefault(); go(typed) }}>
          <Input label="Sidik SHA-256 (64 huruf dan angka)" value={typed} onChange={(event) => setTyped(event.target.value)} autoCapitalize="none" spellCheck={false} required />
          <Button type="submit">Periksa</Button>
        </form>
        {/* Peramban hanya menyediakan penghitung sidik di https dan localhost. */}
        {isSecureContext && (
          <Input
            label="Atau pilih berkas teks berita acara. Berkasnya tidak dikirim ke server."
            type="file"
            accept=".txt,text/plain"
            onChange={async (event) => event.target.files?.[0] && go(await digestOf(event.target.files[0]))}
          />
        )}
      </Card>
      {digest && <Verdict digest={digest} />}
    </PageBody>
  )
}
