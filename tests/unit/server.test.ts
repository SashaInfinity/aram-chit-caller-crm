import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { request as rawRequest } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp, Store } from '../../server/app.ts'
import { verifyAudit } from '../../src/core/engine.ts'

const PW = 'test-only-password'
let dir: string, base: string, store: Store, server: ReturnType<typeof createApp>; const jar: Record<string, string> = {}
const post = (path: string, body: unknown, who?: string, headers: Record<string, string> = {}) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'aram-crm', ...(who ? { cookie: jar[who] } : {}), ...headers }, body: body instanceof Uint8Array ? (body as BodyInit) : JSON.stringify(body) })
const cmd = async (who: string, c: unknown) => { const r = await post('/api/command', c, who); return { status: r.status, body: await r.json() } }
const login = async (name: string) => { const r = await post('/api/login', { name, password: PW }); jar[name] = r.headers.getSetCookie()[0].split(';')[0]; return r }

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'aram-')); writeFileSync(join(dir, 'secret.txt'), 'secret'); const web = join(dir, 'web'); (await import('node:fs')).mkdirSync(web); writeFileSync(join(web, 'index.html'), '<p>ok')
  store = new Store(join(dir, 't.sqlite')); store.addUser('Owner', 'owner', PW); store.addUser('Cal', 'caller', PW); store.addUser('Dee', 'caller', PW); store.addUser('Aud', 'auditor', PW)
  server = createApp(store, web); await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  for (const n of ['Owner', 'Cal', 'Dee', 'Aud']) expect((await login(n)).status).toBe(200)
})
afterAll(async () => { await new Promise((ok) => server.close(ok)); store.db.close(); rmSync(dir, { recursive: true, force: true }) })

describe('server security', () => {
  it('needs a session and sets a safe cookie and headers', async () => {
    const r = await fetch(`${base}/api/state`); expect(r.status).toBe(401); expect(r.headers.get('content-security-policy')).toContain("frame-ancestors 'none'"); expect(r.headers.get('x-content-type-options')).toBe('nosniff')
    expect((await login('Owner')).headers.getSetCookie()[0]).toMatch(/HttpOnly; SameSite=Strict/); expect((await fetch(`${base}/api/state`, { headers: { cookie: 'aram=forged' } })).status).toBe(401)
  })
  it('blocks cross-site posts', async () => {
    expect((await post('/api/command', { type: 'system.sweep' }, 'Owner', { 'x-requested-with': '' })).status).toBe(403); expect((await post('/api/command', { type: 'system.sweep' }, 'Owner', { origin: 'https://evil.example' })).status).toBe(403)
  })
  it('limits password guessing and hides which names exist', async () => {
    const a = await post('/api/login', { name: 'Dee', password: 'wrong' }), b = await post('/api/login', { name: 'Ghost', password: 'wrong' }); expect(await a.json()).toEqual(await b.json())
    for (let i = 0; i < 4; i++) await post('/api/login', { name: 'Dee', password: 'wrong' }); expect((await post('/api/login', { name: 'Dee', password: PW })).status).toBe(429)
  })
  it('does not serve files outside the web folder', async () => {
    const get = (path: string) => new Promise<{ status: number; text: string }>((ok) => { const u = new URL(base); rawRequest({ host: u.hostname, port: u.port, path }, (r) => { let t = ''; r.on('data', (d) => { t += d }); r.on('end', () => ok({ status: r.statusCode!, text: t })) }).end() })
    expect((await get('/')).status).toBe(200); for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%5csecret.txt', '/..%2fsecret.txt', '/%00', '/%']) { const r = await get(p); expect(r.status).toBeGreaterThanOrEqual(400); expect(r.text).not.toContain('secret') }
  })
  it('stores only hashes of passwords and sessions', () => {
    const j = JSON.stringify([store.db.prepare('SELECT * FROM login').all(), store.db.prepare('SELECT * FROM session').all()]); expect(j).not.toContain(PW); expect(j).not.toContain(jar.Owner.split('=')[1])
  })
  it('rejects malformed input without failing', async () => {
    for (const b of [null, 5, {}, { type: 'person.tag' }, { type: '__proto__' }, { type: 'person.update', id: 'x' }]) expect((await post('/api/command', b, 'Owner')).status).toBeLessThan(500)
    expect((await post('/api/command', { type: 'person.note', text: 'x'.repeat(200_000) }, 'Owner')).status).toBe(400)
  })
})

describe('server rules', () => {
  const P = { type: 'person.create', name: 'Test Person', phone: '+91 00000 55555', kind: 'lead', language: 'ta', source: 'Walk-in', area: '', followUpConsent: true }
  it('separates callers, hides numbers from auditors, and protects recordings', async () => {
    const p = await cmd('Cal', P); expect(p.status).toBe(200); const id = p.body.id
    const up = await post('/api/audio', new Uint8Array(4000).fill(7), 'Cal', { 'content-type': 'audio/mpeg' }); const audio = (await up.json()).id
    expect((await post('/api/audio', new Uint8Array(9), 'Cal', { 'content-type': 'text/html' })).status).toBe(400); expect((await post('/api/audio', new Uint8Array(9), 'Aud', { 'content-type': 'audio/mpeg' })).status).toBe(403)
    const call = { type: 'call.log', personId: id, direction: 'inbound', status: 'completed', at: Date.now(), duration: 9, consent: 'granted', transcript: 'Agent: May we record?\nCaller: Yes, thank you.', audio: { src: `server:${audio}`, peaks: [1] } }
    expect((await cmd('Dee', { ...call, audio: null })).status).toBe(404); expect((await cmd('Dee', call)).status).toBe(400); expect((await cmd('Cal', { ...call, consent: 'declined' })).status).toBe(400); expect((await cmd('Owner', call)).status).toBe(400)
    const c = await cmd('Cal', call); expect(c.status).toBe(200); expect((await cmd('Cal', call)).status).toBe(400)
    const play = (who: string, h = {}) => fetch(`${base}/api/audio/${audio}`, { headers: { cookie: jar[who], ...h } })
    expect((await play('Cal')).status).toBe(200); const part = await play('Owner', { range: 'bytes=10-19' }); expect(part.status).toBe(206); expect((await part.arrayBuffer()).byteLength).toBe(10)
    expect((await play('Dee')).status).toBe(404); expect((await play('Aud')).status).toBe(404)
    const see = async (who: string) => (await fetch(`${base}/api/state`, { headers: { cookie: jar[who] } })).text(); expect(await see('Dee')).not.toContain('Test Person'); const aud = await see('Aud'); expect(aud).not.toContain('55555'); expect(aud).not.toContain('May we record')
    expect((await cmd('Cal', { type: 'analysis.approve', id: c.body.id })).status).toBe(403)
    expect((await cmd('Cal', { type: 'person.consent', id, status: 'withdrawn', method: 'x' })).status).toBe(200); expect((await play('Cal')).status).toBe(404); expect(store.db.prepare('SELECT COUNT(*) AS n FROM audio').get()).toEqual({ n: 0 })
  })
  it('keeps every change when commands arrive together', async () => {
    const phones = Array.from({ length: 12 }, (_, i) => `+91 00000 7${String(1000 + i)}`); const r = await Promise.all(phones.map((phone) => cmd('Owner', { ...P, name: phone, phone }))); expect(r.every((x) => x.status === 200)).toBe(true)
    const s = store.state()!; expect(phones.every((x) => s.people.some((p) => p.phone === x))).toBe(true); expect(verifyAudit(s.audit)).toBeNull()
  })
  it('keeps the audit table append-only', () => { expect(() => store.db.exec('DELETE FROM audit')).toThrow(/append-only/); expect(() => store.db.exec("UPDATE audit SET json = '{}'")).toThrow(/append-only/) })
  it('ends access at once when a user is switched off, and on sign-out', async () => {
    const id = store.state()!.users.find((u) => u.name === 'Cal')!.id; expect((await cmd('Owner', { type: 'user.set', id, active: false })).status).toBe(200); expect((await fetch(`${base}/api/state`, { headers: { cookie: jar.Cal } })).status).toBe(401)
    await post('/api/logout', {}, 'Owner'); expect((await fetch(`${base}/api/state`, { headers: { cookie: jar.Owner } })).status).toBe(401)
  })
  it('refuses short passwords and repeated names', () => { expect(() => store.addUser('X', 'caller', 'short')).toThrow(); expect(() => store.addUser('owner', 'caller', PW)).toThrow(/already exists/) })
})
