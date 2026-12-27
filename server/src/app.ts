/** Merakit aplikasi dari bagian dasar dan fitur-fiturnya. */
import { readFileSync } from 'node:fs'
import type { Server } from 'node:http'
import { Database } from './base/database.ts'
import { createApp, route, type Route } from './base/http.ts'
import { authRoutes } from './base/routes/auth.ts'
import { manageRoutes } from './base/routes/manage.ts'
import { Assets } from './base/static.ts'
import { readBoard } from './board/announce.ts'
import { boardRoutes } from './board/routes.ts'
import { Viewers } from './board/viewers.ts'
import { certificateRoutes } from './certificates/routes.ts'
import { participantRoutes } from './events/participants.ts'
import { setupRoutes } from './events/setup.ts'
import { judgingRoutes } from './judging/routes.ts'
import { deductionRoutes } from './results/deductions.ts'
import { resultRoutes } from './results/routes.ts'
import type { Settings } from './settings.ts'

const schema = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8')

export const openDatabase = (path: string) => new Database(path, schema('base/schema.sql'), schema('schema.sql'))

export interface App {
  server: Server
  db: Database
  routes: Route[]
  close(): void
}

export function build(settings: Settings): App {
  const db = openDatabase(settings.databasePath)
  const viewers = new Viewers(settings.maxViewers, (event) => readBoard(db, event))
  const onBoard = (event: number) => viewers.changed(event)

  const routes = [
    route({
      method: 'GET',
      path: '/api/health',
      access: 'public',
      summary: 'Tanda bahwa aplikasi berjalan.',
      handle: () => ({ ok: true }),
    }),
    ...authRoutes(db, settings),
    ...boardRoutes(db, viewers),
    ...judgingRoutes(db),
    ...setupRoutes(db, onBoard),
    ...participantRoutes(db, onBoard),
    ...deductionRoutes(db),
    ...resultRoutes(db),
    ...certificateRoutes(db, onBoard),
    ...manageRoutes(db),
  ]

  const server = createApp({ settings, db, routes, assets: new Assets(settings.assetsPath) })
  return {
    server,
    db,
    routes,
    close() {
      viewers.close()
      // Kesalahan di sini berarti sudah pernah ditutup, misalnya karena SIGINT disusul SIGTERM.
      server.close((error) => error ?? db.close())
      server.closeIdleConnections()
    },
  }
}
