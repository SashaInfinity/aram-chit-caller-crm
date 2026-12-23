import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import { pruneAudio } from './blobs.ts'
import { type Command, execute, verifyAudit } from './core/engine.ts'
import { can } from './core/permissions.ts'
import { project } from './core/project.ts'
import type { AppState, Permission, User } from './core/types.ts'
import { seed } from './data/seed.ts'

/** 'local' = the public demo, all data in this browser. 'server' = the self-hosted build (npm run build:server). */
export const BACKEND: 'local' | 'server' = import.meta.env.VITE_BACKEND === 'server' ? 'server' : 'local'
const KEY = 'aram-crm-state-v1', WHO = 'aram-crm-user-v1'

interface Snap { state: AppState | null; actorId: string | null; ready: boolean }
let snap: Snap = { state: null, actorId: null, ready: false }
const subs = new Set<() => void>()
const set = (n: Partial<Snap>) => { snap = { ...snap, ...n }; subs.forEach((f) => f()) }

let toasts: { id: number; text: string; bad: boolean }[] = []
const toastSubs = new Set<() => void>()
export function toast(text: string, bad = false) {
  const id = Date.now() + Math.random(); toasts = [...toasts.slice(-2), { id, text, bad }]; toastSubs.forEach((f) => f())
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); toastSubs.forEach((f) => f()) }, bad ? 6500 : 3800)
}
export const useToasts = () => useSyncExternalStore((f) => { toastSubs.add(f); return () => toastSubs.delete(f) }, () => toasts)

const valid = (x: unknown): x is AppState => {
  const s = x as AppState
  return !!s && s.version === 1 && [s.users, s.people, s.calls, s.tasks, s.segments, s.workflows, s.runs, s.connectors, s.audit].every(Array.isArray) && !!s.roles?.owner && !!s.org
}
function save(state: AppState): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true } catch { toast('This browser is out of storage, so the last change is not saved.', true); return false }
}
function loadLocal(): AppState {
  const raw = localStorage.getItem(KEY)
  if (raw) { try { const s = JSON.parse(raw); if (valid(s)) return s } catch { /* fall through to fresh data */ } toast('Saved data was damaged, so the demo was reset.', true) }
  const s = seed(Date.now()); save(s); return s
}
async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`./api/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'aram-crm' }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({ error: 'The server did not answer. Try again.' }))
  if (r.status === 401) set({ state: null, actorId: null })
  if (!r.ok) throw new Error(j.error ?? 'Something went wrong. Try again.')
  return j as T
}
type Remote = { state: AppState; actorId: string; message?: string; id?: string }

export async function start() {
  if (BACKEND === 'server') {
    try { const r = await api<Remote>('state'); set({ state: r.state, actorId: r.actorId, ready: true }) } catch { set({ ready: true }) }
    setInterval(() => { if (snap.actorId && !document.hidden) api<Remote>('state').then((r) => set({ state: r.state })).catch(() => {}) }, 20_000)
    return
  }
  const state = loadLocal(); const who = localStorage.getItem(WHO)
  set({ state, actorId: state.users.some((u) => u.id === who && u.active) ? who : null, ready: true })
  addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue) { try { const s = JSON.parse(e.newValue); if (valid(s)) set({ state: s }) } catch { /* ignore */ } }
  })
  const sweep = () => { if (!snap.actorId) return; const r = execute(snap.state!, snap.actorId, { type: 'system.sweep' }, Date.now()); if (r.state !== snap.state) commit(r.state) }
  sweep(); setInterval(sweep, 10 * 60_000)
}
function commit(state: AppState) {
  save(state); set({ state })
  void pruneAudio(new Set(state.calls.flatMap((c) => (c.audio ? [c.audio.src] : [])))).catch(() => {})
}

export async function dispatch(cmd: Command, quiet = false): Promise<{ ok: boolean; id?: string; error?: string }> {
  try {
    if (BACKEND === 'server') { const r = await api<Remote>('command', cmd); set({ state: r.state }); if (!quiet) toast(r.message!); return { ok: true, id: r.id } }
    const r = execute(snap.state!, snap.actorId!, cmd, Date.now()); commit(r.state); if (!quiet) toast(r.message); return { ok: true, id: r.id }
  } catch (e) { const error = e instanceof Error ? e.message : 'Something went wrong.'; if (!quiet) toast(error, true); return { ok: false, error } }
}
export function switchUser(id: string | null) { if (id) localStorage.setItem(WHO, id); else localStorage.removeItem(WHO); set({ actorId: id }) }
export async function login(name: string, password: string) { const r = await api<Remote>('login', { name, password }); set({ state: r.state, actorId: r.actorId }) }
export async function logout() { if (BACKEND === 'server') { await api('logout', {}).catch(() => {}); set({ state: null, actorId: null }) } else switchUser(null) }
export function resetDemo() { commit(seed(Date.now())); toast('Demo data restored') }
export const backup = () => JSON.stringify(snap.state, null, 1)
export function restore(text: string): boolean {
  try {
    const s = JSON.parse(text); if (!valid(s)) throw new Error('This is not a backup from this app.')
    if (verifyAudit(s.audit) !== null) throw new Error('The audit log in this backup was altered, so it was not restored.')
    if (!s.users.some((u: User) => u.id === snap.actorId && u.active)) throw new Error('Your user is not in this backup.')
    commit(s); toast('Backup restored'); return true
  } catch (e) { toast(e instanceof SyntaxError ? 'This file is not a valid backup.' : (e as Error).message, true); return false }
}
/** Demo only: usable without signing in, to list the demo users. */
export const useSnap = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => snap)

export interface App { s: AppState; me: User; can: (p: Permission) => boolean; now: number }
export const Ctx = createContext<App | null>(null)
export const useApp = () => useContext(Ctx)!
export function useAppValue(now: number): App | null {
  const { state, actorId } = useSnap()
  return useMemo(() => {
    const me = state?.users.find((u) => u.id === actorId); if (!state || !me) return null
    // The server has already projected its state for this user.
    return { s: BACKEND === 'server' ? state : project(state, me.id), me, can: (p) => can(state, me.id, p), now }
  }, [state, actorId, now])
}
