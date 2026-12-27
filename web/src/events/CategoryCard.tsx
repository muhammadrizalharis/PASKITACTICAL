import { useState, type FormEvent } from 'react'
import type { Aspect, Category, JudgeName } from '../../../shared/api.ts'
import { useAction } from '../base/hooks.ts'
import { Button, Card, Input, Notice } from '../base/ui.tsx'
import { api, type AspectInput } from '../lib.ts'

interface Props {
  eventId: number
  category: Category
  /** Juri yang masih aktif. */
  judges: JudgeName[]
  editable: boolean
  reload: () => Promise<void>
}

const FIELDS = [
  ['weight', 'Bobot', 1], ['min', 'Terendah', 60], ['max', 'Tertinggi', 100], ['step', 'Kelipatan', 2],
] as const

function AspectForm({ aspect, busy, onSave, onCancel }: { aspect?: Aspect; busy: boolean; onSave: (input: AspectInput) => void; onCancel?: () => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const number = (name: string) => Number(values.get(name))
    onSave({ name: String(values.get('name')), weight: number('weight'), min: number('min'), max: number('max'), step: number('step') })
  }
  return (
    <form className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(9rem,1fr)_repeat(4,5.5rem)_auto]" onSubmit={submit}>
      <div className="col-span-2 sm:col-span-1"><Input label="Nama aspek" name="name" defaultValue={aspect?.name} maxLength={60} required /></div>
      {FIELDS.map(([name, label, initial]) => (
        <Input key={name} label={label} name={name} type="number" min={name === 'min' ? 0 : 1} max={1000} defaultValue={aspect?.[name] ?? initial} required />
      ))}
      <div className="col-span-2 flex gap-2 sm:col-span-1">
        <Button type="submit" variant="quiet" disabled={busy}>{aspect ? 'Simpan' : 'Tambah aspek'}</Button>
        {onCancel && <Button variant="plain" onClick={onCancel}>Batal</Button>}
      </div>
    </form>
  )
}

/** Juri nonaktif tetap ditawarkan selama masih bertugas, supaya bisa dilepas. */
const offered = (aspect: Aspect, judges: JudgeName[]) =>
  [...judges, ...aspect.judges.filter(({ active }) => !active)].sort((a, b) => a.id - b.id)

export function CategoryCard({ eventId, category, judges, editable, reload }: Props) {
  /** Nomor aspek yang sedang diubah, atau 'category' untuk kategorinya sendiri. */
  const [editing, setEditing] = useState<number | 'category' | null>(null)
  /** Formulir tambah dikosongkan dengan menggambar ulang. */
  const [added, setAdded] = useState(0)
  const { busy, error, run } = useAction()
  const change = async (action: () => Promise<unknown>) => {
    if (await run(action)) setEditing(null)
    await reload()
  }

  /** Juri biasanya sama di satu kategori, jadi aspek baru memakai juri aspek sebelumnya. */
  async function add(input: AspectInput) {
    const { id } = await api.saveAspect(category.id, null, input)
    setAdded(added + 1)
    for (const judge of category.aspects.at(-1)?.judges.filter(({ active }) => active) ?? []) await api.assign(id, judge.id, true)
  }

  return (
    <Card
      title={category.name}
      action={editable && (
        <div className="flex">
          <Button variant="plain" onClick={() => setEditing('category')}>Ubah</Button>
          <Button variant="plain" aria-label={`Hapus kategori ${category.name}`} disabled={busy} onClick={() => change(() => api.deleteCategory(category.id))}>Hapus</Button>
        </div>
      )}
    >
      {editing === 'category'
        ? (
          <form
            className="grid items-end gap-3 sm:grid-cols-[1fr_10rem_auto]"
            onSubmit={(event) => {
              event.preventDefault()
              const values = new FormData(event.currentTarget)
              void change(() => api.saveCategory(eventId, category.id, String(values.get('name')), Number(values.get('weight'))))
            }}
          >
            <Input label="Nama kategori" name="name" defaultValue={category.name} maxLength={60} required />
            <Input label="Bobot juara umum" name="weight" type="number" min={0} max={1000} defaultValue={category.weight} required />
            <Button type="submit" variant="quiet" disabled={busy}>Simpan</Button>
          </form>
        )
        : <p className="text-sm text-muted">{category.weight ? `Bobot juara umum ${category.weight}` : 'Tidak ikut juara umum'}</p>}
      <Notice>{error}</Notice>
      <ul className="grid divide-y divide-line">
        {category.aspects.map((aspect) => (
          <li key={aspect.id} className="grid gap-3 py-3">
            {editing === aspect.id
              ? <AspectForm aspect={aspect} busy={busy} onCancel={() => setEditing(null)} onSave={(input) => change(() => api.saveAspect(category.id, aspect.id, input))} />
              : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p>
                    <b>{aspect.name}</b>
                    <span className="block text-sm text-muted">Bobot {aspect.weight} · nilai {aspect.min}–{aspect.max}, kelipatan {aspect.step}</span>
                  </p>
                  {editable && (
                    <div className="flex">
                      <Button variant="plain" aria-label={`Ubah aspek ${aspect.name}`} onClick={() => setEditing(aspect.id)}>Ubah</Button>
                      <Button variant="plain" aria-label={`Hapus aspek ${aspect.name}`} disabled={busy} onClick={() => change(() => api.deleteAspect(aspect.id))}>Hapus</Button>
                    </div>
                  )}
                </div>
              )}
            {editable
              ? (
                <fieldset className="flex flex-wrap gap-2">
                  <legend className="mb-1 text-sm text-muted">Juri untuk {aspect.name}</legend>
                  {offered(aspect, judges).map((judge) => {
                    const assigned = aspect.judges.some(({ id }) => id === judge.id)
                    return (
                      <button
                        key={judge.id}
                        type="button"
                        aria-pressed={assigned}
                        disabled={busy}
                        onClick={() => change(() => api.assign(aspect.id, judge.id, !assigned))}
                        className="min-h-11 cursor-pointer border-2 border-line px-3 text-sm hover:border-brand aria-pressed:border-brand aria-pressed:bg-raised aria-pressed:font-semibold"
                      >
                        {assigned && '✓ '}{judge.name}{!judge.active && ' (nonaktif)'}
                      </button>
                    )
                  })}
                  {!offered(aspect, judges).length && <p className="text-sm">Belum ada akun juri. Buat dulu di menu <a className="text-accent underline" href="#/pengguna">Pengguna</a>.</p>}
                </fieldset>
              )
              : <p className="text-sm">Juri: {aspect.judges.map(({ name }) => name).join(', ')}</p>}
          </li>
        ))}
      </ul>
      {editable && (
        <AspectForm key={added} busy={busy} onSave={(input) => change(() => add(input))} />
      )}
    </Card>
  )
}
