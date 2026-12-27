import { useState, type FormEvent } from 'react'
import type { Participant } from '../../../shared/api.ts'
import { useAction } from '../base/hooks.ts'
import { AskReason, Button, Card, Empty, Input, Notice } from '../base/ui.tsx'
import { api, lot, type ParticipantInput } from '../lib.ts'
import type { EventProps } from './EventPage.tsx'

function ParticipantForm({ participant, next, fixedNumber, busy, onSave, onCancel }: {
  participant?: Participant
  /** Nomor yang diusulkan untuk peserta baru. */
  next?: number
  fixedNumber?: boolean
  busy: boolean
  onSave: (input: ParticipantInput) => void
  onCancel?: () => void
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    onSave({ number: Number(values.get('number')), name: String(values.get('name')), origin: String(values.get('origin')) })
  }
  return (
    <form className="grid w-full items-end gap-3 sm:grid-cols-[6rem_1fr_1fr_auto]" onSubmit={submit}>
      <Input label="Nomor" name="number" type="number" min={1} max={999} defaultValue={participant?.number ?? next} readOnly={fixedNumber} required />
      <Input label="Nama peserta" name="name" defaultValue={participant?.name} maxLength={60} required />
      <Input label="Asal (boleh kosong)" name="origin" defaultValue={participant?.origin} maxLength={80} />
      <div className="flex gap-2">
        <Button type="submit" variant={participant ? 'quiet' : 'primary'} disabled={busy}>{participant ? 'Simpan' : 'Tambah'}</Button>
        {onCancel && <Button variant="plain" onClick={onCancel}>Batal</Button>}
      </div>
    </form>
  )
}

export function ParticipantPage({ event, user, reload }: EventProps) {
  const [editing, setEditing] = useState<number | null>(null)
  const [marking, setMarking] = useState<Participant | null>(null)
  const { busy, error, run } = useAction()
  const draft = event.status === 'draft'
  const change = async (action: () => Promise<unknown>) => {
    const done = await run(action)
    if (done) {
      setEditing(null)
      setMarking(null)
    }
    await reload()
  }
  const next = Math.max(0, ...event.participants.map(({ number }) => number)) + 1

  return (
    <>
      {draft && (
        <Card title="Tambah peserta">
          <ParticipantForm key={next} next={next} busy={busy} onSave={(input) => change(() => api.saveParticipant(event.id, null, input))} />
        </Card>
      )}
      {!marking && <Notice>{error}</Notice>}
      <Card
        title={`${event.participants.length} peserta`}
        action={draft && user.role === 'admin' && event.participants.length > 1 && (
          <Button variant="quiet" disabled={busy} onClick={() => change(() => api.draw(event.id))}>Acak nomor undian</Button>
        )}
      >
        {!event.participants.length && <Empty>Belum ada peserta.</Empty>}
        <ul className="divide-y divide-line">
          {event.participants.map((participant) => (
            <li key={participant.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
              {editing === participant.id
                ? (
                  <ParticipantForm
                    participant={participant}
                    fixedNumber={!draft}
                    busy={busy}
                    onCancel={() => setEditing(null)}
                    onSave={(input) => change(() => api.saveParticipant(event.id, participant.id, input))}
                  />
                )
                : (
                  <>
                    <span className="angka w-12 text-3xl">{lot(participant.number)}</span>
                    <span className={`min-w-40 flex-1 break-words ${participant.absent ? 'text-muted line-through' : ''}`}>
                      {participant.name}<span className="block text-sm text-muted">{participant.origin}</span>
                    </span>
                    {participant.absent && <span className="text-sm font-medium text-danger">Tidak tampil</span>}
                    {event.status !== 'sealed' && (
                      <span className="flex">
                        <Button variant="plain" aria-label={`Ubah ${participant.name}`} onClick={() => setEditing(participant.id)}>Ubah</Button>
                        <Button variant="plain" aria-label={`${participant.absent ? 'Tampil lagi' : 'Tidak tampil'}: ${participant.name}`} onClick={() => setMarking(participant)}>
                          {participant.absent ? 'Tampil lagi' : 'Tidak tampil'}
                        </Button>
                        {draft && <Button variant="plain" aria-label={`Hapus ${participant.name}`} disabled={busy} onClick={() => change(() => api.deleteParticipant(participant.id))}>Hapus</Button>}
                      </span>
                    )}
                  </>
                )}
            </li>
          ))}
        </ul>
      </Card>
      {marking && (
        <AskReason
          title={marking.absent ? `${marking.name} tampil lagi?` : `${marking.name} tidak tampil?`}
          action="Simpan"
          busy={busy}
          error={error}
          onClose={() => setMarking(null)}
          onConfirm={(reason) => change(() => api.setAbsent(marking.id, !marking.absent, reason))}
        >
          Peserta yang tidak tampil tidak ikut dihitung dan tidak muncul di papan skor.
        </AskReason>
      )}
    </>
  )
}
