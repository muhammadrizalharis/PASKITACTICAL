import { useCallback } from 'react'
import type { Category, CategoryRecap, CategoryResult, EventDetail, OverallResult } from '../../../shared/api.ts'
import { useData } from '../base/hooks.ts'
import { Icon } from '../base/icons.tsx'
import { Button, Card, Notice } from '../base/ui.tsx'
import { api, lot, METHODS, points } from '../lib.ts'
import type { EventProps } from './EventPage.tsx'

const HEAD = 'p-2 text-left align-bottom font-medium text-muted'
const NUMBER = 'angka p-2 text-right text-lg whitespace-nowrap'

const remark = ({ tied, tie_break }: OverallResult) =>
  tied ? 'Seri' : tie_break ? `Nilai akhir sama; yang di atasnya unggul karena ${tie_break}` : ''

function Name({ event, id }: { event: EventDetail; id: number }) {
  const { number, name, origin } = event.participants.find((participant) => participant.id === id)!
  return <><span className="angka mr-2 text-lg">{lot(number)}</span>{name}<span className="block text-xs text-muted">{origin}</span></>
}

/** Nilai juri yang dibuang dicoret, supaya hitungannya bisa diikuti dari kertas. */
function Marks({ result, aspect }: { result: CategoryResult; aspect: number }) {
  const { marks, score } = result.aspects.find(({ aspect_id }) => aspect_id === aspect)!
  return (
    <td className="p-2 text-right">
      <span className="angka text-lg">{points(score)}</span>
      <span className="block text-xs whitespace-nowrap text-muted">
        {marks.map(({ judge_id, value, dropped }) => <span key={judge_id} className="ml-1.5">{dropped ? <s>{value}</s> : value}</span>)}
      </span>
    </td>
  )
}

function CategoryTable({ event, category, recap }: { event: EventDetail; category: Category; recap: CategoryRecap }) {
  return (
    <Card title={category.name}>
      {recap.incomplete.length > 0 && (
        <p className="text-sm text-danger">Belum lengkap: {recap.incomplete.map((id) => lot(event.participants.find((item) => item.id === id)!.number)).join(', ')}.</p>
      )}
      <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={`Rekap ${category.name}`}>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className={HEAD}>#</th>
              <th scope="col" className={HEAD}>Peserta</th>
              {category.aspects.map(({ id, name, weight }) => <th key={id} scope="col" className={`${HEAD} text-right`}>{name}<br />× {weight}</th>)}
              <th scope="col" className={`${HEAD} text-right`}>Kurang</th>
              <th scope="col" className={`${HEAD} text-right`}>Nilai akhir</th>
            </tr>
          </thead>
          <tbody>
            {recap.results.map((result) => (
              <tr key={result.participant_id} className="border-t border-line break-inside-avoid">
                <td className="angka p-2 text-2xl">{result.rank}</td>
                <th scope="row" className="min-w-40 p-2 text-left font-normal wrap-anywhere">
                  <Name event={event} id={result.participant_id} />
                  {remark(result) && <span className="block text-xs text-accent">{remark(result)}</span>}
                </th>
                {category.aspects.map(({ id }) => <Marks key={id} result={result} aspect={id} />)}
                <td className={NUMBER}>{result.deduction === '0' ? '' : `−${result.deduction}`}</td>
                <td className={`${NUMBER} text-2xl`}>{points(result.score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function OverallTable({ event, results }: { event: EventDetail; results: OverallResult[] }) {
  return (
    <Card title="Juara umum">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr><th scope="col" className={HEAD}>#</th><th scope="col" className={HEAD}>Peserta</th><th scope="col" className={`${HEAD} text-right`}>Nilai</th></tr>
        </thead>
        <tbody>
          {results.map((result) => (
            <tr key={result.participant_id} className="border-t border-line">
              <td className="angka p-2 text-2xl">{result.rank}</td>
              <th scope="row" className="p-2 text-left font-normal wrap-anywhere">
                <Name event={event} id={result.participant_id} />
                {remark(result) && <span className="block text-xs text-accent">{remark(result)}</span>}
              </th>
              <td className={`${NUMBER} text-2xl`}>{points(result.score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

export function RecapPage({ event: { id, status } }: EventProps) {
  const { data, error, reload } = useData(useCallback(() => api.recap(id), [id]))
  if (!data) return <Notice>{error}</Notice>
  const link = 'inline-flex min-h-11 items-center gap-2 border-2 border-line bg-panel px-4 font-papan font-bold uppercase hover:border-brand'
  return (
    <>
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button onClick={() => print()}><Icon name="print" />Cetak</Button>
        <a className={link} href={`/api/events/${id}/recap/csv`} download><Icon name="download" />Peringkat (CSV)</a>
        <a className={link} href={`/api/events/${id}/scores/csv`} download><Icon name="download" />Nilai juri (CSV)</a>
        <Button variant="plain" onClick={reload}>Muat ulang</Button>
      </div>
      <p className="text-sm text-muted">
        Cara hitung: {METHODS[data.event.method].toLowerCase()}. Hanya lembar yang sudah diserahkan yang dihitung. Angka dibulatkan
        tiga desimal saat ditulis, tetapi peringkat memakai nilai tepatnya.
        {status !== 'sealed' && ' Hasil ini belum disahkan.'}
      </p>
      {data.overall && <OverallTable event={data.event} results={data.overall} />}
      {data.event.categories.map((category, i) => <CategoryTable key={category.id} event={data.event} category={category} recap={data.categories[i]!} />)}
    </>
  )
}
