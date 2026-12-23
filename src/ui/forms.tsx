import { type FormEvent, useState } from 'react'
import type { Lang, Task } from '../core/types.ts'
import { readPeaks, saveAudio } from '../blobs.ts'
import { TRY_TRANSCRIPT } from '../data/seed.ts'
import { dispatch, toast, useApp } from '../store.ts'
import { Field, LANG_LABEL, Modal, Segmented, SOURCES, toLocal } from './kit.tsx'

const val = (f: FormData, k: string) => String(f.get(k) ?? '')
const Err = ({ t }: { t: string }) => (t ? <p role="alert" className="banner bad">{t}</p> : null)
const Foot = ({ onClose, label, busy }: { onClose: () => void; label: string; busy?: boolean }) => (
  <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : label}</button></div>
)

export function PersonForm({ onClose, onMade }: { onClose: () => void; onMade?: (id: string) => void }) {
  const { s, me, can } = useApp(); const [err, setErr] = useState('')
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget)
    const r = await dispatch({ type: 'person.create', name: val(f, 'name'), phone: val(f, 'phone'), kind: val(f, 'kind') as 'lead', language: val(f, 'language') as Lang, source: val(f, 'source'), area: val(f, 'area'), followUpConsent: f.has('follow'), ownerId: val(f, 'owner') || undefined })
    if (r.ok) { onClose(); onMade?.(r.id!) } else setErr(r.error!)
  }
  return (
    <Modal title="Add a person" onClose={onClose}>
      <form onSubmit={submit}>
        <Err t={err} />
        <div className="grid2">
          <Field label="Name"><input className="input" name="name" required maxLength={80} autoFocus /></Field>
          <Field label="Phone number"><input className="input" name="phone" type="tel" required placeholder="+91 00000 12345" /></Field>
          <Field label="Type"><select className="input" name="kind"><option value="lead">Lead</option><option value="member">Member</option></select></Field>
          <Field label="Preferred language"><select className="input" name="language">{Object.entries(LANG_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="How they found you"><select className="input" name="source">{SOURCES.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Area"><input className="input" name="area" maxLength={60} /></Field>
          {can('people.reassign') && <Field label="Owner"><select className="input" name="owner" defaultValue={me.id}>{s.users.filter((u) => u.active && u.role !== 'auditor').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>}
        </div>
        <label className="check"><input type="checkbox" name="follow" />They agreed to follow-up calls. Leave this empty if you haven't asked.</label>
        <Foot onClose={onClose} label="Add person" />
      </form>
    </Modal>
  )
}

export function TaskForm({ onClose, personId, callId, task }: { onClose: () => void; personId?: string; callId?: string; task?: Task }) {
  const { s, me, can, now } = useApp(); const [err, setErr] = useState('')
  const t0 = new Date(now); t0.setDate(t0.getDate() + 1); t0.setHours(11, 0, 0, 0)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget)
    const x = { title: val(f, 'title'), due: new Date(val(f, 'due')).getTime(), priority: val(f, 'priority') as Task['priority'], ownerId: val(f, 'owner') || undefined }
    const r = await dispatch(task ? { type: 'task.update', id: task.id, ...x } : { type: 'task.create', ...x, personId: val(f, 'person') || personId || null, callId: callId ?? null })
    if (r.ok) onClose(); else setErr(r.error!)
  }
  return (
    <Modal title={task ? 'Edit task' : 'New task'} onClose={onClose}>
      <form onSubmit={submit}>
        <Err t={err} />
        <Field label="What needs doing"><input className="input" name="title" required maxLength={200} defaultValue={task?.title} autoFocus /></Field>
        <div className="grid2">
          <Field label="Due"><input className="input" type="datetime-local" name="due" required defaultValue={toLocal(task?.due ?? t0.getTime())} /></Field>
          <Field label="Priority"><select className="input" name="priority" defaultValue={task?.priority ?? 'normal'}><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option></select></Field>
          {!task && !personId && <Field label="Person"><select className="input" name="person"><option value="">Nobody in particular</option>{s.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
          {can('tasks.assignAny') && <Field label="Assigned to"><select className="input" name="owner" defaultValue={task?.ownerId ?? me.id}>{s.users.filter((u) => u.active && u.role !== 'auditor').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>}
        </div>
        <Foot onClose={onClose} label={task ? 'Save changes' : 'Create task'} />
      </form>
    </Modal>
  )
}

export function CallForm({ onClose, personId, onMade }: { onClose: () => void; personId?: string; onMade: (id: string) => void }) {
  const { s, now } = useApp()
  const [status, setStatus] = useState<'completed' | 'missed'>('completed'); const [consent, setConsent] = useState<'granted' | 'declined' | 'not_asked'>('not_asked')
  const [text, setText] = useState(''); const [file, setFile] = useState<File | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [mins, setMins] = useState('2')
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); setErr(''); setBusy(true)
    try {
      let audio: { src: string; peaks: number[] } | null = null; let duration = Math.round(Number(mins) * 60)
      if (file && consent === 'granted' && status === 'completed') {
        if (file.size > 15 * 1024 * 1024) throw new Error('Choose a recording under 15 MB.')
        const m = await readPeaks(file).catch(() => { throw new Error('This file could not be read as audio. Try an MP3, M4A or WAV.') })
        audio = { src: await saveAudio(file), peaks: m.peaks }; duration = m.duration
      }
      const r = await dispatch({ type: 'call.log', personId: val(f, 'person') || personId!, direction: val(f, 'direction') as 'inbound', status, at: new Date(val(f, 'at')).getTime(), duration, consent: status === 'missed' ? 'not_asked' : consent, transcript: status === 'completed' && consent === 'granted' ? text : '', note: val(f, 'note'), audio })
      if (r.ok) { onClose(); onMade(r.id!) } else setErr(r.error!)
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  return (
    <Modal title="Log a call" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="muted small">This records a call that already took place. The app never dials anyone.</p>
        <Err t={err} />
        <div className="grid2">
          {!personId && <Field label="Person"><select className="input" name="person" required>{s.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
          <Field label="Direction"><select className="input" name="direction"><option value="inbound">They called us</option><option value="outbound">We called them</option></select></Field>
          <Field label="When"><input className="input" type="datetime-local" name="at" required defaultValue={toLocal(now)} max={toLocal(now + 60_000)} /></Field>
          {status === 'completed' && !file && <Field label="Length in minutes"><input className="input" type="number" min="0" max="240" step="0.5" value={mins} onChange={(e) => setMins(e.target.value)} /></Field>}
        </div>
        <Segmented label="Call result" value={status} onChange={setStatus} options={[['completed', 'We spoke'], ['missed', 'Missed call']]} />
        {status === 'completed' && <>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack tight">
            <legend style={{ fontWeight: 640, marginBottom: 6 }}>Did the person agree to be recorded?</legend>
            {([['granted', 'Yes, they said yes on the call'], ['declined', 'No, they declined'], ['not_asked', "We didn't ask"]] as const).map(([v, l]) => <label key={v} className="check"><input type="radio" name="consent" checked={consent === v} onChange={() => setConsent(v)} />{l}</label>)}
          </fieldset>
          {consent === 'granted' ? <>
            <Field label="Transcript" hint="Start each line with Agent: or Caller:. Tamil and English both work."><textarea className="input" lang="ta" rows={5} maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
            <button type="button" className="link" style={{ justifySelf: 'start' }} onClick={() => { setText(TRY_TRANSCRIPT); toast('Sample transcript added') }}>Use a sample Tamil transcript</button>
            <Field label="Recording (optional)" hint="Kept only on this device in the demo. It is not transcribed automatically."><input className="input" type="file" accept="audio/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
          </> : <p className="banner"><span>Without a yes, only a written note is saved. Recording, transcript and AI analysis stay off.</span></p>}
        </>}
        <Field label="Note"><textarea className="input" name="note" maxLength={1000} style={{ minHeight: 70 }} /></Field>
        <Foot onClose={onClose} label="Save call" busy={busy} />
      </form>
    </Modal>
  )
}
