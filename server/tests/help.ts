/** Alat bantu pengujian: aplikasi sungguhan di port acak dengan basis data di memori. */
import { randomBytes } from 'node:crypto'
import { request, type IncomingHttpHeaders, type RequestOptions } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { TestContext } from 'node:test'
import type { Aspect, Category, EventDetail, EventSummary, Method, Participant } from '../../shared/api.ts'
import type { Role, User } from '../../shared/base.ts'
import { build, type App } from '../src/app.ts'
import { createUser, setPassword } from '../src/base/accounts.ts'
import { loadSettings, type Settings } from '../src/settings.ts'

export const PASSWORD = 'kata-sandi-uji'

export interface Answer<T = any> {
  status: number
  headers: IncomingHttpHeaders
  body: T
}

/** Permintaan mentah, supaya header seperti Host bisa dipalsukan. */
export function send(port: number, options: RequestOptions, body?: string | Buffer): Promise<Answer<string>> {
  return new Promise((resolve, reject) => {
    const outgoing = request({ host: '127.0.0.1', port, ...options }, (incoming) => {
      let text = ''
      incoming.setEncoding('utf8').on('data', (chunk) => (text += chunk))
      incoming.on('end', () => resolve({ status: incoming.statusCode!, headers: incoming.headers, body: text }))
      incoming.on('error', reject)
    })
    outgoing.on('error', reject)
    outgoing.end(body)
  })
}

export class Client {
  readonly port: number
  cookie = ''

  constructor(port: number) {
    this.port = port
  }

  async call<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Answer<T>> {
    const content = method === 'GET' ? '' : JSON.stringify(body ?? {})
    const answer = await send(this.port, {
      method,
      path: `/api${path}`,
      headers: {
        Cookie: this.cookie,
        'X-Requested-With': 'paski',
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(content),
        ...headers,
      },
    }, content)
    const cookie = answer.headers['set-cookie']?.[0]
    if (cookie) this.cookie = cookie.split(';')[0]!
    return { ...answer, body: answer.body && JSON.parse(answer.body) }
  }

  get = <T = any>(path: string) => this.call<T>('GET', path)
  post = <T = any>(path: string, body?: unknown) => this.call<T>('POST', path, body)
  put = <T = any>(path: string, body: unknown) => this.call<T>('PUT', path, body)
  remove = <T = any>(path: string) => this.call<T>('DELETE', path)
}

export type Person = Client & { user: User }

export interface TestApp extends App {
  port: number
  guest(): Client
  /** Buat akun langsung di basis data, lalu masuk. */
  signIn(username: string, role?: Role): Promise<Person>
}

export async function start(t: TestContext, changes: Partial<Settings> = {}): Promise<TestApp> {
  const app = build({ ...loadSettings({}), databasePath: ':memory:', ...changes })
  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve))
  const { port } = app.server.address() as AddressInfo
  t.after(() => {
    app.close()
    app.server.closeAllConnections()
  })
  return {
    ...app,
    port,
    guest: () => new Client(port),
    async signIn(username, role = 'judge') {
      const user = createUser(app.db, username, `Uji ${username}`, role)
      await setPassword(app.db, user.id, PASSWORD)
      const client = new Client(port)
      const answer = await client.post<User>('/auth/login', { username, password: PASSWORD })
      if (answer.status !== 200) throw new Error(`Gagal masuk: ${answer.status}`)
      return Object.assign(client, { user: answer.body })
    },
  }
}

export async function ok<T>(answer: Promise<Answer<T>>): Promise<T> {
  const { status, body } = await answer
  if (status >= 300) throw new Error(`${status}: ${JSON.stringify(body)}`)
  return body
}

export const newKey = () => randomBytes(16).toString('hex')

export interface Contest {
  app: TestApp
  admin: Person
  operator: Person
  judges: Person[]
  event: EventDetail
  /** Isi satu nilai sebagai juri ke-`judge`. Semua nomor dihitung dari nol. */
  score(judge: number, participant: number, aspect: number, value: number): Promise<Answer>
  /** Isi semua aspek seorang peserta, `values[juri][aspek]`, lalu serahkan. */
  sheet(participant: number, values: number[][]): Promise<void>
}

export interface Plan {
  method?: Method
  judges?: number
  teams?: number
  /** Bobot kategori, lalu bobot aspeknya. */
  categories?: { weight: number; aspects: number[] }[]
}

/** Lomba yang sudah dibuka: semua juri menilai semua aspek, dengan nilai 0–100 kelipatan 5. */
export async function contest(t: TestContext, plan: Plan = {}): Promise<Contest> {
  const { method = 'mean', judges: judgeCount = 2, teams = 2, categories = [{ weight: 1, aspects: [1] }] } = plan
  const app = await start(t)
  const admin = await app.signIn('panitia', 'admin')
  const operator = await app.signIn('operator', 'operator')
  const judges = await Promise.all(Array.from({ length: judgeCount }, (_, i) => app.signIn(`juri-${i + 1}`)))
  const { id } = await ok(admin.post<EventSummary>('/events', { name: 'Lomba Uji', place: 'Lapangan', held_on: '2027-02-14', method }))
  for (const [i, { weight, aspects }] of categories.entries()) {
    const category = await ok(admin.post<Category>(`/events/${id}/categories`, { name: `Kategori ${i + 1}`, weight }))
    for (const [j, aspectWeight] of aspects.entries()) {
      const body = { name: `Aspek ${i + 1}.${j + 1}`, weight: aspectWeight, min: 0, max: 100, step: 5 }
      const aspect = await ok(admin.post<Aspect>(`/categories/${category.id}/aspects`, body))
      for (const { user } of judges) await ok(admin.put(`/aspects/${aspect.id}/judges/${user.id}`, {}))
    }
  }
  for (let number = 1; number <= teams; number++) {
    await ok(operator.post<Participant>(`/events/${id}/participants`, { number, name: `Pasukan ${number}`, origin: 'Sekolah Uji' }))
  }
  await ok(admin.post(`/events/${id}/open`))
  const event = await ok(admin.get<EventDetail>(`/events/${id}`))
  const aspects = event.categories.flatMap((category) => category.aspects)

  const score: Contest['score'] = (judge, participant, aspect, value) => judges[judge]!.post('/judge/scores', {
    key: newKey(), participant: event.participants[participant]!.id, aspect: aspects[aspect]!.id, value,
  })
  return {
    app, admin, operator, judges, event, score,
    async sheet(participant, values) {
      for (const [judge, row] of values.entries()) {
        for (const [aspect, value] of row.entries()) await ok(score(judge, participant, aspect, value))
        await ok(judges[judge]!.post('/judge/submit', { participant: event.participants[participant]!.id }))
      }
    },
  }
}
