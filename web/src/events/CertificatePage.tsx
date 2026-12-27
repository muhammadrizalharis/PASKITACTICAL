import { useCallback, useState } from 'react'
import type { Certificate } from '../../../shared/api.ts'
import { dateTime } from '../base/format.ts'
import { useAction, useData } from '../base/hooks.ts'
import { Icon } from '../base/icons.tsx'
import { AskReason, Button, Card, Confirm, Empty, Notice } from '../base/ui.tsx'
import { api } from '../lib.ts'
import type { EventProps } from './EventPage.tsx'

/** Lembar yang dicetak: isi berita acara, sidiknya, dan tempat tanda tangan. */
function Sheet({ certificate: { id, digest, document, revoked_at }, onClose }: { certificate: Certificate; onClose: () => void }) {
  return (
    <section className="grid min-w-0 gap-4 border border-line bg-panel p-4 sm:p-6 print:border-0 print:p-0">
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button onClick={() => print()}><Icon name="print" />Cetak</Button>
        <a className="inline-flex min-h-11 items-center gap-2 border-2 border-line px-4 font-papan font-bold uppercase hover:border-brand" href={`/api/certificates/${id}/text`} download>
          <Icon name="download" />Unduh teks
        </a>
        <Button variant="plain" onClick={onClose}>Tutup</Button>
      </div>
      {revoked_at && <p className="text-xl font-bold text-danger">DIBATALKAN {dateTime(revoked_at)}</p>}
      <pre className="overflow-x-auto text-xs leading-relaxed whitespace-pre-wrap print:overflow-visible print:text-[9pt]" tabIndex={0}>{document}</pre>
      <div className="grid min-w-0 gap-1 border-y-2 border-text py-3 break-inside-avoid">
        <span className="text-sm">Sidik SHA-256</span>
        <code className="text-sm font-bold break-all" data-testid="sidik">{digest}</code>
        <span className="text-xs break-all text-muted">Periksa di {`${location.origin}/#/periksa/${digest}`}</span>
      </div>
      <div className="hidden grid-cols-3 gap-8 pt-6 text-center text-sm break-inside-avoid print:grid">
        {['Ketua panitia', 'Koordinator juri', 'Saksi'].map((role) => <p key={role} className="border-b border-text pb-20">{role}</p>)}
      </div>
    </section>
  )
}

export function CertificatePage({ event, reload: reloadEvent }: EventProps) {
  const { data, error, reload } = useData(useCallback(() => api.certificates(event.id), [event.id]))
  const { busy, error: failure, run } = useAction()
  const [asking, setAsking] = useState<'seal' | 'revoke' | null>(null)
  const [shown, setShown] = useState<Certificate | null>(null)
  const change = async (action: () => Promise<unknown>) => {
    if (await run(action) || asking === 'seal') setAsking(null)
    await Promise.all([reload(), reloadEvent()])
  }

  return (
    <>
      <div className="grid gap-5 print:hidden">
        {asking !== 'revoke' && <Notice>{error || failure}</Notice>}
        {event.status !== 'sealed' && (
          <Card title="Sahkan hasil">
            <p className="text-sm text-muted">
              Pengesahan mengunci semua nilai dan menerbitkan berita acara. Sidiknya hanya cocok selama tidak ada satu nilai pun yang berubah.
            </p>
            <Button className="justify-self-start" disabled={event.status !== 'open'} onClick={() => setAsking('seal')}>Sahkan hasil</Button>
          </Card>
        )}
        <Card title="Berita acara">
          {data?.length === 0 && <Empty>Belum ada berita acara.</Empty>}
          <ul className="divide-y divide-line">
            {data?.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <b>Berita acara ke-{item.revision}</b> · {dateTime(item.sealed_at)} oleh {item.sealed_by}
                  <code className="block text-xs break-all text-muted">{item.digest}</code>
                  {item.revoked_at && <span className="block text-sm text-danger">Dibatalkan {dateTime(item.revoked_at)}: {item.revoke_reason}</span>}
                </span>
                <Button variant="quiet" disabled={busy} onClick={() => run(async () => setShown(await api.certificate(item.id)))}>Buka</Button>
                {!item.revoked_at && <Button variant="danger" onClick={() => setAsking('revoke')}>Batalkan</Button>}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      {shown && <Sheet certificate={shown} onClose={() => setShown(null)} />}
      {asking === 'seal' && (
        <Confirm title="Sahkan hasil?" action="Sahkan" busy={busy} onClose={() => setAsking(null)} onConfirm={() => change(async () => setShown(await api.seal(event.id)))}>
          Periksa rekapnya lebih dulu. Setelah disahkan, nilai hanya bisa diubah dengan membatalkan pengesahan ini.
        </Confirm>
      )}
      {asking === 'revoke' && (
        <AskReason
          title="Batalkan pengesahan?"
          action="Batalkan pengesahan"
          busy={busy}
          error={failure}
          onClose={() => setAsking(null)}
          onConfirm={(reason) => change(async () => { await api.unseal(event.id, reason); setShown(null) })}
        >
          Berita acara ini akan terbaca sebagai dibatalkan oleh siapa pun yang memeriksa sidiknya.
        </AskReason>
      )}
    </>
  )
}
