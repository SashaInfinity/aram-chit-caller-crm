/** Uploaded recordings stay in this browser's IndexedDB (demo) or go to the server (self-hosted). */
import { BACKEND } from './store.ts'

const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('aram-crm-audio', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('audio'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
})
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try { return await new Promise<T>((ok, no) => { const r = f(db.transaction('audio', mode).objectStore('audio')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }) } finally { db.close() }
}

export async function saveAudio(file: Blob): Promise<string> {
  if (BACKEND === 'server') {
    const r = await fetch('./api/audio', { method: 'POST', headers: { 'content-type': file.type, 'x-requested-with': 'aram-crm' }, body: file })
    const j = await r.json(); if (!r.ok) throw new Error(j.error); return `server:${j.id}`
  }
  const id = crypto.randomUUID(); await tx('readwrite', (s) => s.put(file, id)); return `blob-store:${id}`
}
export async function audioUrl(src: string): Promise<{ url: string; revoke?: boolean }> {
  if (src.startsWith('server:')) return { url: `./api/audio/${src.slice(7)}` }
  if (!src.startsWith('blob-store:')) return { url: `./${src}` }
  const b = await tx<Blob | undefined>('readonly', (s) => s.get(src.slice(11)))
  if (!b) throw new Error('This recording is not stored in this browser.')
  return { url: URL.createObjectURL(b), revoke: true }
}
/** Deletes stored recordings that no call points to any more (consent withdrawn, retention, erasure, reset). */
export async function pruneAudio(keep: Set<string>): Promise<void> {
  if (BACKEND === 'server') return
  const keys = await tx('readonly', (s) => s.getAllKeys())
  for (const k of keys) if (!keep.has(`blob-store:${String(k)}`)) await tx('readwrite', (s) => s.delete(k))
}
export async function readPeaks(file: Blob): Promise<{ peaks: number[]; duration: number }> {
  const ctx = new AudioContext()
  try {
    const a = await ctx.decodeAudioData(await file.arrayBuffer()); const d = a.getChannelData(0); const n = 180, w = Math.max(1, Math.floor(d.length / n)); const p: number[] = []
    for (let i = 0; i < n; i++) { let s = 0; for (let j = i * w; j < (i + 1) * w; j += 8) s += (d[j] ?? 0) ** 2; p.push(Math.sqrt(s / (w / 8))) }
    const m = Math.max(...p, 1e-6); return { peaks: p.map((x) => Math.round((x / m) * 100) / 100), duration: Math.round(a.duration) }
  } finally { void ctx.close() }
}
