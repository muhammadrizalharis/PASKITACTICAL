import { build } from './app.ts'
import { loadSettings } from './settings.ts'

const settings = loadSettings()
const app = build(settings)
app.server.listen(settings.port, settings.host, () => console.log(`PASKITACTICAL berjalan di ${settings.host}:${settings.port}`))

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => app.close())
