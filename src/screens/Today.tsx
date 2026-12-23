import { ArrowRight, ClipboardCheck, Clock, PhoneMissed, Plus, Smile } from 'lucide-react'
import { useState } from 'react'
import { go } from '../App.tsx'
import { DAY, metrics, startOfDay } from '../core/selectors.ts'
import { useApp } from '../store.ts'
import { DeskArt, LampArt } from '../ui/art.tsx'
import { CallForm } from '../ui/forms.tsx'
import { Avatar, CallIcon, Empty, plural, rel, Sentiment, STAGE_LABEL } from '../ui/kit.tsx'
import { TaskRow } from './Tasks.tsx'

export function Today() {
  const { s, me, now, can } = useApp(); const [log, setLog] = useState(false)
  const hour = new Date(now).getHours(); const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const end = startOfDay(now) + DAY; const all = me.role !== 'caller'
  const open = s.tasks.filter((t) => t.status === 'open' && (all && me.role !== 'manager' ? true : t.ownerId === me.id || all)).sort((a, b) => a.due - b.due)
  const today = open.filter((t) => t.due < end); const over = open.filter((t) => t.due < now).length
  const review = s.calls.filter((c) => c.review === 'needs_review').sort((a, b) => Number(b.flagged) - Number(a.flagged) || b.at - a.at)
  const missed = s.calls.filter((c) => c.status === 'missed' && !c.handledAt); const m = metrics(s, { from: now - 7 * DAY, to: now + 1, agentId: '' })
  const rated = Object.values(m.sentiment).reduce((a, b) => a + b, 0); const name = (id: string) => s.people.find((p) => p.id === id)
  const canWork = can('tasks.edit')
  return (
    <>
      <section className="hero glass">
        <div className="stack" style={{ gap: 12 }}>
          <h1 id="page-title" tabIndex={-1}>{hello}, {me.name}</h1>
          <p style={{ maxWidth: '54ch' }}>{today.length ? `${plural(today.length, 'follow-up')} ${today.length === 1 ? 'needs' : 'need'} doing today${over ? `, and ${over} ${over === 1 ? 'is' : 'are'} overdue` : ''}.` : 'Nothing is due today.'} {missed.length > 0 && `${plural(missed.length, 'missed call')} ${missed.length === 1 ? 'is' : 'are'} waiting for a call back.`}</p>
          <div className="row wrap">{can('calls.log') && <button className="btn primary" onClick={() => setLog(true)}><Plus size={18} aria-hidden="true" />Log a call</button>}{review.length > 0 && can('calls.listen') && <a className="btn" href={`#/calls/${review[0].id}`}>Review the next draft</a>}</div>
        </div>
        <div className="art"><DeskArt /></div>
      </section>
      <div className="kpis">
        <a className="kpi glass" href="#/tasks"><span className="blob"><Clock size={22} aria-hidden="true" /></span><strong className="num">{today.length}</strong><span>Due today or earlier</span></a>
        <a className="kpi glass" href="#/calls"><span className="blob"><ClipboardCheck size={22} aria-hidden="true" /></span><strong className="num">{review.length}</strong><span>Drafts to review</span></a>
        <a className="kpi glass" href="#/calls/missed"><span className="blob"><PhoneMissed size={22} aria-hidden="true" /></span><strong className="num">{missed.length}</strong><span>Missed, not returned</span></a>
        <div className="kpi glass"><span className="blob"><Smile size={22} aria-hidden="true" /></span><strong className="num">{rated ? `${m.sentiment.positive ?? 0} of ${rated}` : 'None'}</strong><span>Happy callers this week</span></div>
      </div>
      <div className="cols main">
        <section className="glass">
          <div className="row spread pad" style={{ paddingBottom: 6 }}><h2>Follow-ups</h2><a href="#/tasks">All tasks</a></div>
          {today.length ? <div className="list">{today.slice(0, 6).map((t) => <TaskRow key={t.id} t={t} />)}</div> : <Empty art={<LampArt />} title="All caught up"><p>{canWork ? 'New follow-ups appear here when a call is missed or a draft is approved.' : 'There is nothing due today.'}</p></Empty>}
        </section>
        <div className="stack" style={{ gap: 18 }}>
          <section className="glass">
            <div className="row spread pad" style={{ paddingBottom: 6 }}><h2>AI drafts to review</h2><a href="#/calls">All calls</a></div>
            {review.length ? <div className="list">{review.slice(0, 4).map((c) => { const p = name(c.personId)!; return <a key={c.id} className="li" href={`#/calls/${c.id}`}><Avatar who={p} /><span className="grow"><b>{p.name}</b><br /><span className="small muted">{c.flagged ? 'Flagged for a manager' : rel(c.at, now)}</span></span>{c.analysis && <Sentiment v={c.analysis.sentiment.label} />}</a> })}</div> : <p className="pad muted">Every draft has been reviewed.</p>}
          </section>
          <section className="glass pad stack">
            <div className="row spread"><h2>Leads in the pipeline</h2><button className="btn sm quiet" onClick={() => go('pipeline')}>Open<ArrowRight size={16} aria-hidden="true" /></button></div>
            {(['new', 'contacted', 'meeting', 'documents'] as const).map((st) => { const ps = s.people.filter((p) => p.stage === st); return <div key={st} className="row"><span className="grow">{STAGE_LABEL[st]}</span><span className="row" style={{ gap: 0 }} aria-hidden="true">{ps.slice(0, 4).map((p, i) => <span key={p.id} style={{ marginLeft: i ? -8 : 0 }}><Avatar who={p} size="sm" /></span>)}</span><b className="num" style={{ minWidth: 22, textAlign: 'right' }}>{ps.length}</b></div> })}
          </section>
        </div>
      </div>
      <section className="glass" style={{ marginTop: 18 }}>
        <h2 className="pad" style={{ paddingBottom: 6 }}>Latest calls</h2>
        <div className="list">{[...s.calls].sort((a, b) => b.at - a.at).slice(0, 5).map((c) => <a key={c.id} className="li" href={`#/calls/${c.id}`}><CallIcon c={c} /><span className="grow clip"><b>{name(c.personId)?.name}</b><span className="small muted"> {c.analysis?.topics.slice(0, 2).join(', ') || (c.status === 'missed' ? 'Missed' : 'Note only')}</span></span><span className="small muted">{rel(c.at, now)}</span></a>)}</div>
      </section>
      {log && <CallForm onClose={() => setLog(false)} onMade={(id) => go(`calls/${id}`)} />}
    </>
  )
}
