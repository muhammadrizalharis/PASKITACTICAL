import { useState } from 'react'
import type { JudgeAspect, JudgeEvent, Participant } from '../../../shared/api.ts'
import type { User } from '../../../shared/base.ts'
import { useAction } from '../base/hooks.ts'
import { Icon } from '../base/icons.tsx'
import { PageBody } from '../base/Shell.tsx'
import { Button, Card, Confirm, Notice } from '../base/ui.tsx'
import { lot } from '../lib.ts'
import { Connection } from './Connection.tsx'
import { sheetState, valueOf } from './sheets.ts'
import { sheetsOf, useSheets } from './useSheets.ts'

const choices = ({ min, max, step }: JudgeAspect) => Array.from({ length: (max - min) / step + 1 }, (_, i) => min + i * step)

function AspectButtons({ aspect, value, locked, onPick }: {
  aspect: JudgeAspect
  value: number | undefined
  locked: boolean
  onPick: (value: number) => void
}) {
  return (
    <fieldset disabled={locked} className="min-w-0 border border-line bg-panel p-3">
      <legend className="float-left mb-2 flex w-full items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-sm text-muted">{aspect.category}</span>
          <span className="font-papan text-xl leading-tight font-bold break-words uppercase">{aspect.name}</span>
        </span>
        <span className="angka text-4xl text-brand">{value ?? '–'}</span>
      </legend>
      <div className="clear-both grid grid-cols-5 gap-1.5 sm:grid-cols-7">
        {choices(aspect).map((choice) => (
          <button
            key={choice}
            type="button"
            aria-pressed={choice === value}
            aria-label={`${aspect.name}: ${choice}`}
            onClick={() => choice !== value && onPick(choice)}
            className="angka min-h-14 cursor-pointer border-2 border-line bg-ink text-2xl hover:border-brand disabled:cursor-not-allowed disabled:opacity-60 aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-on-brand"
          >
            {choice}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Sheet({ user, event, participant }: { user: User; event: JudgeEvent; participant: Participant }) {
  const sheets = useSheets(user.id)
  const [asking, setAsking] = useState(false)
  const { busy, error, run } = useAction()
  const state = sheetState(sheets, event, participant)
  const locked = state === 'submitted'
  const at = event.participants.findIndex(({ id }) => id === participant.id)
  const neighbour = (offset: number, label: string) => {
    const other = event.participants[at + offset]
    return other
      ? <a className="flex min-h-11 items-center px-2 text-accent underline underline-offset-4" href={`#/nilai/${other.id}`}>{label} ({lot(other.number)})</a>
      : <span />
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-4 px-3 pt-4">
      <div className="flex items-center gap-4">
        <span className="angka bg-brand px-3 text-6xl text-on-brand">{lot(participant.number)}</span>
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight break-words">{participant.name}</h1>
          <p className="text-sm text-muted">{participant.origin}</p>
        </div>
      </div>
      <nav aria-label="Pindah peserta" className="flex justify-between text-sm">
        {neighbour(-1, 'Sebelumnya')}
        <a className="flex min-h-11 items-center px-2 text-accent underline underline-offset-4" href="#/nilai">Semua peserta</a>
        {neighbour(1, 'Berikutnya')}
      </nav>
      {event.aspects.map((aspect) => (
        <AspectButtons
          key={aspect.id}
          aspect={aspect}
          value={valueOf(sheets, event, participant.id, aspect.id)}
          locked={locked}
          onPick={(value) => sheetsOf(user.id).set(participant.id, aspect.id, value)}
        />
      ))}
      <div className="sticky bottom-0 -mx-3 grid gap-2 border-t-4 border-brand bg-panel px-3 py-2">
        <Connection sheets={sheets} />
        <Notice>{error}</Notice>
        {locked
          ? <p className="flex min-h-12 items-center gap-2 font-medium"><Icon name="lock" />Sudah diserahkan. Minta panitia bila perlu diubah.</p>
          : (
            <Button className="min-h-12 text-lg" disabled={state !== 'ready' || busy} onClick={() => setAsking(true)}>
              {state === 'ready' ? 'Serahkan nilai' : 'Isi semua aspek dulu'}
            </Button>
          )}
      </div>
      {asking && (
        <Confirm
          title={`Serahkan nilai ${lot(participant.number)}?`}
          action="Serahkan"
          busy={busy}
          onClose={() => setAsking(false)}
          onConfirm={async () => {
            await run(() => sheetsOf(user.id).submit(participant.id))
            setAsking(false)
          }}
        >
          <ul className="mb-3 grid gap-1 text-base text-text">
            {event.aspects.map((aspect) => (
              <li key={aspect.id} className="flex justify-between gap-4 border-b border-line">
                {aspect.name}<b className="angka text-xl">{valueOf(sheets, event, participant.id, aspect.id)}</b>
              </li>
            ))}
          </ul>
          Setelah diserahkan, nilai terkunci dan hanya panitia yang bisa membukanya.
        </Confirm>
      )}
    </div>
  )
}

export function SheetPage({ user, id }: { user: User; id: number }) {
  const sheets = useSheets(user.id)
  if (!sheets.events) return <PageBody title="Lembar nilai"><Connection sheets={sheets} /></PageBody>
  for (const event of sheets.events) {
    const participant = event.participants.find((candidate) => candidate.id === id)
    if (participant) return <Sheet key={id} user={user} event={event} participant={participant} />
  }
  return <PageBody title="Lembar nilai"><Card><p>Peserta ini tidak ada di tugas Anda. <a className="text-accent underline" href="#/nilai">Lihat semua peserta</a></p></Card></PageBody>
}
