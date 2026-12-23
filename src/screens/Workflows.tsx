import { Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { TRY_TRANSCRIPT } from '../data/seed.ts'
import { dispatch, useApp } from '../store.ts'
import { Head, rel, Simulated } from '../ui/kit.tsx'

type N = { id: string; t: string; sub: string; x: number; y: number }
const NODES: N[] = [
  { id: 'call', t: 'Call ends', sub: 'Logged by the team', x: 14, y: 90 }, { id: 'consent', t: 'Said yes?', sub: 'Consent check', x: 214, y: 90 }, { id: 'text', t: 'Transcript', sub: 'Tamil or English', x: 414, y: 90 },
  { id: 'ai', t: 'AI draft', sub: 'Summary, mood, steps', x: 614, y: 90 }, { id: 'human', t: 'Person checks', sub: 'Edit, then approve', x: 814, y: 90 }, { id: 'tasks', t: 'Tasks', sub: 'With due dates', x: 1014, y: 34 },
  { id: 'pipe', t: 'Pipeline', sub: 'Visit booked', x: 1014, y: 146 }, { id: 'note', t: 'Written note only', sub: 'Nothing recorded', x: 214, y: 214 }, { id: 'flag', t: 'Manager alert', sub: 'If unhappy', x: 614, y: 214 },
]
const EDGES: [string, string][] = [['call', 'consent'], ['consent', 'text'], ['text', 'ai'], ['ai', 'human'], ['human', 'tasks'], ['human', 'pipe'], ['consent', 'note'], ['ai', 'flag']]
const W = 164, H = 66
function Diagram({ on, done, tall }: { on: string | null; done: Set<string>; tall?: boolean }) {
  const pos = tall ? Object.fromEntries(([['call', 0, 0], ['consent', 0, 1], ['note', 1, 1], ['text', 0, 2], ['ai', 0, 3], ['flag', 1, 3], ['human', 0, 4], ['tasks', 0, 5], ['pipe', 1, 5]] as const).map(([k, c, r]) => [k, { x: 4 + c * 190, y: 4 + r * 98 }])) : Object.fromEntries(NODES.map((n) => [n.id, n]))
  const path = (a: string, b: string) => { const p = pos[a], q = pos[b]; const vertical = Math.abs(q.x - p.x) < 5
    if (vertical) return `M${p.x + W / 2} ${p.y + H}V${q.y - 5}`
    if (tall && q.y !== p.y) return `M${p.x + W / 2} ${p.y + H}V${q.y - 16}H${q.x + W / 2}V${q.y - 5}`
    const x1 = p.x + W, y1 = p.y + H / 2, x2 = q.x - 5, y2 = q.y + H / 2; return `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}` }
  return (
    <svg className={`flow ${tall ? 'flow-m' : 'flow-d'}`} viewBox={tall ? '0 0 362 564' : '0 0 1192 288'} role="img" aria-label="A call ends. If the caller said yes to recording, a transcript leads to an AI draft, a person checks it, and approved steps become tasks and pipeline moves. If not, only a written note is kept. Unhappy calls alert a manager.">
      <defs><marker id={tall ? 'am' : 'ad'} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8Z" fill="var(--accent-2)" /></marker></defs>
      {EDGES.map(([a, b]) => <path key={a + b} className="edge" d={path(a, b)} markerEnd={`url(#${tall ? 'am' : 'ad'})`} />)}
      {NODES.map((n) => <g key={n.id} className={`node ${on === n.id ? 'on' : ''} ${done.has(n.id) ? 'done' : ''} ${n.id === 'note' || n.id === 'flag' ? 'stop' : ''}`} transform={`translate(${pos[n.id].x} ${pos[n.id].y})`}><rect width={W} height={H} rx="17" /><text x="15" y="29">{n.t}</text><text x="15" y="49" className="sub">{n.sub}</text></g>)}
    </svg>
  )
}

export function Workflows() {
  const { s, can, now } = useApp(); const edit = can('workflows.edit'); const [on, setOn] = useState<string | null>(null); const [done, setDone] = useState<Set<string>>(new Set()); const [made, setMade] = useState<{ id: string; yes: boolean } | null>(null); const [busy, setBusy] = useState(false); const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const quick = matchMedia('(prefers-reduced-motion: reduce)').matches
  const run = async (yes: boolean) => {
    setBusy(true); setMade(null); setDone(new Set()); const p = s.people.find((x) => x.name.startsWith('Revathi')) ?? s.people[0]
    const r = await dispatch({ type: 'call.log', personId: p.id, direction: 'inbound', status: 'completed', at: now, duration: 95, consent: yes ? 'granted' : 'declined', transcript: yes ? TRY_TRANSCRIPT : '', note: yes ? 'Sample run from Workflows.' : 'Sample run. Asked about a receipt.' }, true)
    if (r.ok) { for (const n of yes ? ['call', 'consent', 'text', 'ai', 'flag', 'human'] : ['call', 'consent', 'note']) { if (!alive.current) return; setOn(n); setDone((d) => new Set(d).add(n)); await new Promise((ok) => setTimeout(ok, quick ? 60 : 650)) } if (alive.current) setMade({ id: r.id!, yes }) }
    if (alive.current) setBusy(false)
  }
  const label = (id: string) => s.workflows.find((w) => w.id === id)?.name
  return (
    <>
      <Head title="Workflows" sub="What happens after a call, and the rules that do the routine parts." />
      <section className="glass pad stack" style={{ marginBottom: 18 }}>
        <div className="row spread wrap"><div className="row"><h2>From call to follow-up</h2><Simulated /></div>{can('calls.log') && s.people.length > 0 && <div className="row wrap"><button className="btn sm primary" disabled={busy} onClick={() => run(true)}><Play size={16} aria-hidden="true" />Run a sample: caller says yes</button><button className="btn sm" disabled={busy} onClick={() => run(false)}>Caller says no</button></div>}</div>
        <Diagram on={on} done={done} /><Diagram on={on} done={done} tall />
        <div aria-live="polite">{made && <p className="banner good"><span>{made.yes ? 'The sample call now has an AI draft waiting for a person. Nothing goes further until someone approves it.' : 'The caller said no, so only a written note was saved.'} <a href={`#/calls/${made.id}`}>Open the call</a></span></p>}</div>
      </section>
      <div className="cols main">
        <section className="glass"><h2 className="pad" style={{ paddingBottom: 6 }}>Rules</h2>
          <div className="list">{s.workflows.map((w) => <div key={w.id} className="li" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}><div className="grow" style={{ minWidth: 200 }}><h3>{w.name}</h3><p className="small muted">{w.when}. {w.then}.</p></div>
            {w.unit && <label className="row small">{w.id === 'silent_lead' ? 'After' : 'Due in'}<select className="input sm" aria-label={`Timing for ${w.name}`} disabled={!edit || !w.on} value={w.hours} onChange={(e) => dispatch({ type: 'workflow.set', id: w.id, hours: Number(e.target.value) })}>{[...new Set([...(w.unit === 'days' ? [72, 168, 336, 720] : [1, 2, 4, 8, 24]), w.hours])].sort((a, b) => a - b).map((h) => <option key={h} value={h}>{w.unit === 'days' ? `${h / 24} days` : `${h} ${h === 1 ? 'hour' : 'hours'}`}</option>)}</select></label>}
            <input type="checkbox" className="switch" aria-label={`${w.name}, on or off`} checked={w.on} disabled={!edit} onChange={(e) => dispatch({ type: 'workflow.set', id: w.id, on: e.target.checked })} /></div>)}</div>
        </section>
        <section className="glass"><h2 className="pad" style={{ paddingBottom: 6 }}>Recent runs</h2>
          <div className="list">{s.runs.slice(0, 8).map((r) => <div key={r.id} className="li"><span className="grow"><b className="small">{label(r.workflowId)}</b><br /><span className="small muted">{r.detail}, {rel(r.at, now)}</span></span>{r.callId && s.calls.some((c) => c.id === r.callId) ? <a className="small" href={`#/calls/${r.callId}`}>Call</a> : r.personId && s.people.some((p) => p.id === r.personId) && <a className="small" href={`#/people/${r.personId}`}>Person</a>}</div>)}{!s.runs.length && <p className="pad muted">No rule has run yet.</p>}</div></section>
      </div>
    </>
  )
}
