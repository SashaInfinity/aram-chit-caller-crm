import { CalendarPlus, Pencil, Plus, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { DAY, startOfDay, toIcs } from '../core/selectors.ts'
import type { Task } from '../core/types.ts'
import { dispatch, useApp } from '../store.ts'
import { LampArt } from '../ui/art.tsx'
import { TaskForm } from '../ui/forms.tsx'
import { Avatar, download, Empty, Field, Head, Modal, rel, Segmented } from '../ui/kit.tsx'

const FROM = { manual: '', ai: 'From an approved draft', workflow: 'From a workflow' }
export function TaskRow({ t }: { t: Task }) {
  const { s, can, now } = useApp(); const [edit, setEdit] = useState(false); const [fin, setFin] = useState(false); const [out, setOut] = useState('')
  const p = s.people.find((x) => x.id === t.personId), u = s.users.find((x) => x.id === t.ownerId), late = t.status === 'open' && t.due < now, ok = can('tasks.edit')
  const snooze = () => { const d = new Date(Math.max(now, t.due)); d.setDate(d.getDate() + 1); void dispatch({ type: 'task.update', id: t.id, due: d.getTime() }) }
  return (
    <div className="li" style={{ flexWrap: 'wrap' }}>
      {t.status === 'open' ? <button className="btn icon sm" disabled={!ok} aria-label={`Complete: ${t.title}${p ? `, ${p.name}` : ''}`} onClick={() => setFin(true)} style={{ borderRadius: 12, borderWidth: 2, borderColor: 'var(--accent)' }} /> : <button className="btn icon sm quiet" disabled={!ok} aria-label={`Reopen: ${t.title}`} onClick={() => dispatch({ type: 'task.reopen', id: t.id })}><Undo2 size={17} /></button>}
      <div className="grow" style={{ minWidth: 170 }}><b style={t.status === 'done' ? { textDecoration: 'line-through' } : {}}>{t.title}</b>{t.priority === 'high' && t.status === 'open' && <span className="chip t3" style={{ marginLeft: 8 }}>High</span>}<br /><span className="small muted">{p ? <a href={`#/people/${p.id}`}>{p.name}</a> : 'General'}{t.callId && s.calls.some((c) => c.id === t.callId) && <> · <a href={`#/calls/${t.callId}`}>Call</a></>}{FROM[t.source] && ` · ${FROM[t.source]}`}{t.outcome && ` · ${t.outcome}`}</span></div>
      <span className={`chip ${late ? 'bad' : 'plain'}`}>{t.status === 'done' ? `Done ${rel(t.completedAt!, now)}` : late ? `Overdue, ${rel(t.due, now)}` : rel(t.due, now)}</span>
      {u && <span title={u.name}><Avatar who={u} size="sm" /><span className="sr">Assigned to {u.name}</span></span>}
      {t.status === 'open' && ok && <span className="row" style={{ gap: 0 }}><button className="btn sm quiet" onClick={snooze} aria-label={`Move ${t.title} one day later`}>+1 day</button><button className="btn icon sm quiet" aria-label={`Edit task: ${t.title}`} onClick={() => setEdit(true)}><Pencil size={16} /></button><button className="btn icon sm quiet" aria-label={`Add to calendar: ${t.title}`} onClick={() => download('follow-up.ics', toIcs(t.id, t.title, t.due, p ? `Person: ${p.name}` : ''), 'text/calendar')}><CalendarPlus size={17} /></button></span>}
      {edit && <TaskForm task={t} onClose={() => setEdit(false)} />}
      {fin && <Modal title="Complete this task" onClose={() => setFin(false)}><form onSubmit={async (e) => { e.preventDefault(); if ((await dispatch({ type: 'task.complete', id: t.id, outcome: out })).ok) setFin(false) }}><p><b>{t.title}</b>{p && ` for ${p.name}`}</p><Field label="What happened? (optional)"><input className="input" value={out} maxLength={300} autoFocus onChange={(e) => setOut(e.target.value)} /></Field><div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={() => setFin(false)}>Cancel</button><button className="btn primary">Complete task</button></div></form></Modal>}
    </div>
  )
}
export function Tasks() {
  const { s, me, can, now } = useApp(); const wide = can('calls.viewAll'); const [who, setWho] = useState(wide ? 'all' : me.id); const [tab, setTab] = useState<'open' | 'done'>('open'); const [add, setAdd] = useState(false)
  const list = s.tasks.filter((t) => t.status === tab && (who === 'all' || t.ownerId === who)).sort((a, b) => (tab === 'open' ? a.due - b.due : b.completedAt! - a.completedAt!))
  const end = startOfDay(now) + DAY
  const groups: [string, Task[]][] = tab === 'done' ? [['Completed', list]] : [['Overdue', list.filter((t) => t.due < now)], ['Today', list.filter((t) => t.due >= now && t.due < end)], ['Next 7 days', list.filter((t) => t.due >= end && t.due < end + 7 * DAY)], ['Later', list.filter((t) => t.due >= end + 7 * DAY)]]
  return (
    <>
      <Head title="Tasks and follow-ups" sub="From approved drafts, workflows and your own notes.">{can('tasks.edit') && <button className="btn primary" onClick={() => setAdd(true)}><Plus size={18} aria-hidden="true" />New task</button>}</Head>
      <div className="row wrap" style={{ marginBottom: 14 }}><Segmented label="Status" value={tab} onChange={setTab} options={[['open', 'Open'], ['done', 'Done']]} />{wide && <select className="input sm" aria-label="Assigned to" value={who} onChange={(e) => setWho(e.target.value)}><option value="all">Whole team</option>{s.users.filter((u) => u.role !== 'auditor').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}</div>
      <div className="stack" style={{ gap: 18 }}>{groups.filter(([, x]) => x.length).map(([g, x]) => <section key={g} className="glass"><h2 className="pad" style={{ paddingBottom: 8 }}>{g} <span className="muted num" style={{ fontWeight: 500 }}>{x.length}</span></h2><div className="list">{x.map((t) => <TaskRow key={t.id} t={t} />)}</div></section>)}
        {!list.length && <section className="glass"><Empty art={<LampArt />} title={tab === 'open' ? 'Nothing open' : 'Nothing completed yet'} /></section>}</div>
      {add && <TaskForm onClose={() => setAdd(false)} />}
    </>
  )
}
