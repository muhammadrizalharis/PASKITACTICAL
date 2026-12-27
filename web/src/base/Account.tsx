import { useState, type FormEvent } from 'react'
import type { User } from '../../../shared/base.ts'
import { baseApi } from './api.ts'
import { dateTime, ROLES } from './format.ts'
import { useAction } from './hooks.ts'
import { PageBody } from './Shell.tsx'
import { Button, Card, Input, Notice } from './ui.tsx'

function PasswordForm() {
  const [done, setDone] = useState(false)
  const { busy, error, run } = useAction()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const saved = await run(() => baseApi.changePassword(String(data.get('old')), String(data.get('new'))))
    setDone(saved)
    if (saved) form.reset()
  }

  return (
    <form className="grid max-w-sm gap-3" onSubmit={submit} onChange={() => setDone(false)}>
      <Input label="Kata sandi sekarang" name="old" type="password" autoComplete="current-password" required />
      <Input label="Kata sandi baru (minimal 10 huruf)" name="new" type="password" autoComplete="new-password" minLength={10} required />
      <Notice>{error}</Notice>
      <Notice tone="success">{done && 'Kata sandi diganti. Perangkat lain sudah dikeluarkan.'}</Notice>
      <Button type="submit" className="justify-self-start" disabled={busy}>Ganti kata sandi</Button>
    </form>
  )
}

function OtherSessions() {
  const [closed, setClosed] = useState<number>()
  const { busy, error, run } = useAction()
  return (
    <div className="grid justify-items-start gap-3">
      <p className="text-sm text-muted">Pakai ini bila Anda lupa keluar di komputer lain.</p>
      <Notice>{error}</Notice>
      <Notice tone="success">{closed !== undefined && `${closed} perangkat lain dikeluarkan.`}</Notice>
      <Button variant="quiet" disabled={busy} onClick={() => run(async () => setClosed((await baseApi.logoutOthers()).closed))}>
        Keluarkan perangkat lain
      </Button>
    </div>
  )
}

export function Account({ user }: { user: User }) {
  return (
    <PageBody title="Akun">
      <Card title={user.name}>
        <p className="text-sm text-muted">{user.username} · {ROLES[user.role]} · sejak {dateTime(user.created_at)}</p>
      </Card>
      <Card title="Kata sandi"><PasswordForm /></Card>
      <Card title="Perangkat lain"><OtherSessions /></Card>
    </PageBody>
  )
}
