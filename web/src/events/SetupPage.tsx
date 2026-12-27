import { useState } from 'react'
import { baseApi } from '../base/api.ts'
import { useAction, useData } from '../base/hooks.ts'
import { AskReason, Button, Card, Confirm, Input, Notice } from '../base/ui.tsx'
import { api, METHODS } from '../lib.ts'
import { CategoryCard } from './CategoryCard.tsx'
import { EventForm } from './EventForm.tsx'
import type { EventProps } from './EventPage.tsx'

/** Mulai penilaian, atau kembali ke persiapan. */
function Stage({ event, reload }: EventProps) {
  const [asking, setAsking] = useState(false)
  const { busy, error, run } = useAction()
  if (event.status === 'sealed') return <Notice tone="success">Hasil sudah disahkan. Susunan hanya bisa dilihat.</Notice>
  if (event.status === 'draft') {
    return (
      <Card title="Mulai penilaian">
        <p className="text-sm text-muted">Setelah dimulai, susunan dan bobot terkunci, juri bisa mengisi nilai, dan papan skor terlihat publik.</p>
        <Notice>{error}</Notice>
        <Button className="justify-self-start" disabled={busy} onClick={() => run(async () => { await api.openEvent(event.id); await reload() })}>Mulai penilaian</Button>
      </Card>
    )
  }
  return (
    <Card title="Penilaian sedang berjalan">
      <p className="text-sm text-muted">Untuk mengganti juri, bobot, atau cara hitung, kembalikan dulu ke persiapan. Nilai yang sudah masuk tidak hilang.</p>
      <Button variant="danger" className="justify-self-start" onClick={() => setAsking(true)}>Kembali ke persiapan</Button>
      {asking && (
        <AskReason
          title="Kembali ke persiapan?"
          action="Kembalikan"
          busy={busy}
          error={error}
          onClose={() => setAsking(false)}
          onConfirm={(reason) => run(async () => { await api.pauseEvent(event.id, reason); await reload() })}
        >
          Juri tidak bisa mengisi sampai penilaian dimulai lagi. Semua pengumuman harus sudah ditarik.
        </AskReason>
      )}
    </Card>
  )
}

export function SetupPage(props: EventProps) {
  const { event, reload } = props
  const [deleting, setDeleting] = useState(false)
  const { data: users } = useData(baseApi.users)
  const { busy, error, run } = useAction()
  const judges = users?.filter(({ role, active }) => role === 'judge' && active) ?? []
  const editable = event.status === 'draft'

  return (
    <>
      <Stage {...props} />
      <Card title="Lomba" action={editable && <Button variant="plain" onClick={() => setDeleting(true)}>Hapus lomba</Button>}>
        {editable
          ? <EventForm event={event} action="Simpan lomba" onSave={async (input) => { await api.updateEvent(event.id, input); await reload() }} />
          : <p>Cara hitung: {METHODS[event.method]}.</p>}
      </Card>
      {event.categories.map((category) => (
        <CategoryCard key={category.id} category={category} judges={judges} editable={editable} reload={reload} eventId={event.id} />
      ))}
      <Notice>{error}</Notice>
      {editable && (
        <Card title="Tambah kategori">
          <form
            className="grid items-end gap-3 sm:grid-cols-[1fr_12rem_auto]"
            onSubmit={async (submitted) => {
              submitted.preventDefault()
              const form = submitted.currentTarget
              const values = new FormData(form)
              if (await run(() => api.saveCategory(event.id, null, String(values.get('name')), Number(values.get('weight'))))) form.reset()
              await reload()
            }}
          >
            <Input label="Nama kategori" name="name" maxLength={60} placeholder="PBB Dasar" required />
            <Input label="Bobot juara umum" name="weight" type="number" min={0} max={1000} required />
            <Button type="submit" disabled={busy}>Tambah kategori</Button>
          </form>
          <p className="text-sm text-muted">Isi bobot 0 bila kategori ini punya juara sendiri tetapi tidak ikut juara umum.</p>
        </Card>
      )}
      {deleting && (
        <Confirm
          title="Hapus lomba ini?"
          action="Hapus lomba"
          busy={busy}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            if (await run(() => api.deleteEvent(event.id))) location.hash = '/lomba'
            else setDeleting(false)
          }}
        >
          Kategori, aspek, dan pesertanya ikut terhapus. Lomba yang sudah punya nilai tidak bisa dihapus.
        </Confirm>
      )}
    </>
  )
}
