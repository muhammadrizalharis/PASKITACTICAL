import { useState, type FormEvent } from 'react'
import type { Invitation, Role, User } from '../../../shared/base.ts'
import { baseApi } from './api.ts'
import { dateTime, ROLES } from './format.ts'
import { useAction, useData } from './hooks.ts'
import { Button, Card, Confirm, Input, Modal, Notice, Select } from './ui.tsx'

/** Kode hanya bisa dilihat di sini, sekali. */
function CodeCard({ invitation, onClose }: { invitation: Invitation; onClose: () => void }) {
  const { user, code, expires_at } = invitation
  return (
    <Modal title="Kode sekali pakai" onClose={onClose}>
      <div className="grid gap-4 p-5">
        <h2 className="text-xl">Kode untuk {user.name}</h2>
        <dl className="grid gap-2 text-sm">
          <dt className="text-muted">Alamat</dt>
          <dd className="break-all">{`${location.origin}/#/aktifkan/${user.username}`}</dd>
          <dt className="text-muted">Nama pengguna</dt>
          <dd className="angka text-xl">{user.username}</dd>
          <dt className="text-muted">Kode, berlaku sampai {dateTime(expires_at)}</dt>
          <dd className="angka bg-ink px-3 py-2 text-3xl tracking-widest select-all" data-testid="kode">{code}</dd>
        </dl>
        <p className="text-sm text-muted">Kode ini tidak bisa ditampilkan lagi. Bila hilang, terbitkan yang baru.</p>
        <Button onClick={onClose}>Sudah saya catat</Button>
      </div>
    </Modal>
  )
}

export function Users({ me }: { me: User }) {
  const { data, error, reload } = useData(baseApi.users)
  const { busy, error: failure, run } = useAction()
  const [invitation, setInvitation] = useState<Invitation | null>(null)
  const [renewing, setRenewing] = useState<User | null>(null)

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    const value = (name: string) => String(values.get(name))
    await run(async () => {
      setInvitation(await baseApi.createUser(value('username').trim().toLowerCase(), value('name'), value('role') as Role))
      form.reset()
      await reload()
    })
  }

  return (
    <>
      <Card title="Buat akun">
        <form className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_10rem_auto]" onSubmit={create}>
          <Input label="Nama pengguna" name="username" autoCapitalize="none" autoComplete="off" required />
          <Input label="Nama lengkap" name="name" autoComplete="off" required />
          <Select label="Peran" name="role">
            {(['judge', 'operator', 'admin'] as const).map((role) => <option key={role} value={role}>{ROLES[role]}</option>)}
          </Select>
          <Button type="submit" disabled={busy}>Buat akun</Button>
        </form>
        <Notice>{error || failure}</Notice>
      </Card>
      <Card title="Semua akun">
        <ul className="divide-y divide-line">
          {data?.map((user) => (
            <li key={user.id} className="flex flex-wrap items-center gap-3 py-3">
              <p className="min-w-48 flex-1 break-words">
                {user.name} {user.id === me.id && '(Anda)'}
                <span className="block text-sm text-muted">
                  {user.username} · {ROLES[user.role]}{!user.activated && ' · belum diaktifkan'}{!user.active && ' · nonaktif'}
                </span>
              </p>
              {user.id !== me.id && (
                <>
                  <Button variant="plain" disabled={busy} aria-label={`Kode baru untuk ${user.username}`} onClick={() => setRenewing(user)}>Kode baru</Button>
                  <Button
                    variant="quiet"
                    disabled={busy}
                    aria-label={`${user.active ? 'Nonaktifkan' : 'Aktifkan'} ${user.username}`}
                    onClick={() => run(async () => { await baseApi.setActive(user.id, !user.active); await reload() })}
                  >
                    {user.active ? 'Nonaktifkan' : 'Aktifkan'}
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      </Card>
      {renewing && (
        <Confirm
          title={`Kode baru untuk ${renewing.name}?`}
          action="Terbitkan kode"
          busy={busy}
          onClose={() => setRenewing(null)}
          onConfirm={async () => {
            await run(async () => setInvitation(await baseApi.newCode(renewing.id)))
            setRenewing(null)
            await reload()
          }}
        >
          Kata sandi lamanya langsung tidak berlaku, dan ia keluar dari semua perangkat.
        </Confirm>
      )}
      {invitation && <CodeCard invitation={invitation} onClose={() => setInvitation(null)} />}
    </>
  )
}
