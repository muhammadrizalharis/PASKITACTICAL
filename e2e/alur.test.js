/** Alur lengkap lewat peramban sungguhan, terhadap container yang sedang berjalan. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { account, ADDRESS, ADMIN, ADMIN_PASSWORD, call, closeBrowser, contest, openMenu, openPage, PASSWORD, signIn } from './bantu.js'

after(closeBrowser)

const pick = (page, aspect, value) => page.getByRole('button', { name: `${aspect}: ${value}`, exact: true }).click()
const submit = async (page) => {
  await page.getByRole('button', { name: 'Serahkan nilai' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Serahkan' }).click()
  await page.getByText('Sudah diserahkan').waitFor()
}
const tab = (page, name) => page.getByRole('navigation', { name: 'Bagian lomba' }).getByRole('link', { name }).click()
const saved = async ({ admin, event }) =>
  (await call(admin.cookie, 'GET', `/events/${event.id}/history`)).filter(({ action }) => action === 'isi nilai').map(({ detail }) => detail).reverse()

test('dari akun juri sampai berita acara', async (t) => {
  const panitia = await openPage(t)
  await signIn(panitia, ADMIN, ADMIN_PASSWORD)

  await openMenu(panitia, 'Pengguna')
  await panitia.getByLabel('Nama pengguna').fill('juri-alur')
  await panitia.getByLabel('Nama lengkap').fill('Juri Alur')
  await panitia.getByRole('button', { name: 'Buat akun' }).click()
  const code = await panitia.getByTestId('kode').innerText()
  await panitia.getByRole('button', { name: 'Sudah saya catat' }).click()

  const juri = await openPage(t, 390, 800)
  await juri.goto(`${ADDRESS}/#/aktifkan/juri-alur`)
  assert.equal(await juri.getByLabel('Nama pengguna').inputValue(), 'juri-alur')
  await juri.getByLabel('Kode sekali pakai').fill(code.toLowerCase())
  await juri.getByLabel('Kata sandi baru').fill(PASSWORD)
  await juri.getByRole('button', { name: 'Aktifkan dan masuk' }).click()
  await juri.getByText('Belum ada lomba yang bisa dinilai').waitFor()

  await openMenu(panitia, 'Lomba')
  await panitia.getByLabel('Nama lomba').fill('Piala Alur')
  await panitia.getByLabel('Tanggal lomba').fill('2027-02-14')
  await panitia.getByRole('button', { name: 'Buat lomba' }).click()
  await panitia.getByRole('heading', { name: 'Piala Alur' }).waitFor()
  await panitia.getByRole('button', { name: 'Mulai penilaian' }).click()
  await panitia.getByRole('alert').filter({ hasText: 'Belum ada peserta' }).waitFor()
  await panitia.getByLabel('Nama kategori').fill('PBB Dasar')
  await panitia.getByLabel('Bobot juara umum').fill('60')
  await panitia.getByRole('button', { name: 'Tambah kategori' }).click()
  await panitia.getByLabel('Nama aspek').fill('Kekompakan')
  await panitia.getByRole('button', { name: 'Tambah aspek' }).click()
  await panitia.getByRole('button', { name: 'Juri Alur' }).click()
  await panitia.getByRole('button', { name: '✓ Juri Alur' }).waitFor()

  await tab(panitia, 'Peserta')
  for (const [number, name] of ['Pasukan Utara', 'Pasukan <b>Selatan</b>'].entries()) {
    await panitia.getByLabel('Nama peserta').fill(name)
    await panitia.getByRole('button', { name: 'Tambah', exact: true }).click()
    await panitia.getByRole('heading', { name: `${number + 1} peserta` }).waitFor()
  }
  await panitia.getByRole('button', { name: 'Acak nomor undian' }).click()
  await tab(panitia, 'Susunan')
  await panitia.getByRole('button', { name: 'Mulai penilaian' }).click()
  await panitia.getByRole('heading', { name: 'Penilaian sedang berjalan' }).waitFor()

  // HP juri menemukan lombanya sendiri, tanpa dimuat ulang.
  for (const [name, value] of [['Pasukan Utara', 90], ['Pasukan <b>Selatan</b>', 84]]) {
    await juri.getByRole('link', { name }).click({ timeout: 15_000 })
    await pick(juri, 'Kekompakan', 70)
    await pick(juri, 'Kekompakan', value)
    await submit(juri)
    await juri.getByRole('link', { name: 'Semua peserta' }).click()
  }

  const penonton = await openPage(t, 1600, 900)
  await penonton.getByRole('link', { name: 'Piala Alur' }).click()
  const papan = penonton.getByRole('list', { name: 'Papan PBB Dasar' })
  await papan.waitFor()
  assert.equal(await papan.getByText('Belum diumumkan').count(), 2)
  await tab(panitia, 'Pengumuman')
  await panitia.getByRole('button', { name: 'Umumkan Pasukan Utara di PBB Dasar' }).click()
  await papan.getByText('90,000').waitFor()
  assert.doesNotMatch(await papan.innerText(), /84,000/)
  await panitia.getByRole('button', { name: 'Umumkan semua yang lengkap' }).click()
  await papan.getByText('84,000').waitFor()
  await panitia.getByRole('button', { name: 'Umumkan juara umum' }).click()
  await penonton.getByRole('button', { name: 'Juara umum' }).click()
  await penonton.getByRole('list', { name: 'Papan Juara umum' }).getByText('90,000').waitFor()

  await tab(panitia, 'Berita acara')
  await panitia.getByRole('button', { name: 'Sahkan hasil' }).click()
  await panitia.getByRole('dialog').getByRole('button', { name: 'Sahkan' }).click()
  const digest = await panitia.getByTestId('sidik').innerText()
  const [file] = await Promise.all([panitia.waitForEvent('download'), panitia.getByRole('link', { name: 'Unduh teks' }).click()])
  const path = await file.path()
  assert.match(readFileSync(path, 'utf8'), /JUARA UMUM\n1\. 0[12] Pasukan Utara \| 90,000 \(90\)/)

  await openMenu(penonton, 'Periksa')
  await penonton.getByLabel('Sidik SHA-256').fill(digest)
  await penonton.getByRole('button', { name: 'Periksa', exact: true }).click()
  await penonton.getByRole('heading', { name: 'Cocok dan berlaku' }).waitFor()
  await panitia.getByRole('button', { name: 'Batalkan' }).click()
  await panitia.getByLabel('Alasan').fill('Salah menulis tempat lomba')
  await panitia.getByRole('button', { name: 'Batalkan pengesahan' }).click()
  await panitia.getByText('Dibatalkan').first().waitFor()
  // Berkasnya sendiri dihitung sidiknya di peramban.
  await penonton.goto(`${ADDRESS}/#/periksa`)
  await penonton.getByLabel('Atau pilih berkas').setInputFiles(path)
  await penonton.getByRole('heading', { name: 'Sudah dibatalkan' }).waitFor()

  await tab(panitia, 'Riwayat')
  await panitia.getByText('Salah menulis tempat lomba').waitFor()
  await panitia.getByText('Kekompakan: 70 → 90').waitFor()
})

test('koneksi putus: juri tetap menilai, lalu nilainya terkirim sekali', async (t) => {
  const c = await contest('putus')
  const page = await openPage(t, 390, 800)
  await signIn(page, 'putus-1')
  await page.getByRole('link', { name: 'Pasukan putus 1' }).click()

  await page.context().setOffline(true)
  await pick(page, 'Kekompakan', 80)
  await pick(page, 'Kekompakan', 85)
  await pick(page, 'Sikap', 90)
  await page.getByText('3 nilai menunggu koneksi').waitFor()
  await page.getByRole('link', { name: 'Berikutnya (02)' }).click()
  await pick(page, 'Sikap', 75)
  assert.deepEqual(await saved(c), [])
  await page.context().setOffline(false)
  await page.getByText('Semua nilai tersimpan').waitFor()
  assert.deepEqual(await saved(c), ['Kekompakan: 80', 'Kekompakan: 80 → 85', 'Sikap: 90', 'Sikap: 75'])
})

test('jawaban server hilang di jalan: kiriman ulang tidak menggandakan nilai, juga setelah halaman dimuat ulang', async (t) => {
  const c = await contest('hilang')
  const page = await openPage(t, 390, 800)
  await signIn(page, 'hilang-1')
  await page.getByRole('link', { name: 'Pasukan hilang 1' }).click()
  let sent = 0
  await page.route('**/api/judge/scores', async (route) => {
    sent++
    await route.fetch()
    // Bila halamannya keburu dimuat ulang, permintaannya sudah tidak ada.
    await route.abort('connectionreset').catch(() => undefined)
  })
  await pick(page, 'Kekompakan', 95)
  await page.getByText('1 nilai menunggu koneksi').waitFor()
  await page.waitForTimeout(9_000)
  assert.ok(sent >= 2, `hanya terkirim ${sent} kali`)
  await page.reload()
  await page.getByText('1 nilai menunggu koneksi').waitFor()
  await page.unroute('**/api/judge/scores')
  await page.getByText('Semua nilai tersimpan').waitFor({ timeout: 15_000 })
  assert.deepEqual(await saved(c), ['Kekompakan: 95'])
})

test('sesi habis saat menilai: masuk lagi, dan nilai di HP ikut terkirim', async (t) => {
  const c = await contest('habis')
  const page = await openPage(t, 390, 800)
  await signIn(page, 'habis-1')
  await page.getByRole('link', { name: 'Pasukan habis 1' }).click()
  await page.context().clearCookies()
  await pick(page, 'Sikap', 65)
  await page.getByRole('link', { name: 'Masuk lagi' }).click()
  await page.getByLabel('Nama pengguna').fill('habis-1')
  await page.getByLabel('Kata sandi').fill(PASSWORD)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.getByText('Semua nilai tersimpan').waitFor({ timeout: 15_000 })
  assert.deepEqual(await saved(c), ['Sikap: 65'])
})

test('kunci lembar: juri tidak bisa mengubah sampai panitia membukanya dengan alasan', async (t) => {
  await contest('kunci', 1)
  const juri = await openPage(t, 390, 800)
  await signIn(juri, 'kunci-1')
  await juri.getByRole('link', { name: 'Pasukan kunci 1' }).click()
  await pick(juri, 'Kekompakan', 80)
  assert.ok(await juri.getByRole('button', { name: 'Isi semua aspek dulu' }).isDisabled())
  await pick(juri, 'Sikap', 80)
  await submit(juri)
  assert.ok(await juri.getByRole('button', { name: 'Kekompakan: 85' }).isDisabled())

  const panitia = await openPage(t)
  await signIn(panitia, ADMIN, ADMIN_PASSWORD)
  await panitia.getByRole('link', { name: 'Lomba kunci' }).click()
  await panitia.getByRole('button', { name: 'Buka kunci lembar Uji kunci-1 untuk Pasukan kunci 1' }).click()
  await panitia.getByLabel('Alasan').fill('Juri salah menekan')
  await panitia.getByRole('dialog').getByRole('button', { name: 'Buka kunci' }).click()
  await panitia.getByText('0 / 2').waitFor()
  await juri.getByRole('button', { name: 'Serahkan nilai' }).waitFor({ timeout: 15_000 })
  await pick(juri, 'Kekompakan', 100)
  await submit(juri)
})

test('operator mencatat pelanggaran dan memantau, tanpa menu hasil', async (t) => {
  const c = await contest('petugas', 1)
  await account('operator-uji', 'operator')
  const [first] = c.event.participants
  for (const { id } of c.event.categories[0].aspects) {
    await call(c.judges[0].cookie, 'POST', '/judge/scores', { key: crypto.randomUUID().replaceAll('-', ''), participant: first.id, aspect: id, value: 95 })
  }
  const page = await openPage(t)
  await signIn(page, 'operator-uji')
  await page.getByRole('link', { name: 'Lomba petugas' }).click()
  await page.getByText('2/2').waitFor()
  assert.deepEqual(await page.getByRole('navigation', { name: 'Bagian lomba' }).getByRole('link').allInnerTexts(), ['PESERTA', 'PANTAUAN', 'PENGURANGAN'])
  assert.doesNotMatch(await page.getByRole('main').innerText(), /95/)
  await tab(page, 'Pengurangan')
  await page.getByLabel('Dikurangi').fill('3')
  await page.getByLabel('Alasan').fill('Lewat batas waktu 12 detik')
  await page.getByRole('button', { name: 'Kurangi nilai' }).click()
  await page.getByText('−3').waitFor()
  await page.goto(`${ADDRESS}/#/lomba/${c.event.id}/rekap`)
  await page.getByText('Halaman ini tidak ada').waitFor()
})

test('sambungan langsung ditolak: papan tetap tampil dan dimuat ulang berkala', async (t) => {
  const c = await contest('penuh', 1)
  const page = await openPage(t, 390, 800)
  await page.route('**/live', (route) => route.fulfill({ status: 503, json: { detail: 'penuh' } }))
  await page.goto(`${ADDRESS}/#/papan/${c.event.id}`)
  await page.getByText('Dimuat ulang tiap 10 detik').waitFor()
  assert.equal(await page.getByText('Belum diumumkan').count(), 2)
  await page.unroute('**/live')
  await page.getByText('Langsung', { exact: true }).waitFor({ timeout: 15_000 })
})

test('ganti kata sandi dan tema', async (t) => {
  await account('juri-akun')
  const page = await openPage(t)
  await signIn(page, 'juri-akun')
  const theme = () => page.evaluate(() => document.documentElement.dataset.tema)
  const before = await theme()
  await page.getByRole('button', { name: /Pakai tema/ }).click()
  await page.reload()
  assert.notEqual(await theme(), before)
  await openMenu(page, 'Akun')
  await page.getByLabel('Kata sandi sekarang').fill(PASSWORD)
  await page.getByLabel('Kata sandi baru').fill('sandi-baru-uji')
  await page.getByRole('button', { name: 'Ganti kata sandi' }).click()
  await page.getByRole('status').filter({ hasText: 'Kata sandi diganti' }).waitFor()
  await page.getByRole('button', { name: 'Keluar', exact: true }).click()
  await page.getByRole('heading', { name: 'Papan skor' }).waitFor()
  await signIn(page, 'juri-akun', 'sandi-baru-uji')
})

test('bisa dipakai dengan papan ketik saja', async (t) => {
  const c = await contest('ketik', 1)
  const page = await openPage(t, 390, 800)
  await signIn(page, 'ketik-1')
  await page.getByRole('button', { name: 'Menu' }).focus()
  await page.keyboard.press('Enter')
  const drawer = page.getByRole('dialog', { name: 'Menu' })
  await drawer.waitFor()
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab')
    assert.ok(await drawer.evaluate((element) => element.contains(document.activeElement) || document.activeElement === document.body))
  }
  await page.keyboard.press('Escape')
  await drawer.waitFor({ state: 'detached' })

  await page.getByRole('link', { name: 'Pasukan ketik 1' }).focus()
  await page.keyboard.press('Enter')
  for (const aspect of ['Kekompakan', 'Sikap']) {
    await page.getByRole('button', { name: `${aspect}: 60` }).focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Space')
  }
  await page.getByText('Semua nilai tersimpan').waitFor()
  await page.getByRole('button', { name: 'Serahkan nilai' }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('dialog').waitFor()
  // Fokus awalnya di Batal, supaya Enter yang tertekan dua kali tidak langsung menyerahkan.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.getByText('Sudah diserahkan').waitFor()
  assert.deepEqual(await saved(c), ['Kekompakan: 65', 'Sikap: 65'])
})

test('tidak ada yang keluar layar, dan semua isian berlabel', async (t) => {
  const c = await contest('lebar', 4)
  const long = 'katayangsangatpanjangsekali'.repeat(2)
  const [first] = c.event.participants
  await call(c.admin.cookie, 'PUT', `/participants/${first.id}`, { number: 1, name: long, origin: long })
  for (const judge of c.judges) {
    const [{ aspects }] = await call(judge.cookie, 'GET', '/judge/sheets')
    for (const { id } of aspects) await call(judge.cookie, 'POST', '/judge/scores', { key: crypto.randomUUID().replaceAll('-', ''), participant: first.id, aspect: id, value: 95 })
    await call(judge.cookie, 'POST', '/judge/submit', { participant: first.id })
  }
  await call(c.admin.cookie, 'POST', `/categories/${c.event.categories[0].id}/announce`, { participant: null })
  await call(c.admin.cookie, 'POST', `/participants/${first.id}/deductions`, { category: c.event.categories[0].id, kind: 'time', points: 5, reason: long })
  await call(c.admin.cookie, 'PUT', `/participants/${c.event.participants[1].id}/absent`, { absent: true, reason: 'Tidak hadir' })
  await call(c.admin.cookie, 'POST', `/events/${c.event.id}/seal`)

  const staff = ['susunan', 'peserta', 'pantauan', 'pengurangan', 'rekap', 'pengumuman', 'berita-acara', 'riwayat'].map((name) => `lomba/${c.event.id}/${name}`)
  for (const width of [360, 768, 1280]) {
    const check = async (page, path) => {
      await page.goto(`${ADDRESS}/#/${path}`)
      await page.waitForTimeout(250)
      const { overflow, unlabeled } = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - innerWidth,
        unlabeled: [...document.querySelectorAll('input, select, textarea')].filter((field) => !field.labels?.length && !field.ariaLabel).length,
      }))
      assert.deepEqual({ overflow, unlabeled }, { overflow: 0, unlabeled: 0 }, `${path} pada lebar ${width}`)
    }
    const guest = await openPage(t, width)
    for (const path of ['', `papan/${c.event.id}`, 'periksa', 'bantuan', 'masuk', 'aktifkan']) await check(guest, path)
    const panitia = await openPage(t, width)
    await signIn(panitia, ADMIN, ADMIN_PASSWORD)
    for (const path of ['lomba', ...staff, 'pengguna', 'akun']) await check(panitia, path)
    await panitia.goto(`${ADDRESS}/#/lomba/${c.event.id}/berita-acara`)
    await panitia.getByRole('button', { name: 'Buka' }).click()
    await panitia.getByTestId('sidik').waitFor()
    assert.ok(await panitia.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `isi berita acara pada lebar ${width}`)
  }
})

test('contoh papan di terminal', async () => {
  const c = await contest('terminal', 1)
  const run = (...args) => spawnSync(process.execPath, ['contoh/papan-terminal.js', ...args], { env: { ...process.env, ALAMAT: ADDRESS }, encoding: 'utf8' })
  assert.match(run().stdout, /2027-02-14 {2}Lomba terminal/)
  assert.match(run(String(c.event.id), '--sekali').stdout, /PBB DASAR\n {2}- {2}belum +01 Pasukan terminal 1/)
  assert.deepEqual([run('999').status, run('999').stderr.trim().split('\n').at(-1)], [1, 'Lomba tidak ditemukan.'])
})
