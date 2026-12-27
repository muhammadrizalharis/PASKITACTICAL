/** Pengaturan aplikasi. Penjelasan tiap variabel ada di docs/PENGATURAN.md. */
import { baseSettings, number, type BaseSettings, type Env } from './base/settings.ts'

export interface Settings extends BaseSettings {
  /** Layar papan skor yang boleh tersambung langsung bersamaan. */
  maxViewers: number
}

export function loadSettings(env: Env = process.env): Settings {
  return { ...baseSettings('paski', env), maxViewers: number(env, 'MAX_VIEWERS', 500, 1, 5000) }
}
