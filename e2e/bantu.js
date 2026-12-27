/** Alat bantu uji alur. ALAMAT, ADMIN, dan SANDI diisi oleh scripts/uji-alur.sh. */
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

function required(name) {
  const value = process.env[name]
  if (!value) throw new Error(`${name} belum diisi. Jalankan lewat ./scripts/uji-alur.sh`)
  return value
}

export const ADDRESS = required('ALAMAT')
export const ADMIN = required('ADMIN')
export const ADMIN_PASSWORD = required('SANDI')
export const PASSWORD = 'kata-sandi-uji'

/** Panggil API langsung, untuk menyiapkan data tanpa lewat layar. */
export async function call(cookie, method, path, body) {
  const response = await fetch(`${ADDRESS}/api${path}`, {
    method,
    headers: { Cookie: cookie, 'X-Requested-With': 'paski', 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`)
  return text && JSON.parse(text)
}

async function enter(path, body) {
  const response = await fetch(`${ADDRESS}/api/auth/${path}`, {
    method: 'POST', headers: { 'X-Requested-With': 'paski', 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  assert.equal(response.status, 200)
  return { ...(await response.json()), cookie: response.headers.getSetCookie()[0].split(';')[0] }
}

let admin
export const adminLogin = () => (admin ??= enter('login', { username: ADMIN, password: ADMIN_PASSWORD }))

/** Buat akun lewat kode sekali pakai, seperti yang dilakukan panitia dan juri. */
export async function account(username, role = 'judge') {
  const { code } = await call((await adminLogin()).cookie, 'POST', '/manage/users', { username, name: `Uji ${username}`, role })
  return enter('activate', { username, code, password: PASSWORD })
}

/** Lomba yang sudah dibuka: satu kategori, dua aspek bernilai 60–100 kelipatan 5, dua peserta. */
export async function contest(name, judgeCount = 2) {
  const admin = await adminLogin()
  const run = (method, path, body) => call(admin.cookie, method, path, body)
  const judges = await Promise.all(Array.from({ length: judgeCount }, (_, i) => account(`${name}-${i + 1}`)))
  const { id } = await run('POST', '/events', { name: `Lomba ${name}`, place: 'Lapangan Uji', held_on: '2027-02-14', method: 'mean' })
  const category = await run('POST', `/events/${id}/categories`, { name: 'PBB Dasar', weight: 1 })
  for (const aspect of ['Kekompakan', 'Sikap']) {
    const created = await run('POST', `/categories/${category.id}/aspects`, { name: aspect, weight: 1, min: 60, max: 100, step: 5 })
    for (const judge of judges) await run('PUT', `/aspects/${created.id}/judges/${judge.id}`)
  }
  for (const number of [1, 2]) await run('POST', `/events/${id}/participants`, { number, name: `Pasukan ${name} ${number}`, origin: 'Sekolah Uji' })
  await run('POST', `/events/${id}/open`)
  return { admin, judges, event: await run('GET', `/events/${id}`) }
}

let browser
const launch = () => (browser ??= chromium.launch({ executablePath: process.env.PERAMBAN }))
export const closeBrowser = async () => (await browser)?.close()

/** Buka jendela baru. Pengujian gagal bila ada kesalahan JavaScript atau pelanggaran CSP. */
export async function openPage(t, width = 1280, height = 800) {
  const context = await (await launch()).newContext({ viewport: { width, height }, locale: 'id-ID' })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  const problems = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
  })
  t.after(async () => {
    await context.close()
    assert.deepEqual(problems, [])
  })
  await page.goto(ADDRESS)
  return page
}

export async function signIn(page, username, password = PASSWORD) {
  await page.goto(`${ADDRESS}/#/masuk`)
  await page.getByLabel('Nama pengguna').fill(username)
  await page.getByLabel('Kata sandi').fill(password)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.waitForFunction(() => /^#\/(nilai|lomba)$/.test(location.hash))
}

export async function openMenu(page, name) {
  const menu = page.getByRole('button', { name: 'Menu' })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name, exact: true }).click()
}
