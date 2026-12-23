import { useState } from 'react'
import { lastContact, STAGES } from '../core/engine.ts'
import { lastSentiment } from '../core/selectors.ts'
import type { Person, Stage } from '../core/types.ts'
import { dispatch, useApp } from '../store.ts'
import { Avatar, date, Field, Head, LANG_LABEL, Modal, Sentiment, STAGE_LABEL } from '../ui/kit.tsx'

export function Pipeline() {
  const { s, can } = useApp(); const [drag, setDrag] = useState<string | null>(null); const [over, setOver] = useState<Stage | null>(null); const [closing, setClosing] = useState<Person | null>(null); const [why, setWhy] = useState('Not the right time'); const edit = can('people.edit')
  const move = (id: string, stage: Stage) => { const p = s.people.find((x) => x.id === id); if (!p || p.stage === stage) return; if (stage === 'closed') setClosing(p); else void dispatch({ type: 'person.stage', id, stage }) }
  return (
    <>
      <Head title="Pipeline" sub={edit ? 'Drag a card, or use its menu, to move someone along. People decide every move; the app never scores anyone.' : 'Your role can look, but not move people.'} />
      <div className="board" role="region" aria-label="Pipeline stages" tabIndex={0}>
        {STAGES.map((st) => {
          const ps = s.people.filter((p) => p.stage === st).sort((a, b) => (lastContact(s, b.id) ?? b.createdAt) - (lastContact(s, a.id) ?? a.createdAt))
          return (
            <section key={st} className={`lane ${over === st ? 'over' : ''}`} aria-label={STAGE_LABEL[st]} onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(st) } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null) }} onDrop={(e) => { e.preventDefault(); if (drag) move(drag, st); setDrag(null); setOver(null) }}>
              <header><h2 className="grow">{STAGE_LABEL[st]}</h2><span className="count num">{ps.length}</span></header>
              {ps.map((p) => {
                const mood = lastSentiment(s, p.id), last = lastContact(s, p.id)
                return (
                  <article key={p.id} className={`card ${drag === p.id ? 'drag' : ''}`} draggable={edit} style={edit ? {} : { cursor: 'default' }} onDragStart={(e) => { e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move'; setDrag(p.id) }} onDragEnd={() => { setDrag(null); setOver(null) }}>
                    <div className="row"><Avatar who={p} size="sm" /><a href={`#/people/${p.id}`} draggable={false} className="grow clip">{p.name}</a></div>
                    <div className="small muted">{LANG_LABEL[p.language]} · {last ? `spoke ${date(last)}` : 'not spoken yet'}</div>
                    {mood === 'negative' && <span><Sentiment v="negative" /></span>}{p.closedReason && <div className="small">{p.closedReason}</div>}
                    {edit && <select className="input sm" style={{ width: '100%' }} aria-label={`Stage for ${p.name}`} value={p.stage} onChange={(e) => move(p.id, e.target.value as Stage)}>{STAGES.map((x) => <option key={x} value={x}>{STAGE_LABEL[x]}</option>)}</select>}
                  </article>
                )
              })}
              {!ps.length && <p className="small muted" style={{ padding: 6 }}>Nobody here.</p>}
            </section>
          )
        })}
      </div>
      {closing && <Modal title={`Move ${closing.name} to Not now?`} onClose={() => setClosing(null)}><form onSubmit={async (e) => { e.preventDefault(); if ((await dispatch({ type: 'person.stage', id: closing.id, stage: 'closed', reason: why })).ok) setClosing(null) }}><Field label="Reason" hint="Write what they told you. Don't record opinions about their finances."><input className="input" required maxLength={120} value={why} onChange={(e) => setWhy(e.target.value)} /></Field><div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={() => setClosing(null)}>Cancel</button><button className="btn primary">Move to Not now</button></div></form></Modal>}
    </>
  )
}
