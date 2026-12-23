import { ArrowLeftRight, Check, PhoneIncoming, PhoneMissed, PhoneOutgoing, X } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import type { Call, Lang, Person, SentimentLabel, Stage, User } from '../core/types.ts'

export const STAGE_LABEL: Record<Stage, string> = { new: 'New enquiry', contacted: 'Contacted', meeting: 'Meeting booked', documents: 'Documents shared', joined: 'Joined', closed: 'Not now' }
export const LANG_LABEL: Record<Lang, string> = { ta: 'Tamil', en: 'English', mixed: 'Tamil and English' }
export const SENT_LABEL: Record<SentimentLabel, string> = { positive: 'Happy', neutral: 'Neutral', negative: 'Unhappy' }
export const SOURCES = ['Walk-in', 'Referral', 'Poster', 'Website', 'Community event', 'Phone enquiry']

const D = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', o)
const fTime = D({ hour: 'numeric', minute: '2-digit' }), fDay = D({ day: 'numeric', month: 'short' }), fWeek = D({ weekday: 'short', day: 'numeric', month: 'short' }), fFull = D({ day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const dayDiff = (t: number, now: number) => Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000)
export const time = (t: number) => fTime.format(t)
export const date = (t: number) => fDay.format(t)
export const full = (t: number) => fFull.format(t)
export function rel(t: number, now: number): string {
  const d = dayDiff(t, now)
  return d === 0 ? `Today, ${time(t)}` : d === 1 ? `Tomorrow, ${time(t)}` : d === -1 ? `Yesterday, ${time(t)}` : `${fWeek.format(t)}, ${time(t)}`
}
export const dur = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export const toLocal = (t: number) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) }
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type })); const a = document.createElement('a')
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export function Avatar({ who, size = '' }: { who: Pick<Person | User, 'id' | 'name'> & { hue?: number }; size?: '' | 'sm' | 'lg' }) {
  const hue = who.hue ?? ([...who.id].reduce((a, c) => a * 7 + c.charCodeAt(0), 3) % 6) + 1
  return <span className={`avatar ${size} h${hue}`} aria-hidden="true">{who.name[0]?.toUpperCase()}</span>
}
export const Sentiment = ({ v }: { v: SentimentLabel }) => <span className={`chip ${v === 'positive' ? 'good' : v === 'negative' ? 'bad' : 'plain'}`}><span aria-hidden="true">{v === 'positive' ? '▲' : v === 'negative' ? '▼' : '●'}</span>{SENT_LABEL[v]}</span>
export function Confidence({ v, label = 'confidence' }: { v: number; label?: string }) {
  const p = Math.round(v * 100)
  return <span className={`conf ${v < 0.7 ? 'low' : ''}`}><i style={{ ['--v' as string]: `${p}%` }} />{p}% {label}{v < 0.7 && ', check this'}</span>
}
export function CallIcon({ c, size = 20 }: { c: Call; size?: number }) {
  const I = c.status === 'missed' ? PhoneMissed : c.direction === 'inbound' ? PhoneIncoming : PhoneOutgoing
  return <I size={size} aria-label={c.status === 'missed' ? 'Missed call' : c.direction === 'inbound' ? 'Incoming call' : 'Outgoing call'} role="img" />
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field">{label}{children}{hint && <small>{hint}</small>}</label>
}
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose() }} onMouseDown={(e) => { if (e.target === ref.current) onClose() }}>
      <header><h2 id={id}>{title}</h2><button type="button" className="btn icon sm quiet" onClick={onClose} aria-label="Close"><X size={20} /></button></header>
      {children}
    </dialog>
  )
}
export function Confirm({ title, body, action, onYes, onClose }: { title: string; body: string; action: string; onYes: () => void; onClose: () => void }) {
  return <Modal title={title} onClose={onClose}><div className="body"><p>{body}</p><div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={() => { onYes(); onClose() }}>{action}</button></div></div></Modal>
}
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, ReactNode][]; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const b = ref.current, on = b?.querySelector<HTMLElement>('[aria-pressed=true]'); if (b && on) b.scrollLeft = on.offsetLeft - b.clientWidth / 2 + on.clientWidth / 2 }, [value])
  return <div ref={ref} className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>
}
export function Empty({ art, title, children }: { art: ReactNode; title: string; children?: ReactNode }) {
  return <div className="empty"><div className="art">{art}</div><h2>{title}</h2>{children}</div>
}
export function Head({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return <div className="head"><div><h1 tabIndex={-1} id="page-title">{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="row wrap page-actions">{children}</div>}</div>
}
export const Simulated = () => <span className="chip t3"><ArrowLeftRight size={13} aria-hidden="true" />Simulated</span>
export const Done = () => <Check size={18} aria-hidden="true" />
