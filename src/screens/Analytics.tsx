import { Download } from 'lucide-react'
import { useState } from 'react'
import { DAY, metrics, startOfDay, toCsv } from '../core/selectors.ts'
import { dispatch, useApp } from '../store.ts'
import { Bars, DayColumns, Legend } from '../ui/charts.tsx'
import { PhoneArt } from '../ui/art.tsx'
import { date, download, dur, Empty, Head, LANG_LABEL, Segmented, SENT_LABEL, STAGE_LABEL } from '../ui/kit.tsx'

export function Analytics() {
  const { s, now, can } = useApp(); const [days, setDays] = useState<'7' | '14' | '30'>('30'); const [agent, setAgent] = useState(''); const [table, setTable] = useState(false)
  const m = metrics(s, { from: startOfDay(now) - (Number(days) - 1) * DAY, to: now + 1, agentId: agent }); const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')
  const leads = s.people.filter((p) => !agent || p.ownerId === agent), team = s.users.filter((u) => s.calls.some((c) => c.agentId === u.id))
  const save = async () => { if ((await dispatch({ type: 'export.log', what: 'analytics', count: m.days.length }, true)).ok) download('calls-per-day.csv', toCsv([['Day', 'Answered', 'Missed'], ...m.days.map((d) => [date(d.day), d.completed, d.missed])]), 'text/csv') }
  return (
    <>
      <Head title="Analytics" sub="How calls are handled. Nothing here rates a person's finances.">{can('people.export') && <button className="btn" onClick={save}><Download size={18} aria-hidden="true" />Export days</button>}</Head>
      <div className="row wrap" style={{ marginBottom: 16 }}><Segmented label="Period" value={days} onChange={setDays} options={[['7', '7 days'], ['14', '14 days'], ['30', '30 days']]} /><select className="input sm" aria-label="Team member" value={agent} onChange={(e) => setAgent(e.target.value)}><option value="">Whole team</option>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
      {!m.total ? <section className="glass"><Empty art={<PhoneArt />} title="No calls in this period" /></section> : <>
        <div className="kpis">
          <div className="kpi glass"><strong className="num">{m.total}</strong><span>Calls, {pct(m.completed, m.total)} answered</span></div>
          <div className="kpi glass"><strong className="num">{m.callbackHours === null ? '–' : `${m.callbackHours.toFixed(1)} h`}</strong><span>Average time to return a missed call</span></div>
          <div className="kpi glass"><strong className="num">{pct(m.consentRate, 1)}</strong><span>Answered calls with recording consent</span></div>
          <div className="kpi glass"><strong className="num">{dur(m.avgSeconds)}</strong><span>Average call length</span></div>
        </div>
        <section className="glass pad stack" style={{ marginBottom: 18 }}>
          <div className="row spread wrap"><h2>Calls per day</h2><div className="row wrap" style={{ gap: 18 }}><Legend series={[{ name: 'Answered', color: 'var(--s1)' }, { name: 'Missed', color: 'var(--s2)' }]} /><button className="btn sm" aria-pressed={table} onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button></div></div>
          {table ? <div className="tablewrap" tabIndex={0} role="region" aria-label="Table"><table><thead><tr><th>Day</th><th>Answered</th><th>Missed</th></tr></thead><tbody>{[...m.days].reverse().map((d) => <tr key={d.day}><td>{date(d.day)}</td><td className="num">{d.completed}</td><td className="num">{d.missed}</td></tr>)}</tbody></table></div> : <DayColumns days={m.days} />}
        </section>
        <div className="cols half">
          <section className="glass pad stack"><h2>How callers felt</h2><Bars rows={(['positive', 'neutral', 'negative'] as const).map((k) => ({ label: SENT_LABEL[k], value: m.sentiment[k] ?? 0, note: `(${pct(m.sentiment[k] ?? 0, m.analysed)})`, color: k === 'positive' ? 'var(--good)' : k === 'negative' ? 'var(--bad)' : 'var(--neutral)' }))} /><p className="small muted">From {m.analysed} drafts. People corrected {m.edited} of them.</p></section>
          <section className="glass pad stack"><h2>What calls were about</h2>{m.topics.length ? <Bars rows={m.topics.slice(0, 7).map(([label, value]) => ({ label, value }))} /> : <p className="muted">No topics yet.</p>}</section>
          <section className="glass pad stack"><h2>Languages</h2><Bars rows={(['ta', 'en', 'mixed'] as const).map((k) => ({ label: LANG_LABEL[k], value: m.language[k] ?? 0, note: `(${pct(m.language[k] ?? 0, m.analysed)})`, color: 'var(--s3)' }))} /></section>
          <section className="glass pad stack"><h2>Pipeline now</h2><Bars rows={(['new', 'contacted', 'meeting', 'documents', 'joined'] as const).map((k) => ({ label: STAGE_LABEL[k], value: leads.filter((p) => p.stage === k).length }))} /></section>
        </div>
        {!agent && <section className="glass pad stack" style={{ marginTop: 18 }}><h2>By team member</h2><div className="tablewrap" tabIndex={0} role="region" aria-label="Table"><table><thead><tr><th>Name</th><th>Answered</th><th>Missed</th><th>Returned</th><th>Average length</th><th>Open tasks</th></tr></thead><tbody>{team.map((u) => { const x = metrics(s, { from: startOfDay(now) - (Number(days) - 1) * DAY, to: now + 1, agentId: u.id }); return <tr key={u.id}><td><b>{u.name}</b></td><td className="num">{x.completed}</td><td className="num">{x.missed}</td><td className="num">{x.handled}</td><td className="num">{dur(x.avgSeconds)}</td><td className="num">{s.tasks.filter((t) => t.ownerId === u.id && t.status === 'open').length}</td></tr> })}</tbody></table></div></section>}
      </>}
    </>
  )
}
