import type { FormEvent } from 'react'
import type { EventSummary, Method } from '../../../shared/api.ts'
import { useAction } from '../base/hooks.ts'
import { Button, Input, Notice, Select } from '../base/ui.tsx'
import { METHODS, type EventInput } from '../lib.ts'

export function EventForm({ event, action, onSave }: { event?: EventSummary; action: string; onSave: (input: EventInput) => Promise<unknown> }) {
  const { busy, error, run } = useAction()

  function submit(submitted: FormEvent<HTMLFormElement>) {
    submitted.preventDefault()
    const values = new FormData(submitted.currentTarget)
    const value = (name: string) => String(values.get(name))
    void run(() => onSave({ name: value('name'), place: value('place'), held_on: value('held_on'), method: value('method') as Method }))
  }

  return (
    <form className="grid items-end gap-3 sm:grid-cols-2" onSubmit={submit}>
      <Input label="Nama lomba" name="name" defaultValue={event?.name} maxLength={80} required />
      <Input label="Tempat (boleh kosong)" name="place" defaultValue={event?.place} maxLength={80} />
      <Input label="Tanggal lomba" name="held_on" type="date" defaultValue={event?.held_on} required />
      <Select label="Cara hitung" name="method" defaultValue={event?.method}>
        {Object.entries(METHODS).map(([method, label]) => <option key={method} value={method}>{label}</option>)}
      </Select>
      <Notice>{error}</Notice>
      <Button type="submit" className="justify-self-start sm:col-start-1" disabled={busy}>{action}</Button>
    </form>
  )
}
