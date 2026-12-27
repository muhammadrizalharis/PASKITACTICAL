import type { Database } from '../base/database.ts'
import { text } from '../base/fields.ts'
import { route, type Route } from '../base/http.ts'
import { Limiter } from '../base/limiter.ts'
import { download, HttpError, json } from '../base/reply.ts'
import { reason } from '../events/setup.ts'
import { findEvent } from '../events/store.ts'
import { findCertificate, listCertificates, revoke, seal, verify } from './certificates.ts'

/** `onBoard` dipanggil saat tanda "disahkan" di papan skor berubah. */
export function certificateRoutes(db: Database, onBoard: (event: number) => void): Route[] {
  const checks = new Limiter(120, 1)
  return [
    route({
      method: 'GET',
      path: '/api/verify',
      access: 'public',
      summary: 'Periksa sidik berita acara: berlaku, dibatalkan, berubah setelah disahkan, atau tidak dikenal.',
      query: { digest: text('Sidik', { max: 64, pattern: /^[0-9a-f]{64}$/, rule: 'Sidik harus 64 angka heksadesimal.' }) },
      handle({ query, address }) {
        if (!checks.take(address)) throw new HttpError(429, 'Terlalu banyak pemeriksaan. Coba lagi sebentar.')
        return verify(db, query.digest)
      },
    }),
    route({
      method: 'GET',
      path: '/api/events/:id/certificates',
      access: 'admin',
      summary: 'Semua berita acara lomba ini, termasuk yang sudah dibatalkan.',
      handle: ({ params }) => listCertificates(db, findEvent(db, params.id).id),
    }),
    route({
      method: 'POST',
      path: '/api/events/:id/seal',
      access: 'admin',
      summary: 'Sahkan hasil: terbitkan berita acara dan kunci semua nilai.',
      handle({ params, user }) {
        const certificate = seal(db, params.id, user.username)
        onBoard(params.id)
        return json(certificate, 201)
      },
    }),
    route({
      method: 'POST',
      path: '/api/events/:id/unseal',
      access: 'admin',
      summary: 'Batalkan pengesahan. Berita acara lamanya tetap disimpan dan ditandai batal.',
      body: { reason },
      handle({ params, body, user }) {
        revoke(db, params.id, user.username, body.reason)
        onBoard(params.id)
      },
    }),
    route({
      method: 'GET',
      path: '/api/certificates/:id',
      access: 'admin',
      summary: 'Isi satu berita acara.',
      handle: ({ params }) => findCertificate(db, params.id),
    }),
    route({
      method: 'GET',
      path: '/api/certificates/:id/text',
      access: 'admin',
      summary: 'Unduh berita acara sebagai teks. `sha256sum` atas berkas ini menghasilkan sidiknya.',
      handle: ({ params }) => download(`berita-acara-${params.id}.txt`, 'text/plain', findCertificate(db, params.id).document),
    }),
  ]
}
