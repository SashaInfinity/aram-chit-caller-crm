import { Download, Plus, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { go } from '../App.tsx'
import { lastContact } from '../core/engine.ts'
import { inSegment, lastSentiment, toCsv } from '../core/selectors.ts'
import type { Segment, SegField, SegRule } from '../core/types.ts'
import { dispatch, useApp } from '../store.ts'
import { PeopleArt } from '../ui/art.tsx'
import { PersonForm } from '../ui/forms.tsx'
import { Avatar, Confirm, date, download, Empty, Field, Head, LANG_LABEL, Modal, plural, Segmented, Sentiment, SENT_LABEL, SOURCES, STAGE_LABEL } from '../ui/kit.tsx'

export function People() {
  const { s, can, now } = useApp(); const [kind, setKind] = useState<'all' | 'lead' | 'member'>('all'); const [seg, setSeg] = useState<string | null>(null); const [q, setQ] = useState('')
  const [add, setAdd] = useState(false); const [edit, setEdit] = useState<Segment | 'new' | null>(null); const [sel, setSel] = useState<Set<string>>(new Set()); const [tag, setTag] = useState('')
  const g = s.segments.find((x) => x.id === seg)
  const sizes = useMemo(() => Object.fromEntries(s.segments.map((x) => [x.id, s.people.filter((p) => inSegment(s, p, x, now)).length])), [s, now])
  const list = s.people.filter((p) => (kind === 'all' || p.kind === kind) && (!g || inSegment(s, p, g, now)) && (!q || `${p.name} ${p.area} ${p.source} ${p.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => a.name.localeCompare(b.name))
  const picked = list.filter((p) => sel.has(p.id)).map((p) => p.id); const bulk = can('people.edit')
  const exportCsv = async () => {
    const rows = picked.length ? list.filter((p) => sel.has(p.id)) : list
    if (!(await dispatch({ type: 'export.log', what: 'people', count: rows.length }, true)).ok) return
    download('people.csv', toCsv([['Name', 'Type', 'Stage', 'Phone', 'Language', 'Area', 'Source', 'Group', 'Tags', 'Follow-up consent'], ...rows.map((p) => [p.name, p.kind, STAGE_LABEL[p.stage], p.phone, LANG_LABEL[p.language], p.area, p.source, p.group, p.tags.join('; '), p.followUpConsent ? 'Yes' : 'No'])]), 'text/csv')
  }
  return (
    <>
      <Head title="People" sub={`${plural(s.people.filter((p) => p.kind === 'lead').length, 'lead')} and ${plural(s.people.filter((p) => p.kind === 'member').length, 'member')}.`}>{can('people.export') && <button className="btn" onClick={exportCsv}><Download size={18} aria-hidden="true" />Export {picked.length || list.length}</button>}{bulk && <button className="btn primary" onClick={() => setAdd(true)}><Plus size={18} aria-hidden="true" />Add a person</button>}</Head>
      <section aria-label="Segments" style={{ marginBottom: 16 }}>
        <div className="row" style={{ overflowX: 'auto', paddingBlock: 4, scrollbarWidth: 'thin' }}>
          {s.segments.map((x) => <button key={x.id} className="glass" aria-pressed={seg === x.id} onClick={() => setSeg(seg === x.id ? null : x.id)} style={{ padding: '10px 16px 10px 10px', borderRadius: 18, display: 'flex', gap: 10, alignItems: 'center', flex: 'none', outline: seg === x.id ? '3px solid var(--accent)' : undefined, outlineOffset: -1 }}><span className={`avatar sm h${x.hue} num`} style={{ width: 34, height: 34 }}>{sizes[x.id]}</span><b>{x.name}</b></button>)}
          {can('segments.edit') && <button className="btn quiet" onClick={() => setEdit('new')}><Plus size={17} aria-hidden="true" />New segment</button>}
        </div>
      </section>
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <Segmented label="Type" value={kind} onChange={setKind} options={[['all', 'Everyone'], ['lead', 'Leads'], ['member', 'Members']]} />
        <input className="input sm" type="search" aria-label="Filter people" placeholder="Name, area or tag" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 150px', maxWidth: 260 }} />
        {g && can('segments.edit') && <button className="btn sm quiet" onClick={() => setEdit(g)}>Edit “{g.name}”</button>}
      </div>
      {picked.length > 0 && bulk && <form className="glass pad row wrap" style={{ marginBottom: 14, paddingBlock: 12 }} onSubmit={async (e) => { e.preventDefault(); if ((await dispatch({ type: 'person.tag', ids: picked, tag })).ok) { setTag(''); setSel(new Set()) } }}>
        <b>{picked.length} selected</b><input className="input sm" aria-label="Tag to add" placeholder="Tag to add" value={tag} maxLength={24} onChange={(e) => setTag(e.target.value)} /><button className="btn sm" disabled={!tag.trim()}>Add tag</button>
        {can('people.reassign') && <select className="input sm" aria-label="Reassign to" value="" onChange={async (e) => { if ((await dispatch({ type: 'person.assign', ids: picked, ownerId: e.target.value })).ok) setSel(new Set()) }}><option value="">Reassign to…</option>{s.users.filter((u) => u.active && u.role !== 'auditor').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
        <button type="button" className="btn sm quiet" onClick={() => setSel(new Set())}>Clear</button></form>}
      <section className="glass">
        {list.length ? <div className="list">{list.map((p) => {
          const mood = lastSentiment(s, p.id), last = lastContact(s, p.id)
          return (
            <div key={p.id} className="li" style={{ paddingBlock: 6 }}>
              {bulk && <input type="checkbox" aria-label={`Select ${p.name}`} style={{ width: 20, height: 20, accentColor: 'var(--accent)', flex: 'none' }} checked={sel.has(p.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(p.id); else n.delete(p.id); setSel(n) }} />}
              <a className="row grow" href={`#/people/${p.id}`} style={{ color: 'inherit', textDecoration: 'none', gap: 13, paddingBlock: 7 }}>
                <Avatar who={p} /><span className="grow"><b className="clip" style={{ display: 'block' }}>{p.name}</b><span className="small muted clip" style={{ display: 'block' }}>{p.kind === 'member' ? `Member${p.group ? `, ${p.group}` : ''}` : STAGE_LABEL[p.stage]}{p.area && ` · ${p.area}`}</span></span>
                <span className="row wrap hide-m" style={{ gap: 6, justifyContent: 'flex-end', maxWidth: 260 }}>{p.tags.map((t) => <span key={t} className="chip t2">{t}</span>)}</span>
                {mood && <span className="hide-m"><Sentiment v={mood} /></span>}<span className="small muted" style={{ minWidth: 78, textAlign: 'right' }}>{last ? date(last) : 'Not spoken'}</span>
              </a>
            </div>
          )
        })}</div> : <Empty art={<PeopleArt />} title="Nobody matches"><p>Try another segment or clear the filter.</p><button className="btn sm" onClick={() => { setSeg(null); setQ(''); setKind('all') }}>Show everyone</button></Empty>}
      </section>
      {add && <PersonForm onClose={() => setAdd(false)} onMade={(id) => go(`people/${id}`)} />}
      {edit && <SegmentForm seg={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={(id) => setSeg(id)} />}
    </>
  )
}

const F: Record<SegField, { label: string; op: SegRule['op']; options?: [string, string][] }> = {
  kind: { label: 'Type', op: 'is', options: [['lead', 'Lead'], ['member', 'Member']] }, language: { label: 'Language', op: 'is', options: Object.entries(LANG_LABEL) },
  stage: { label: 'Stage', op: 'is', options: Object.entries(STAGE_LABEL) }, source: { label: 'Source', op: 'is', options: SOURCES.map((x) => [x, x]) }, area: { label: 'Area', op: 'is' }, tag: { label: 'Tag', op: 'is' },
  sentiment: { label: 'Mood of last call', op: 'is', options: Object.entries(SENT_LABEL) }, silentDays: { label: 'Days since last call', op: 'gte' },
  openTask: { label: 'Has an open task', op: 'is', options: [['yes', 'Yes'], ['no', 'No']] }, recording: { label: 'Recording consent', op: 'is', options: [['granted', 'Said yes'], ['declined', 'Declined'], ['withdrawn', 'Withdrawn'], ['not_asked', 'Not asked']] },
}
function SegmentForm({ seg, onClose, onDone }: { seg: Segment | null; onClose: () => void; onDone: (id: string | null) => void }) {
  const { s, now } = useApp(); const [name, setName] = useState(seg?.name ?? ''); const [hue, setHue] = useState(seg?.hue ?? 4); const [match, setMatch] = useState(seg?.match ?? 'all'); const [rules, setRules] = useState<SegRule[]>(seg?.rules ?? [{ field: 'kind', op: 'is', value: 'lead' }]); const [err, setErr] = useState(''); const [del, setDel] = useState(false)
  const set = (i: number, r: Partial<SegRule>) => setRules(rules.map((x, j) => (j === i ? { ...x, ...r } : x)))
  const hits = s.people.filter((p) => inSegment(s, p, { rules, match }, now))
  if (del) return <Confirm title={`Delete “${seg!.name}”?`} body="Only the saved segment goes. The people in it stay." action="Delete segment" onClose={() => setDel(false)} onYes={() => { void dispatch({ type: 'segment.delete', id: seg!.id }); onDone(null); onClose() }} />
  return (
    <Modal title={seg ? 'Edit segment' : 'New segment'} onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); const r = await dispatch({ type: 'segment.save', id: seg?.id, name, hue, match, rules }); if (r.ok) { onDone(r.id!); onClose() } else setErr(r.error!) }}>
        {err && <p role="alert" className="banner bad">{err}</p>}
        <Field label="Name"><input className="input" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <div className="row wrap" role="group" aria-label="Colour">{[1, 2, 3, 4, 5, 6].map((h) => <button type="button" key={h} className={`avatar sm h${h}`} style={{ border: 0, outline: h === hue ? '3px solid var(--ink)' : undefined, outlineOffset: 2 }} aria-label={`Colour ${h}`} aria-pressed={h === hue} onClick={() => setHue(h)} />)}</div>
        <Segmented label="Match" value={match} onChange={setMatch} options={[['all', 'Match every rule'], ['any', 'Match any rule']]} />
        {rules.map((r, i) => { const f = F[r.field]; return <div key={i} className="row wrap"><select className="input sm" style={{ flex: '1 1 150px' }} aria-label={`Rule ${i + 1} field`} value={r.field} onChange={(e) => { const k = e.target.value as SegField; set(i, { field: k, op: F[k].op, value: F[k].options?.[0][0] ?? (k === 'silentDays' ? '7' : '') }) }}>{Object.entries(F).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          {f.op === 'gte' ? <span className="small">at least</span> : <select className="input sm" aria-label={`Rule ${i + 1} condition`} value={r.op} onChange={(e) => set(i, { op: e.target.value as 'is' })}><option value="is">is</option><option value="not">is not</option></select>}
          {f.options ? <select className="input sm" style={{ flex: '1 1 130px' }} aria-label={`Rule ${i + 1} value`} value={r.value} onChange={(e) => set(i, { value: e.target.value })}>{f.options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select> : <input className="input sm" style={{ flex: '1 1 130px' }} aria-label={`Rule ${i + 1} value`} required type={r.field === 'silentDays' ? 'number' : 'text'} min={1} value={r.value} onChange={(e) => set(i, { value: e.target.value })} />}
          {rules.length > 1 && <button type="button" className="btn icon sm quiet" aria-label={`Remove rule ${i + 1}`} onClick={() => setRules(rules.filter((_, j) => j !== i))}><X size={17} /></button>}</div> })}
        {rules.length < 6 && <button type="button" className="btn sm" style={{ justifySelf: 'start' }} onClick={() => setRules([...rules, { field: 'language', op: 'is', value: 'ta' }])}><Plus size={16} aria-hidden="true" />Add rule</button>}
        <p className="banner" aria-live="polite"><span><b>{plural(hits.length, 'person', 'people')}</b> {hits.length > 0 && `now: ${hits.slice(0, 4).map((p) => p.name).join(', ')}${hits.length > 4 ? ' and others' : ''}`}</span></p>
        <div className="row"><span className="grow">{seg && <button type="button" className="btn danger" onClick={() => setDel(true)}><Trash2 size={17} aria-hidden="true" />Delete</button>}</span><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary">Save segment</button></div>
      </form>
    </Modal>
  )
}
