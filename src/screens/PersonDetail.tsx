import { ArrowLeft, ArrowRight, Pencil, Plus, ShieldCheck, StickyNote, Trash2, UserCheck } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { go } from '../App.tsx'
import { STAGES, visiblePerson } from '../core/engine.ts'
import type { Lang, Person } from '../core/types.ts'
import { dispatch, useApp } from '../store.ts'
import { PeopleArt } from '../ui/art.tsx'
import { CallForm, TaskForm } from '../ui/forms.tsx'
import { Avatar, CallIcon, Confirm, dur, Empty, Field, full, LANG_LABEL, Modal, plural, rel, Sentiment, SOURCES, STAGE_LABEL } from '../ui/kit.tsx'
import { TaskRow } from './Tasks.tsx'

const CONSENT = { granted: 'Said yes to recording', declined: 'Said no to recording', withdrawn: 'Withdrew consent', not_asked: 'Not asked yet' }
export function PersonDetail({ id }: { id: string }) {
  const { s, me, can, now } = useApp(); const p = s.people.find((x) => x.id === id); const [open, setOpen] = useState<'edit' | 'call' | 'task' | 'erase' | 'withdraw' | null>(null); const [note, setNote] = useState('')
  if (!p) return <Empty art={<PeopleArt />} title="This person isn't available"><p>They may have been erased, or your role can't see them.</p><a href="#/people">Back to people</a></Empty>
  const calls = s.calls.filter((c) => c.personId === id).sort((a, b) => b.at - a.at), tasks = s.tasks.filter((t) => t.personId === id && t.status === 'open').sort((a, b) => a.due - b.due), owner = s.users.find((u) => u.id === p.ownerId)
  const edit = can('people.edit') && visiblePerson(s, me.id, p); const next = STAGES[STAGES.indexOf(p.stage) + 1]; const moods = calls.filter((c) => c.analysis).slice(0, 8).reverse()
  const timeline = [...calls.map((c) => ({ at: c.at, k: c.id, c })), ...p.notes.map((n) => ({ at: n.at, k: n.id, n })), { at: p.createdAt, k: 'made' }].sort((a, b) => b.at - a.at) as { at: number; k: string; c?: (typeof calls)[0]; n?: Person['notes'][0] }[]
  return (
    <>
      <a href="#/people" className="row small" style={{ marginBottom: 10, width: 'fit-content', gap: 5 }}><ArrowLeft size={16} aria-hidden="true" />People</a>
      <div className="head">
        <div className="row" style={{ gap: 14 }}><Avatar who={p} size="lg" /><div><h1 id="page-title" tabIndex={-1}>{p.name}</h1><p>{p.kind === 'member' ? 'Member' : 'Lead'}{p.group && `, ${p.group}`} · {STAGE_LABEL[p.stage]} · {plural(calls.length, 'call')}</p></div></div>
        <div className="row wrap page-actions">{edit && can('tasks.edit') && <button className="btn" onClick={() => setOpen('task')}><Plus size={18} aria-hidden="true" />Task</button>}{edit && can('calls.log') && <button className="btn primary" onClick={() => setOpen('call')}><Plus size={18} aria-hidden="true" />Log a call</button>}</div>
      </div>
      <div className="cols main">
        <div className="stack" style={{ gap: 18 }}>
          {tasks.length > 0 && <section className="glass"><h2 className="pad" style={{ paddingBottom: 6 }}>Next steps</h2><div className="list">{tasks.map((t) => <TaskRow key={t.id} t={t} />)}</div></section>}
          <section className="glass">
            <div className="pad stack" style={{ paddingBottom: 10 }}><h2>History</h2>
              {edit && <form className="row" onSubmit={async (e) => { e.preventDefault(); if ((await dispatch({ type: 'person.note', id, text: note })).ok) setNote('') }}><input className="input grow" aria-label="Add a note" placeholder="Add a note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /><button className="btn" disabled={!note.trim()}>Add note</button></form>}</div>
            <div className="list">{timeline.map((t) => t.c ? <a key={t.k} className="li" href={`#/calls/${t.c.id}`} style={{ alignItems: 'flex-start' }}><CallIcon c={t.c} /><span className="grow"><b>{t.c.status === 'missed' ? 'Missed call' : t.c.direction === 'inbound' ? 'They called' : 'We called'}</b> <span className="small muted">{rel(t.at, now)}{t.c.status === 'completed' && `, ${dur(t.c.duration)}`}</span><br /><span className="small">{t.c.analysis?.summary.en || (t.c.consent === 'declined' ? 'Declined recording. Written note only.' : t.c.status === 'missed' ? (t.c.handledAt ? 'Returned.' : 'Waiting for a call back.') : '')}</span></span>{t.c.analysis && <Sentiment v={t.c.analysis.sentiment.label} />}</a>
              : t.n ? <div key={t.k} className="li" style={{ alignItems: 'flex-start' }}><StickyNote size={20} aria-label="Note" role="img" /><span className="grow"><span className="small muted">{s.users.find((u) => u.id === t.n!.by)?.name}, {rel(t.at, now)}</span><br />{t.n.text}</span></div>
              : <div key={t.k} className="li"><UserCheck size={20} aria-hidden="true" /><span className="muted small">Added {full(t.at)}, from {p.source.toLowerCase()}</span></div>)}</div>
          </section>
        </div>
        <div className="stack" style={{ gap: 18 }}>
          <section className="glass pad stack">
            <div className="row spread"><h2>Details</h2>{edit && <button className="btn sm quiet" onClick={() => setOpen('edit')}><Pencil size={15} aria-hidden="true" />Edit</button>}</div>
            <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 16px' }}>{([['Phone', p.phone], ['Language', LANG_LABEL[p.language]], ['Area', p.area || 'Not given'], ['Source', p.source], ['Owner', owner?.name ?? 'Nobody'], ...(p.closedReason ? [['Reason', p.closedReason]] : [])] as [string, string][]).map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt className="muted">{k}</dt><dd className="num" style={{ margin: 0, fontWeight: 560 }}>{v}</dd></div>)}</dl>
            {p.tags.length > 0 && <div className="row wrap" style={{ gap: 6 }}>{p.tags.map((t) => <span key={t} className="chip t2">{t}</span>)}</div>}
            {edit && p.kind === 'lead' && next && next !== 'closed' && <button className="btn sm" style={{ justifySelf: 'start' }} onClick={() => dispatch({ type: 'person.stage', id, stage: next })}>Move to {STAGE_LABEL[next]}<ArrowRight size={16} aria-hidden="true" /></button>}
          </section>
          {moods.length > 1 && <section className="glass pad stack"><h2>Mood over recent calls</h2><ol className="row" style={{ listStyle: 'none', margin: 0, padding: 0, alignItems: 'stretch', height: 74, gap: 6 }}>{moods.map((c) => { const m = c.analysis!.sentiment.label; return <li key={c.id} className="grow" style={{ display: 'grid', alignItems: m === 'positive' ? 'start' : m === 'negative' ? 'end' : 'center' }}><a href={`#/calls/${c.id}`} title={rel(c.at, now)} className={`chip ${m === 'positive' ? 'good' : m === 'negative' ? 'bad' : ''}`} style={{ justifyContent: 'center', textDecoration: 'none' }}>{m === 'positive' ? 'Happy' : m === 'negative' ? 'Unhappy' : 'Neutral'}</a></li> })}</ol><p className="small muted">Oldest to newest. A mood reading is a draft, not a judgement of the person.</p></section>}
          <section className="glass pad stack">
            <div className="row"><ShieldCheck size={20} color="var(--accent-2)" aria-hidden="true" /><h2>Consent</h2></div>
            <div><b>{CONSENT[p.recording.status]}</b>{p.recording.method && <p className="small muted">{p.recording.method}, {full(p.recording.at)}</p>}</div>
            {edit && <div className="row wrap">{p.recording.status !== 'granted' && <button className="btn sm" onClick={() => dispatch({ type: 'person.consent', id, status: 'granted', method: 'Confirmed with the person' })}>Record a yes</button>}{p.recording.status === 'granted' && <button className="btn sm" onClick={() => setOpen('withdraw')}>Withdraw consent</button>}</div>}
            <label className="row spread" style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}><span>Agreed to follow-up calls</span><input type="checkbox" className="switch" checked={p.followUpConsent} disabled={!edit} onChange={(e) => dispatch({ type: 'person.update', id, patch: { followUpConsent: e.target.checked } })} /></label>
          </section>
          {can('people.erase') && <button className="btn danger" onClick={() => setOpen('erase')}><Trash2 size={17} aria-hidden="true" />Erase this person's data</button>}
        </div>
      </div>
      {open === 'call' && <CallForm personId={id} onClose={() => setOpen(null)} onMade={(x) => go(`calls/${x}`)} />}{open === 'task' && <TaskForm personId={id} onClose={() => setOpen(null)} />}{open === 'edit' && <EditPerson p={p} onClose={() => setOpen(null)} />}
      {open === 'withdraw' && <Confirm title={`Withdraw consent for ${p.name}?`} body="This deletes the recordings, transcripts and AI drafts from every call with this person. It can't be undone. Written notes stay." action="Withdraw and delete" onClose={() => setOpen(null)} onYes={() => dispatch({ type: 'person.consent', id, status: 'withdrawn', method: 'Asked to stop' })} />}
      {open === 'erase' && <Confirm title={`Erase everything about ${p.name}?`} body="This removes the profile, calls, recordings, notes and tasks for good. The audit log keeps only a code, with no name." action="Erase for good" onClose={() => setOpen(null)} onYes={async () => { if ((await dispatch({ type: 'person.erase', id })).ok) go('people') }} />}
    </>
  )
}
function EditPerson({ p, onClose }: { p: Person; onClose: () => void }) {
  const [err, setErr] = useState(''); const { can } = useApp()
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? '')
    const r = await dispatch({ type: 'person.update', id: p.id, patch: { name: v('name'), ...(can('people.phone') ? { phone: v('phone') } : {}), language: v('language') as Lang, source: v('source'), area: v('area'), group: v('group'), tags: v('tags').split(',').map((x) => x.trim()).filter(Boolean) } })
    if (r.ok) onClose(); else setErr(r.error!)
  }
  return <Modal title="Edit details" onClose={onClose}><form onSubmit={submit}>{err && <p role="alert" className="banner bad">{err}</p>}<div className="grid2"><Field label="Name"><input className="input" name="name" defaultValue={p.name} required maxLength={80} /></Field>{can('people.phone') && <Field label="Phone number"><input className="input" name="phone" type="tel" defaultValue={p.phone} required /></Field>}<Field label="Preferred language"><select className="input" name="language" defaultValue={p.language}>{Object.entries(LANG_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field><Field label="Source"><select className="input" name="source" defaultValue={p.source}>{[...new Set([...SOURCES, p.source])].map((x) => <option key={x}>{x}</option>)}</select></Field><Field label="Area"><input className="input" name="area" defaultValue={p.area} maxLength={60} /></Field><Field label="Group"><input className="input" name="group" defaultValue={p.group} maxLength={40} /></Field></div><Field label="Tags" hint="Separate tags with commas."><input className="input" name="tags" defaultValue={p.tags.join(', ')} /></Field><div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary">Save changes</button></div></form></Modal>
}
