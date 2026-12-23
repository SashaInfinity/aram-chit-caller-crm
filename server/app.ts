/**
 * Small self-hosted backend: Node's built-in HTTP server and SQLite, no other packages.
 * It reuses src/core, so permissions, consent rules and the audit chain are the same as in the demo,
 * but here they are enforced away from the browser.
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { AppError, appendAudit, type Command, execute, visibleCall } from '../src/core/engine.ts'
import { can } from '../src/core/permissions.ts'
import { project } from '../src/core/project.ts'
import type { AppState, Role } from '../src/core/types.ts'
import { emptyState } from '../src/data/seed.ts'

const HOUR = 3_600_000, SESSION = 10 * HOUR, MAX_AUDIO = 15 * 1024 * 1024
const AUDIO_TYPES = ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm', 'audio/flac']
const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.json': 'application/json' }
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const hashPassword = (password: string, salt: Buffer) => scryptSync(password.normalize('NFKC'), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })

export class Store {
  db: DatabaseSync
  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS audit (seq INTEGER PRIMARY KEY, json TEXT NOT NULL);
      CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT, 'audit is append-only'); END;
      CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT, 'audit is append-only'); END;
      CREATE TABLE IF NOT EXISTS login (user_id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, salt BLOB NOT NULL, hash BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS session (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS audio (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL, bytes BLOB NOT NULL, at INTEGER NOT NULL);`)
  }
  state(): AppState | null {
    const r = this.db.prepare('SELECT json FROM state WHERE id = 1').get() as { json: string } | undefined
    if (!r) return null
    const s = JSON.parse(r.json) as AppState
    s.audit = (this.db.prepare('SELECT json FROM audit ORDER BY seq').all() as { json: string }[]).map((x) => JSON.parse(x.json)); return s
  }
  save(s: AppState): void {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const last = (this.db.prepare('SELECT COALESCE(MAX(seq), 0) AS n FROM audit').get() as { n: number }).n
      const add = this.db.prepare('INSERT INTO audit (seq, json) VALUES (?, ?)'); for (const e of s.audit) if (e.seq > last) add.run(e.seq, JSON.stringify(e))
      this.db.prepare('INSERT INTO state (id, json) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET json = excluded.json').run(JSON.stringify({ ...s, audit: [] }))
      // Recordings that no call points to are removed, which is how consent withdrawal, erasure and retention delete audio.
      const keep = new Set(s.calls.flatMap((c) => (c.audio ? [c.audio.src.replace('server:', '')] : [])))
      for (const a of this.db.prepare('SELECT id, at FROM audio').all() as { id: string; at: number }[]) if (!keep.has(a.id) && (a.at < Date.now() - HOUR || a.at < 0)) this.db.prepare('DELETE FROM audio WHERE id = ?').run(a.id)
      this.db.exec('COMMIT')
    } catch (e) { this.db.exec('ROLLBACK'); throw e }
  }
  /** Marks audio as attached, so it is deleted at once (not after the one-hour upload grace) when its call lets go of it. */
  attach(src: string): void { this.db.prepare('UPDATE audio SET at = -1 WHERE id = ?').run(src.replace('server:', '')) }
  addUser(name: string, role: Role, password: string): string {
    if (password.length < 12) throw new Error('Use a password of at least 12 characters.')
    if (this.db.prepare('SELECT 1 FROM login WHERE name = ?').get(name)) throw new Error('A user with this name already exists.')
    let s = this.state(); let id = 'u1'
    if (!s) { if (role !== 'owner') throw new Error('Create an owner first.'); s = emptyState(Date.now(), name) }
    else { id = `u_${randomBytes(6).toString('hex')}`; s.users.push({ id, name, role, active: true, hue: (s.users.length % 6) + 1 }); appendAudit(s, Date.now(), 'system', 'user.add', id, role) }
    this.save(s); const salt = randomBytes(16)
    this.db.prepare('INSERT INTO login (user_id, name, salt, hash) VALUES (?, ?, ?, ?)').run(id, name, salt, hashPassword(password, salt)); return id
  }
}

export function createApp(store: Store, staticDir: string, opts: { secureCookie?: boolean } = {}): Server {
  const fails = new Map<string, { n: number; until: number }>(); const root = resolve(staticDir); const cookie = opts.secureCookie ? '__Host-aram' : 'aram'
  const dummySalt = randomBytes(16)
  const send = (res: ServerResponse, code: number, body: unknown, headers: Record<string, string> = {}) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }); res.end(JSON.stringify(body)) }
  const setCookie = (v: string, age: number) => `${cookie}=${v}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${opts.secureCookie ? '; Secure' : ''}`
  const token = (req: IncomingMessage) => (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${cookie}=`))?.slice(cookie.length + 1) ?? ''
  const user = (req: IncomingMessage): { id: string; state: AppState } | null => {
    const t = token(req); if (!t) return null
    const r = store.db.prepare('SELECT user_id, expires FROM session WHERE token = ?').get(sha(t)) as { user_id: string; expires: number } | undefined
    if (!r || r.expires < Date.now()) return null
    const state = store.state(); return state?.users.some((u) => u.id === r.user_id && u.active) ? { id: r.user_id, state } : null
  }
  const read = (req: IncomingMessage, max: number) => new Promise<Buffer>((ok, no) => {
    const parts: Buffer[] = []; let n = 0; let over = false
    req.on('data', (b: Buffer) => { n += b.length; if (n > max) { over = true; parts.length = 0 } else if (!over) parts.push(b) }); req.on('end', () => (over ? no(new AppError('invalid', 'That upload is too large.')) : ok(Buffer.concat(parts)))); req.on('error', no)
  })
  const view = (state: AppState, actorId: string) => ({ state: project(state, actorId), actorId })

  const api = async (req: IncomingMessage, res: ServerResponse, path: string) => {
    if (req.method === 'POST') {
      // Cross-site pages can't set this header or fake Origin, and the cookie is SameSite=Strict.
      const o = req.headers.origin
      if (req.headers['x-requested-with'] !== 'aram-crm' || (o && new URL(o).host !== req.headers.host)) return send(res, 403, { error: 'This request was blocked.' })
    }
    if (path === '/api/login' && req.method === 'POST') {
      const b = JSON.parse((await read(req, 4096)).toString()) as { name?: unknown; password?: unknown }; const name = String(b.name ?? '').slice(0, 80), key = `${req.socket.remoteAddress}|${name.toLowerCase()}`
      const f = fails.get(key); if (f && f.n >= 5 && f.until > Date.now()) return send(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' })
      const r = store.db.prepare('SELECT user_id, salt, hash FROM login WHERE name = ?').get(name) as { user_id: string; salt: Uint8Array; hash: Uint8Array } | undefined
      const got = hashPassword(String(b.password ?? '').slice(0, 200), r ? Buffer.from(r.salt) : dummySalt); const state = store.state()
      if (!r || !timingSafeEqual(got, Buffer.from(r.hash)) || !state?.users.some((u) => u.id === r.user_id && u.active)) {
        if (fails.size > 5000) fails.clear()
        fails.set(key, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + HOUR / 4 }); return send(res, 401, { error: 'That name and password do not match.' })
      }
      fails.delete(key); const t = randomBytes(32).toString('base64url')
      store.db.prepare('DELETE FROM session WHERE expires < ?').run(Date.now()); store.db.prepare('INSERT INTO session (token, user_id, expires) VALUES (?, ?, ?)').run(sha(t), r.user_id, Date.now() + SESSION)
      appendAudit(state, Date.now(), r.user_id, 'session.login', r.user_id); store.save(state)
      return send(res, 200, view(state, r.user_id), { 'set-cookie': setCookie(t, SESSION / 1000) })
    }
    const me = user(req); if (!me) return send(res, 401, { error: 'Sign in to continue.' })
    if (path === '/api/logout' && req.method === 'POST') { store.db.prepare('DELETE FROM session WHERE token = ?').run(sha(token(req))); return send(res, 200, { ok: true }, { 'set-cookie': setCookie('', 0) }) }
    if (path === '/api/state' && req.method === 'GET') {
      const r = execute(me.state, me.id, { type: 'system.sweep' }, Date.now()); if (r.state !== me.state) store.save(r.state)
      return send(res, 200, view(r.state, me.id))
    }
    if (path === '/api/command' && req.method === 'POST') {
      const cmd = JSON.parse((await read(req, 128 * 1024)).toString()) as Command
      // Other commands may have run while this body was arriving, so load the state again before changing it.
      const me = user(req); if (!me) return send(res, 401, { error: 'Sign in to continue.' })
      if (cmd?.type === 'user.add') throw new AppError('invalid', 'Add team members on the server with: npm run server:user')
      if (cmd?.type === 'call.log' && cmd.audio && !(typeof cmd.audio.src === 'string' && store.db.prepare('SELECT 1 FROM audio WHERE id = ? AND user_id = ? AND at > 0').get(cmd.audio.src.replace('server:', ''), me.id))) throw new AppError('invalid', 'Upload the recording first.')
      const r = execute(me.state, me.id, cmd, Date.now())
      if (cmd.type === 'call.log' && cmd.audio) store.attach(cmd.audio.src)
      store.save(r.state); return send(res, 200, { ...view(r.state, me.id), message: r.message, id: r.id })
    }
    if (path === '/api/audio' && req.method === 'POST') {
      if (!can(me.state, me.id, 'calls.log')) throw new AppError('forbidden', "Your role can't add recordings.")
      const type = String(req.headers['content-type'] ?? '').split(';')[0]; if (!AUDIO_TYPES.includes(type)) throw new AppError('invalid', 'Choose an audio file, such as MP3, M4A or WAV.')
      const bytes = await read(req, MAX_AUDIO), id = randomBytes(16).toString('hex'); store.db.prepare('INSERT INTO audio (id, user_id, type, bytes, at) VALUES (?, ?, ?, ?, ?)').run(id, me.id, type, bytes, Date.now()); return send(res, 200, { id })
    }
    const m = path.match(/^\/api\/audio\/([a-f0-9]{32})$/)
    if (m && req.method === 'GET') {
      const c = me.state.calls.find((x) => x.audio?.src === `server:${m[1]}`); const a = store.db.prepare('SELECT type, bytes FROM audio WHERE id = ?').get(m[1]) as { type: string; bytes: Uint8Array } | undefined
      if (!c || !a || !visibleCall(me.state, me.id, c) || !can(me.state, me.id, 'calls.listen')) throw new AppError('not_found', 'That recording was not found.')
      const n = a.bytes.length, g = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/); const from = g ? Number(g[1]) : 0, to = g?.[2] ? Math.min(Number(g[2]), n - 1) : n - 1
      if (from > to) { res.writeHead(416, { 'content-range': `bytes */${n}` }); return res.end() }
      res.writeHead(g ? 206 : 200, { 'content-type': a.type, 'accept-ranges': 'bytes', 'content-length': to - from + 1, 'cache-control': 'private, no-store', ...(g ? { 'content-range': `bytes ${from}-${to}/${n}` } : {}) }); return res.end(Buffer.from(a.bytes).subarray(from, to + 1))
    }
    return send(res, 404, { error: 'Not found.' })
  }

  return createServer((req, res) => {
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('x-frame-options', 'DENY'); res.setHeader('referrer-policy', 'no-referrer'); res.setHeader('cross-origin-opener-policy', 'same-origin'); res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=()')
    res.setHeader('content-security-policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    if (opts.secureCookie) res.setHeader('strict-transport-security', 'max-age=31536000')
    let path: string; try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname) } catch { res.writeHead(400); return res.end() }
    if (path.startsWith('/api/')) return void api(req, res, path).catch((e) => {
      if (res.headersSent) return res.end()
      if (e instanceof AppError) return send(res, e.code === 'forbidden' ? 403 : e.code === 'not_found' ? 404 : 400, { error: e.message })
      if (e instanceof SyntaxError || e instanceof TypeError) return send(res, 400, { error: 'That request was not understood.' })
      console.error('request failed:', (e as Error).message); return send(res, 500, { error: 'Something went wrong on the server. Try again.' })
    })
    const file = resolve(join(root, path === '/' ? 'index.html' : path))
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found') }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' }); createReadStream(file).pipe(res)
  })
}
