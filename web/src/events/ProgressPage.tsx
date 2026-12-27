import { useCallback, useState } from 'react'
import type { JudgeName, Participant } from '../../../shared/api.ts'
import { useAction, useData, useRepeat } from '../base/hooks.ts'
import { Icon } from '../base/icons.tsx'
import { AskReason, Card, Empty, Notice } from '../base/ui.tsx'
import { api, lot } from '../lib.ts'
import type { EventProps } from './EventPage.tsx'

/** Siapa yang belum menyerahkan. Panitia bisa membuka kunci dari sini, sedangkan isi nilainya tidak pernah tampil. */
export function ProgressPage({ event, user }: EventProps) {
  const { data, error, reload } = useData(useCallback(() => api.progress(event.id), [event.id]))
  useRepeat(reload, 5)
  const [unlocking, setUnlocking] = useState<{ participant: Participant; judge: JudgeName } | null>(null)
  const action = useAction()
  const canUnlock = user.role === 'admin' && event.status === 'open'
  const present = event.participants.filter(({ absent }) => !absent)
  const done = data?.sheets.filter(({ submitted }) => submitted).length ?? 0

  if (!data) return <Notice>{error}</Notice>
  if (!data.judges.length || !present.length) return <Empty>Tambahkan peserta dan tugaskan juri dulu.</Empty>
  return (
    <Card title="Lembar yang diserahkan" action={<span className="angka text-2xl">{done} / {data.sheets.length}</span>}>
      <p className="text-sm text-muted">
        Angka menunjukkan jumlah aspek yang sudah diisi. Tabel ini diperbarui tiap 5 detik.
        {canUnlock && ' Tekan gembok untuk membuka kunci lembar.'}
      </p>
      <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Kemajuan penilaian">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 bg-panel p-2 text-left">Peserta</th>
              {data.judges.map((judge) => (
                <th key={judge.id} scope="col" className="min-w-28 p-2 align-bottom font-medium">{judge.name}{!judge.active && ' (nonaktif)'}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {present.map((participant) => (
              <tr key={participant.id} className="border-t border-line">
                <th scope="row" className="sticky left-0 max-w-40 bg-panel p-2 text-left font-normal sm:max-w-none">
                  <span className="angka mr-2 text-xl">{lot(participant.number)}</span><span className="hidden sm:inline">{participant.name}</span>
                </th>
                {data.judges.map((judge) => {
                  const sheet = data.sheets.find((item) => item.participant_id === participant.id && item.judge_id === judge.id)!
                  const state = `${sheet.filled}/${judge.aspects}`
                  return (
                    <td key={judge.id} className="p-1 text-center">
                      {sheet.submitted && canUnlock
                        ? (
                          <button
                            type="button"
                            aria-label={`Buka kunci lembar ${judge.name} untuk ${participant.name}`}
                            onClick={() => setUnlocking({ participant, judge })}
                            className="angka inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 bg-good text-lg text-panel hover:brightness-110"
                          >
                            <Icon name="lock" className="size-4" />{state}
                          </button>
                        )
                        : (
                          <span className={`angka flex min-h-11 items-center justify-center gap-1.5 text-lg ${sheet.submitted ? 'bg-good text-panel' : sheet.filled ? 'bg-raised' : 'text-muted'}`}>
                            {sheet.submitted && <Icon name="lock" className="size-4" />}{state}
                            <span className="sr-only">{sheet.submitted ? 'diserahkan' : 'belum diserahkan'}</span>
                          </span>
                        )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {unlocking && (
        <AskReason
          title="Buka kunci lembar?"
          action="Buka kunci"
          busy={action.busy}
          error={action.error}
          onClose={() => setUnlocking(null)}
          onConfirm={async (reason) => {
            if (await action.run(() => api.unlock(unlocking.participant.id, unlocking.judge.id, reason))) setUnlocking(null)
            await reload()
          }}
        >
          {unlocking.judge.name} bisa mengubah nilainya untuk {unlocking.participant.name}, lalu harus menyerahkan lagi. Nilai yang sudah
          diumumkan tidak berubah sampai Anda mengumumkannya lagi.
        </AskReason>
      )}
    </Card>
  )
}
