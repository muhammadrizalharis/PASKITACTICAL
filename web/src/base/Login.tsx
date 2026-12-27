import { useState, type FormEvent } from 'react'
import type { User } from '../../../shared/base.ts'
import { baseApi } from './api.ts'
import { useAction } from './hooks.ts'
import { Button, Card, Input, Notice } from './ui.tsx'

/** Halaman masuk, atau pengaktifan akun dengan kode sekali pakai dari panitia. */
export function Login({ activating, username, onSignedIn }: { activating: boolean; username?: string; onSignedIn: (user: User) => void }) {
  const [code, setCode] = useState('')
  const { busy, error, run } = useAction()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('username')).trim().toLowerCase()
    const password = String(form.get('password'))
    void run(async () => onSignedIn(activating ? await baseApi.activate(name, code.trim(), password) : await baseApi.login(name, password)))
  }

  return (
    <div className="mx-auto grid w-full max-w-md gap-4 px-3 py-10">
      <Card title={activating ? 'Aktifkan akun' : 'Masuk'}>
        {activating && <p className="text-sm text-muted">Pakai kode dari panitia. Kodenya hanya berlaku sekali, jadi buat kata sandi yang akan Anda ingat.</p>}
        <form className="grid gap-4" onSubmit={submit}>
          <Input label="Nama pengguna" name="username" autoComplete="username" autoCapitalize="none" defaultValue={username} required />
          {activating && (
            <Input
              label="Kode sekali pakai"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              autoComplete="one-time-code"
              placeholder="ABCD-EFGH-JKLM"
              required
            />
          )}
          <Input
            label={activating ? 'Kata sandi baru (minimal 10 huruf)' : 'Kata sandi'}
            name="password"
            type="password"
            autoComplete={activating ? 'new-password' : 'current-password'}
            minLength={activating ? 10 : undefined}
            required
          />
          <Notice>{error}</Notice>
          <Button type="submit" disabled={busy}>{activating ? 'Aktifkan dan masuk' : 'Masuk'}</Button>
        </form>
      </Card>
      <a className="text-center text-accent underline underline-offset-4" href={activating ? '#/masuk' : '#/aktifkan'}>
        {activating ? 'Akun sudah aktif? Masuk' : 'Punya kode dari panitia? Aktifkan akun'}
      </a>
    </div>
  )
}
