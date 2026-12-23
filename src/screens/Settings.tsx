import { Download, Plus, RotateCcw, ShieldCheck, TriangleAlert, Upload } from 'lucide-react'
import { type FormEvent, Fragment, useRef, useState } from 'react'
import { go, type Theme, ThemePicker } from '../App.tsx'
import { verifyAudit } from '../core/engine.ts'
import { PERMISSIONS, ROLE_LABEL } from '../core/permissions.ts'
import type { Role } from '../core/types.ts'
import { BACKEND, backup, dispatch, resetDemo, restore, useApp } from '../store.ts'
import { Avatar, Confirm, download, Field, full, Head, Segmented, Simulated } from '../ui/kit.tsx'

const ROLES: Role[] = ['owner', 'manager', 'caller', 'auditor']
const GUIDE: Record<string, string[]> = {
  telephony: ['A business phone provider account in the company’s name', 'A recorded consent announcement and a way to opt out', 'A webhook address on your own server, with signature checks'],
  transcription: ['A speech service that covers Tamil and English', 'A written agreement on where audio is stored and for how long', 'The access key kept on the server, never in the browser'],
  analysis: ['A model provider account with training on your data switched off', 'The same output shape this app already uses, so review stays the same', 'A test on consented Tamil calls before staff rely on it'],
  messaging: ['An approved business sender and message templates', 'Proof of opt-in for each person', 'A person presses send; nothing goes out on its own'],
  calendar: ['A shared calendar and a service account limited to it', 'Initials or codes in event titles instead of full names', 'Until then, use the calendar button on any task'],
}
export function Settings({ tab, theme }: { tab?: string; theme: Theme }) {
  const { can } = useApp(); const at = (['look', 'privacy', 'connectors', 'team', 'data'] as const).find((x) => x === tab) ?? 'look'
  return (
    <>
      <Head title="Settings" />
      <div style={{ marginBottom: 16 }}><Segmented label="Settings section" value={at} onChange={(v) => go(`settings/${v}`)} options={[['look', 'Appearance'], ['privacy', 'Consent and retention'], ['connectors', 'Connectors'], ['team', 'Team and roles'], ...(BACKEND === 'local' ? [['data', 'Demo data'] as ['data', string]] : [])]} /></div>
      {at === 'look' && <section className="glass pad stack" style={{ maxWidth: 420 }}><h2>Theme</h2><ThemePicker t={theme} /><p className="small muted">Saved on this device only.</p></section>}
      {at === 'privacy' && <Privacy edit={can('settings.edit')} />}{at === 'connectors' && <Connectors edit={can('settings.edit')} />}{at === 'team' && <Team edit={can('team.manage')} />}{at === 'data' && BACKEND === 'local' && <Data />}
    </>
  )
}
const ReadOnly = () => <p className="banner"><ShieldCheck size={18} aria-hidden="true" /><span>You can view these settings. Only an owner can change them.</span></p>

function Privacy({ edit }: { edit: boolean }) {
  const { s } = useApp(); const [a, setA] = useState(String(s.org.audioDays)); const [t, setT] = useState(String(s.org.transcriptDays)); const [ask, setAsk] = useState(false)
  return (
    <div className="cols half">
      <section className="glass pad stack"><h2>How long content is kept</h2>{!edit && <ReadOnly />}
        <form className="stack" onSubmit={(e) => { e.preventDefault(); setAsk(true) }}><div className="grid2"><Field label="Recordings, in days"><input className="input" type="number" min={1} max={365} required disabled={!edit} value={a} onChange={(e) => setA(e.target.value)} /></Field><Field label="Transcripts and drafts, in days"><input className="input" type="number" min={1} max={1095} required disabled={!edit} value={t} onChange={(e) => setT(e.target.value)} /></Field></div>{edit && <button className="btn primary" style={{ justifySelf: 'start' }}>Save retention</button>}</form>
        <p className="small muted">Older content is deleted automatically. The call entry and written note stay.</p></section>
      <section className="glass pad stack"><h2>What to say before recording</h2>
        <blockquote style={{ margin: 0 }} className="banner"><span lang="ta">வணக்கம், அறம் சிட் ஃபண்ட்ஸ். சேவையை மேம்படுத்த இந்த அழைப்பை பதிவு செய்யலாமா? வேண்டாம் என்றாலும் நாங்கள் உதவுவோம்.</span></blockquote>
        <blockquote style={{ margin: 0 }} className="banner"><span>Hello, this is Aram Chit Funds. May we record this call to improve our service? We will help you either way.</span></blockquote>
        <ul style={{ margin: 0, paddingLeft: 20 }} className="stack tight"><li>No yes means no recording, transcript or AI.</li><li>Withdrawing consent deletes the content of every call.</li><li>The app never dials, scores or decides eligibility.</li></ul></section>
      {ask && <Confirm title="Change retention?" body={`Recordings older than ${a} days and transcripts older than ${t} days will be deleted now. This can't be undone.`} action="Save and delete old content" onClose={() => setAsk(false)} onYes={() => dispatch({ type: 'settings.retention', audioDays: Number(a), transcriptDays: Number(t) })} />}
    </div>
  )
}
function Connectors({ edit }: { edit: boolean }) {
  const { s } = useApp()
  return (
    <div className="stack" style={{ gap: 16 }}>
      <p className="banner warn"><TriangleAlert size={18} aria-hidden="true" /><span>Every connector here is simulated. No outside service is contacted and no key is stored. Each one lists what a real, authorised connection needs.</span></p>{!edit && <ReadOnly />}
      <div className="cols half">{s.connectors.map((k) => <section key={k.id} className="glass pad stack"><div className="row spread"><div className="row wrap"><h2>{k.name}</h2><Simulated /></div><input type="checkbox" className="switch" aria-label={`Simulate ${k.name}`} checked={k.enabled} disabled={!edit} onChange={(e) => dispatch({ type: 'connector.set', id: k.id, enabled: e.target.checked })} /></div><p>{k.purpose}.</p>
        <details><summary style={{ cursor: 'pointer', fontWeight: 600 }}>What a real connection needs</summary><ul className="stack tight small" style={{ paddingLeft: 20, marginBottom: 0 }}>{GUIDE[k.id]?.map((g) => <li key={g}>{g}</li>)}</ul></details>
        <div className="row wrap">{edit && <button className="btn sm" disabled={!k.enabled} onClick={() => dispatch({ type: 'connector.set', id: k.id, test: true })}>Run simulated test</button>}<span className="small muted">{k.lastTest ? `Last simulated test ${full(k.lastTest)}` : 'Not tested'}</span></div></section>)}</div>
    </div>
  )
}
function Team({ edit }: { edit: boolean }) {
  const { s, me } = useApp(); const groups = [...new Set(PERMISSIONS.map((p) => p.group))]
  const add = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const el = e.currentTarget; const f = new FormData(el); if ((await dispatch({ type: 'user.add', name: String(f.get('name')), role: f.get('role') as Role })).ok) el.reset() }
  return (
    <div className="stack" style={{ gap: 18 }}>{!edit && <ReadOnly />}
      <section className="glass"><h2 className="pad" style={{ paddingBottom: 6 }}>Team</h2><div className="list">{s.users.map((u) => <div key={u.id} className="li" style={{ flexWrap: 'wrap' }}><Avatar who={u} /><b className="grow">{u.name}{u.id === me.id && ' (you)'}</b><select className="input sm" aria-label={`Role for ${u.name}`} disabled={!edit || u.id === me.id} value={u.role} onChange={(e) => dispatch({ type: 'user.set', id: u.id, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select><label className="row small">Active<input type="checkbox" className="switch" checked={u.active} disabled={!edit || u.id === me.id} onChange={(e) => dispatch({ type: 'user.set', id: u.id, active: e.target.checked })} /></label></div>)}
        {edit && BACKEND === 'local' && <form className="li" style={{ flexWrap: 'wrap' }} onSubmit={add}><input className="input sm grow" name="name" required maxLength={60} aria-label="New team member's name" placeholder="New team member's name" /><select className="input sm" name="role" aria-label="New team member's role" defaultValue="caller">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select><button className="btn sm"><Plus size={16} aria-hidden="true" />Add</button></form>}</div></section>
      <section className="glass pad stack"><h2>What each role can do</h2><div className="tablewrap" tabIndex={0} role="region" aria-label="Role permissions"><table><thead><tr><th>Permission</th>{ROLES.map((r) => <th key={r} style={{ textAlign: 'center' }}>{ROLE_LABEL[r]}</th>)}</tr></thead><tbody>{groups.map((g) => <Fragment key={g}><tr><th colSpan={5} scope="colgroup" style={{ paddingTop: 16, color: 'var(--accent)' }}>{g}</th></tr>{PERMISSIONS.filter((p) => p.group === g).map((p) => <tr key={p.id}><td>{p.label}</td>{ROLES.map((r) => <td key={r} style={{ textAlign: 'center' }}><input type="checkbox" style={{ width: 20, height: 20, accentColor: 'var(--accent)' }} aria-label={`${ROLE_LABEL[r]}: ${p.label}`} checked={s.roles[r].includes(p.id)} disabled={!edit || r === 'owner'} onChange={(e) => dispatch({ type: 'role.set', role: r, permission: p.id, on: e.target.checked })} /></td>)}</tr>)}</Fragment>)}</tbody></table></div></section>
    </div>
  )
}
function Data() {
  const { me } = useApp(); const file = useRef<HTMLInputElement>(null); const [ask, setAsk] = useState(false); const owner = me.role === 'owner'
  return (
    <section className="glass pad stack" style={{ maxWidth: 640 }}><h2>Demo data</h2><p>Your changes are saved in this browser only. Clearing site data removes them.</p>{!owner && <p className="banner"><span>Switch to the owner role to back up or restore.</span></p>}
      <div className="row wrap"><button className="btn" disabled={!owner} onClick={() => download('aram-demo-backup.json', backup(), 'application/json')}><Download size={17} aria-hidden="true" />Download backup</button><button className="btn" disabled={!owner} onClick={() => file.current?.click()}><Upload size={17} aria-hidden="true" />Restore backup</button><input ref={file} type="file" accept="application/json" hidden aria-label="Backup file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) restore(await f.text()); e.target.value = '' }} /><button className="btn danger" onClick={() => setAsk(true)}><RotateCcw size={17} aria-hidden="true" />Reset demo</button></div>
      <p className="small muted">Backups don't include audio files you uploaded.</p>{ask && <Confirm title="Reset the demo?" body="Everything you changed in this browser is replaced with the original sample data." action="Reset demo" onClose={() => setAsk(false)} onYes={resetDemo} />}</section>
  )
}

const ACTION: Record<string, string> = {
  'call.log': 'Call logged', 'call.note': 'Call note saved', 'call.handled': 'Missed call returned', 'call.unflag': 'Flag cleared', 'call.removeAudio': 'Recording deleted', 'analysis.draft': 'AI draft made', 'analysis.edit': 'AI draft edited', 'analysis.restore': 'AI draft restored', 'analysis.approve': 'AI draft approved',
  'person.create': 'Person added', 'person.update': 'Person edited', 'person.assign': 'Person reassigned', 'person.tag': 'Tag added', 'person.stage': 'Stage changed', 'person.note': 'Note added', 'person.consent': 'Consent changed', 'person.erase': 'Person erased',
  'task.create': 'Task created', 'task.update': 'Task edited', 'task.complete': 'Task completed', 'task.reopen': 'Task reopened', 'segment.save': 'Segment saved', 'segment.delete': 'Segment deleted', 'workflow.set': 'Workflow changed', 'workflow.run': 'Workflow ran', 'connector.set': 'Connector changed',
  'settings.retention': 'Retention changed', 'retention.run': 'Old content deleted', 'role.set': 'Permission changed', 'user.add': 'Team member added', 'user.set': 'Team member changed', 'session.login': 'Signed in', export: 'Data exported', 'system.start': 'Workspace started',
}
export function Audit() {
  const { s, can } = useApp(); const [q, setQ] = useState(''); const [n, setN] = useState(40); const broken = verifyAudit(s.audit)
  const who = (id: string) => (id === 'system' ? 'System' : s.users.find((u) => u.id === id)?.name ?? 'Former user')
  const target = (id: string) => { const c = s.calls.find((x) => x.id === id); const p = s.people.find((x) => x.id === (c?.personId ?? id)); const t = s.tasks.find((x) => x.id === id)?.title ?? s.workflows.find((x) => x.id === id)?.name ?? s.segments.find((x) => x.id === id)?.name ?? s.users.find((x) => x.id === id)?.name ?? s.connectors.find((x) => x.id === id)?.name; return p ? `${c ? 'Call with ' : ''}${p.name}` : id === 'org' ? 'Workspace' : t ?? `Code ${id}` }
  const rows = [...s.audit].reverse().filter((e) => !q || `${who(e.actorId)} ${ACTION[e.action] ?? e.action} ${target(e.target)} ${e.detail}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <Head title="Audit log" sub="Every change, in order. Each entry is linked to the one before it, so edits show up.">{can('people.export') && <button className="btn" onClick={async () => { if ((await dispatch({ type: 'export.log', what: 'audit log', count: s.audit.length }, true)).ok) download('audit-log.json', JSON.stringify(s.audit, null, 1), 'application/json') }}><Download size={18} aria-hidden="true" />Export log</button>}</Head>
      {broken === null ? <p className="banner good" style={{ marginBottom: 14 }}><ShieldCheck size={18} aria-hidden="true" /><span>Checked just now: all {s.audit.length} entries are intact.</span></p> : <p className="banner bad" role="alert" style={{ marginBottom: 14 }}><TriangleAlert size={18} aria-hidden="true" /><span>The log was altered at entry {broken}.</span></p>}
      <input className="input sm" type="search" aria-label="Filter the log" placeholder="Person, action or detail" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 14, width: 280 }} />
      <section className="glass tablewrap" tabIndex={0} role="region" aria-label="Audit entries"><table className="wide"><thead><tr><th>Entry</th><th>When</th><th>Who</th><th>Action</th><th>About</th><th>Detail</th></tr></thead><tbody>{rows.slice(0, n).map((e) => <tr key={e.seq}><td className="num">{e.seq}</td><td className="num" style={{ whiteSpace: 'nowrap' }}>{full(e.at)}</td><td>{who(e.actorId)}</td><td><span className="chip">{ACTION[e.action] ?? e.action}</span></td><td>{target(e.target)}</td><td className="muted">{e.detail}</td></tr>)}</tbody></table></section>
      {rows.length > n && <button className="btn" style={{ marginTop: 14 }} onClick={() => setN(n + 60)}>Show more</button>}
    </>
  )
}
