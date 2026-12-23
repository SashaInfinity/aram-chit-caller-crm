import { Flag, Plus } from 'lucide-react'
import { useState } from 'react'
import { go } from '../App.tsx'
import type { Call } from '../core/types.ts'
import { dispatch, useApp } from '../store.ts'
import { PhoneArt } from '../ui/art.tsx'
import { CallForm } from '../ui/forms.tsx'
import { Avatar, CallIcon, dur, Empty, Head, LANG_LABEL, rel, Segmented, Sentiment } from '../ui/kit.tsx'

type Tab = 'review' | 'missed' | 'all'
export function Calls() {
  const { s, can, now } = useApp(); const [log, setLog] = useState(false)
  const review = s.calls.filter((c) => c.review === 'needs_review'), missed = s.calls.filter((c) => c.status === 'missed' && !c.handledAt)
  const [tab, setTab] = useState<Tab>(location.hash.endsWith('/missed') ? 'missed' : review.length ? 'review' : 'all')
  const [q, setQ] = useState(''); const [agent, setAgent] = useState(''); const [lang, setLang] = useState('')
  const person = (id: string) => s.people.find((p) => p.id === id)!
  const match = (c: Call) => (!agent || c.agentId === agent) && (!lang || c.analysis?.language === lang) && (!q || `${person(c.personId).name} ${c.analysis?.topics.join(' ') ?? ''} ${c.analysis?.summary.en ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  const rows = (tab === 'review' ? review : tab === 'missed' ? missed : s.calls).filter(match).sort((a, b) => Number(b.flagged && tab === 'review') - Number(a.flagged && tab === 'review') || b.at - a.at)
  const agents = s.users.filter((u) => s.calls.some((c) => c.agentId === u.id))
  return (
    <>
      <Head title="Calls" sub="Recordings and transcripts appear only when the caller said yes.">{can('calls.log') && <button className="btn primary" onClick={() => setLog(true)}><Plus size={18} aria-hidden="true" />Log a call</button>}</Head>
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <Segmented label="Show" value={tab} onChange={setTab} options={[['review', `To review (${review.length})`], ['missed', `Missed (${missed.length})`], ['all', 'All calls']]} />
        <span className="grow hide-m" />
        <input className="input sm" type="search" aria-label="Filter by name or topic" placeholder="Name or topic" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 140px', maxWidth: 220 }} />
        {tab !== 'missed' && <select className="input sm" aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value)}><option value="">Any language</option>{Object.entries(LANG_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}
        {agents.length > 1 && <select className="input sm" aria-label="Team member" value={agent} onChange={(e) => setAgent(e.target.value)}><option value="">Whole team</option>{agents.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
      </div>
      <section className="glass">
        {rows.length ? <div className="list">{rows.map((c) => {
          const p = person(c.personId), open = c.status === 'missed' && !c.handledAt
          return (
            <div key={c.id} className="li" style={{ paddingBlock: 6 }}>
              <a className="row grow" href={`#/calls/${c.id}`} style={{ color: 'inherit', textDecoration: 'none', gap: 13, paddingBlock: 7 }}>
                <Avatar who={p} />
                <span className="grow"><span className="row" style={{ gap: 7 }}><b className="clip">{p.name}</b><CallIcon c={c} size={16} />{c.flagged && <Flag size={15} color="var(--bad)" role="img" aria-label="Flagged" />}</span>
                  <span className="small muted clip" style={{ display: 'block' }}>{c.analysis?.topics.join(', ') || (c.status === 'missed' ? (c.handledAt ? 'Missed, returned' : 'Missed, waiting for a call back') : c.consent === 'granted' ? 'No topic found' : 'Not recorded, note only')}</span></span>
                <span className="hide-m">{c.analysis && <Sentiment v={c.analysis.sentiment.label} />}</span>
                <span className="small muted num" style={{ textAlign: 'right' }}>{rel(c.at, now)}<br />{c.status === 'completed' ? dur(c.duration) : 'Missed'}</span>
              </a>
              {open && can('calls.log') && <button className="btn sm" onClick={() => dispatch({ type: 'call.handled', id: c.id })}>Mark returned</button>}
            </div>
          )
        })}</div> : <Empty art={<PhoneArt />} title={q || lang || agent ? 'No calls match these filters' : tab === 'review' ? 'Every draft is reviewed' : tab === 'missed' ? 'No missed calls waiting' : 'No calls yet'}>{(q || lang || agent) && <button className="btn sm" onClick={() => { setQ(''); setLang(''); setAgent('') }}>Clear filters</button>}</Empty>}
      </section>
      {log && <CallForm onClose={() => setLog(false)} onMade={(id) => go(`calls/${id}`)} />}
    </>
  )
}
