import { ArrowLeft, Check, Flag, MicOff, Pause, Pencil, Play, Plus, RotateCcw, ShieldCheck, Trash2, Undo2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { audioUrl } from '../blobs.ts'
import type { ActionItem, Call } from '../core/types.ts'
import { dispatch, useApp } from '../store.ts'
import { PhoneArt } from '../ui/art.tsx'
import { TaskForm } from '../ui/forms.tsx'
import { Avatar, Confidence, Confirm, dur, Empty, full, LANG_LABEL, rel, Segmented, Sentiment, SENT_LABEL, Simulated, toLocal } from '../ui/kit.tsx'

export function CallDetail({ id }: { id: string }) {
  const { s, can, now } = useApp(); const c = s.calls.find((x) => x.id === id)
  const audio = useRef<HTMLAudioElement>(null); const [t, setT] = useState(0); const [playing, setPlaying] = useState(false); const [url, setUrl] = useState<string | null>(null); const [err, setErr] = useState(''); const [speed, setSpeed] = useState(1)
  const [task, setTask] = useState(false); const [ask, setAsk] = useState<'withdraw' | 'audio' | null>(null); const [en, setEn] = useState(true); const src = c?.audio?.src
  useEffect(() => {
    if (!src) { setUrl(null); return }
    let off = false, made = ''
    audioUrl(src).then((r) => { if (off) { if (r.revoke) URL.revokeObjectURL(r.url); return } if (r.revoke) made = r.url; setUrl(r.url) }).catch((e) => setErr(e.message))
    return () => { off = true; if (made) URL.revokeObjectURL(made) }
  }, [src])
  useEffect(() => { if (!playing) return; let f = 0; const tick = () => { setT(audio.current?.currentTime ?? 0); f = requestAnimationFrame(tick) }; f = requestAnimationFrame(tick); return () => cancelAnimationFrame(f) }, [playing])
  if (!c) return <Empty art={<PhoneArt />} title="This call isn't available"><p>It may have been erased, or your role can't see it.</p><a href="#/calls">Back to calls</a></Empty>
  const p = s.people.find((x) => x.id === c.personId)!, agent = s.users.find((u) => u.id === c.agentId), a = c.analysis
  const seek = (x: number, play = false) => { const el = audio.current; if (!el) return; el.currentTime = x; setT(x); if (play) void el.play().catch(() => setErr('Your browser blocked playback. Press play again.')) }
  const line = c.transcript.findIndex((l) => l.t && t >= l.t[0] && t < l.t[1] + 0.42); const started = playing || t > 0
  const colour = (i: number) => { const x = (i / (c.audio!.peaks.length || 1)) * c.duration; const l = c.transcript.find((k) => k.t && x >= k.t[0] - 0.2 && x < k.t[1] + 0.2); return l ? (l.who === 'a' ? 'var(--accent-2)' : 'var(--accent)') : 'var(--accent)' }
  const translated = c.transcript.some((l) => l.en)
  return (
    <>
      <a href="#/calls" className="row small" style={{ marginBottom: 10, width: 'fit-content', gap: 5 }}><ArrowLeft size={16} aria-hidden="true" />Calls</a>
      <div className="head">
        <div className="row" style={{ gap: 14 }}><Avatar who={p} size="lg" /><div><h1 id="page-title" tabIndex={-1}><a href={`#/people/${p.id}`} style={{ color: 'inherit', textDecorationThickness: 2 }}>{p.name}</a></h1><p>{c.status === 'missed' ? 'Missed call' : c.direction === 'inbound' ? 'They called' : 'We called'}, {rel(c.at, now)}{agent && `, with ${agent.name}`}</p></div></div>
        <div className="row wrap page-actions">
          {can('tasks.edit') && <button className="btn" onClick={() => setTask(true)}><Plus size={18} aria-hidden="true" />Task</button>}
          {a && c.review === 'needs_review' && (can('analysis.approve') ? <button className="btn primary" onClick={() => dispatch({ type: 'analysis.approve', id })}><Check size={18} aria-hidden="true" />Approve draft</button> : can('analysis.edit') && <span className="chip warn">Waiting for a manager</span>)}
          {c.review === 'approved' && <span className="chip good"><Check size={14} aria-hidden="true" />Approved</span>}
        </div>
      </div>
      {c.flagged && <div className="banner bad" style={{ marginBottom: 14 }}><Flag size={18} aria-hidden="true" /><span className="grow">This caller sounded unhappy, so the call was flagged for a manager.</span>{can('analysis.approve') && <button className="link" onClick={() => dispatch({ type: 'call.unflag', id })}>Clear flag</button>}</div>}
      <div className="cols main">
        <div className="stack" style={{ gap: 18 }}>
          {c.audio && (
            <section className="glass pad stack" aria-label="Recording">
              <div className="row" style={{ gap: 16 }}>
                <button className="play" disabled={!url} aria-label={playing ? 'Pause' : 'Play recording'} onClick={() => { const el = audio.current!; if (playing) el.pause(); else void el.play().catch(() => setErr('This recording could not be played.')) }}>{playing ? <Pause size={24} /> : <Play size={24} style={{ marginLeft: 3 }} />}</button>
                <div className="ribbon grow">
                  {c.audio.peaks.map((h, i) => <i key={i} className={!started || (i / c.audio!.peaks.length) * c.duration <= t ? 'past' : ''} style={{ ['--h' as string]: h, ['--n' as string]: i, ['--c' as string]: colour(i) }} />)}
                  {started && <b style={{ ['--x' as string]: `${Math.min(100, (t / c.duration) * 100)}%` }} />}
                  <input type="range" min={0} max={c.duration} step={0.1} value={t} aria-label="Position in recording" aria-valuetext={`${dur(t)} of ${dur(c.duration)}`} onChange={(e) => seek(Number(e.target.value))} />
                </div>
              </div>
              <div className="row wrap spread small">
                <span className="num">{dur(t)} / {dur(c.duration)}</span>
                <span className="legend"><span><i className="dot" style={{ ['--c' as string]: 'var(--accent-2)' }} />{agent?.name ?? 'Team'}</span><span><i className="dot" style={{ ['--c' as string]: 'var(--accent)' }} />{p.name}</span></span>
                <Segmented label="Speed" value={String(speed)} onChange={(v) => { setSpeed(Number(v)); if (audio.current) audio.current.playbackRate = Number(v) }} options={[['0.75', '0.75×'], ['1', '1×'], ['1.5', '1.5×']]} />
              </div>
              {url && <audio ref={audio} src={url} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setT(0) }} onError={() => setErr('This recording could not be loaded.')} />}
              {err && <p role="alert" className="banner bad">{err}</p>}
              <p className="small muted">{c.audio.kind === 'synthetic' ? 'Computer-generated voices reading a made-up script. Nobody was recorded.' : 'Uploaded by your team with the caller’s consent.'}</p>
            </section>
          )}
          {!c.audio && c.status === 'completed' && <div className="banner"><MicOff size={18} aria-hidden="true" /><span>{!can('calls.listen') ? 'Your role can see that this call took place, but not what was said.' : c.consent === 'withdrawn' ? 'The caller withdrew consent, so the recording and transcript were deleted.' : c.audioRemoved ? `The recording is no longer kept. ${c.audioRemoved.reason}.` : c.consent === 'granted' ? 'No recording was attached to this call.' : c.consent === 'declined' ? 'The caller declined recording, so there is only a written note.' : 'Consent was not asked, so nothing was recorded.'}</span></div>}
          {c.transcript.length > 0 && (
            <section className="glass pad stack">
              <div className="row spread wrap"><h2>Transcript</h2>{translated && <label className="row small"><input type="checkbox" className="switch" checked={en} onChange={(e) => setEn(e.target.checked)} />Show English</label>}</div>
              <div className="lines">{c.transcript.map((l, i) => {
                const mark = a?.sentiment.lines.includes(i), body = <><span className="who">{l.who === 'a' ? agent?.name ?? 'Team' : p.name}{l.t && <span className="num" style={{ fontWeight: 450 }}>{dur(l.t[0])}</span>}{mark && <span style={{ color: a!.sentiment.label === 'negative' ? 'var(--bad)' : 'var(--good)' }}>Shaped the mood reading</span>}</span><span lang={/[\u0b80-\u0bff]/.test(l.text) ? 'ta' : 'en'}>{l.text}</span>{en && l.en && <span className="en">{l.en}</span>}</>
                return l.t && url ? <button key={i} id={`line-${i}`} className={`line ${l.who} ${line === i && started ? 'now' : ''}`} onClick={() => seek(l.t![0], true)} aria-label={`Play from ${dur(l.t[0])}: ${l.text}`}>{body}</button> : <div key={i} id={`line-${i}`} className={`line ${l.who}`}>{body}</div>
              })}</div>
            </section>
          )}
          <Note c={c} />
        </div>
        <div className="stack" style={{ gap: 18 }}>
          {a && can('calls.listen') && <Review c={c} />}
          {a && !can('calls.listen') && <section className="glass pad stack"><h2>AI draft</h2><div className="row wrap"><Sentiment v={a.sentiment.label} /><span className="chip">{LANG_LABEL[a.language]}</span></div><p className="muted small">The summary is hidden for your role.</p></section>}
          <section className="glass pad stack">
            <div className="row"><ShieldCheck size={20} aria-hidden="true" color="var(--accent-2)" /><h2>Recording consent</h2></div>
            <p>{c.consent === 'granted' ? 'The caller said yes during the call.' : c.consent === 'declined' ? 'The caller said no.' : c.consent === 'withdrawn' ? 'Withdrawn. Content was deleted.' : c.status === 'missed' ? 'Not needed for a missed call.' : 'Not asked.'}</p>
            {c.consent === 'granted' && c.audio && <p className="small muted">The recording is deleted after {s.org.audioDays} days, on {full(c.at + s.org.audioDays * 86_400_000)}.</p>}
            <div className="row wrap">{c.consent === 'granted' && can('people.edit') && <button className="btn sm" onClick={() => setAsk('withdraw')}>Withdraw consent</button>}{c.audio && can('analysis.approve') && <button className="btn sm danger" onClick={() => setAsk('audio')}><Trash2 size={16} aria-hidden="true" />Delete recording</button>}</div>
          </section>
        </div>
      </div>
      {task && <TaskForm onClose={() => setTask(false)} personId={p.id} callId={id} />}
      {ask === 'withdraw' && <Confirm title={`Withdraw consent for ${p.name}?`} body="This deletes the recordings, transcripts and AI drafts from every call with this person. It can't be undone. Written notes stay." action="Withdraw and delete" onClose={() => setAsk(null)} onYes={() => dispatch({ type: 'person.consent', id: p.id, status: 'withdrawn', method: 'Asked to stop' })} />}
      {ask === 'audio' && <Confirm title="Delete this recording?" body="The transcript and summary stay. The audio can't be brought back." action="Delete recording" onClose={() => setAsk(null)} onYes={() => dispatch({ type: 'call.removeAudio', id })} />}
    </>
  )
}

function Note({ c }: { c: Call }) {
  const { can } = useApp(); const [v, setV] = useState(c.note); useEffect(() => setV(c.note), [c.note])
  if (!can('calls.log')) return null
  return <section className="glass pad stack"><label className="stack" style={{ gap: 8 }}><h2>Your note</h2><textarea className="input" value={v} maxLength={1000} placeholder="Anything the next person should know" onChange={(e) => setV(e.target.value)} /></label>{v !== c.note && <button className="btn sm primary" style={{ justifySelf: 'start' }} onClick={() => dispatch({ type: 'call.note', id: c.id, text: v })}>Save note</button>}</section>
}

function Review({ c }: { c: Call }) {
  const { s, can } = useApp(); const a = c.analysis!; const edit = can('analysis.edit'); const [lang, setLang] = useState<'en' | 'ta'>('en'); const [draft, setDraft] = useState<string | null>(null); const [add, setAdd] = useState('')
  const by = (id?: string) => s.users.find((u) => u.id === id)?.name ?? 'someone'
  const saveText = async () => { if (draft === null) return; const r = await dispatch({ type: 'analysis.edit', id: c.id, ...(lang === 'en' ? { summaryEn: draft } : { summaryTa: draft }) }); if (r.ok) setDraft(null) }
  return (
    <section className="glass pad stack" aria-label="AI draft">
      <div className="row spread wrap"><h2>AI draft</h2><Simulated /></div>
      {a.guardrails.map((g) => <div key={g} className="banner warn"><ShieldCheck size={18} aria-hidden="true" /><span>{g}</span></div>)}
      <div className="stack tight">
        <div className="row spread wrap"><h3>Summary</h3><Segmented label="Summary language" value={lang} onChange={(v) => { setLang(v); setDraft(null) }} options={[['en', 'English'], ['ta', <span key="t" lang="ta" style={{ lineHeight: 1.2 }}>தமிழ்</span>]]} /></div>
        {draft === null ? <><p lang={lang}>{a.summary[lang] || 'No Tamil summary yet.'}</p><div className="row spread wrap"><Confidence v={a.summary.confidence} />{edit && <button className="btn sm quiet" onClick={() => setDraft(a.summary[lang])}><Pencil size={15} aria-hidden="true" />Edit summary</button>}</div></>
          : <><textarea className="input" aria-label="Summary text" lang={lang} rows={5} maxLength={1500} value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} /><div className="row"><button className="btn sm primary" onClick={saveText}>Save summary</button><button className="btn sm" onClick={() => setDraft(null)}>Cancel</button></div></>}
      </div>
      <div className="stack tight">
        <h3>How the caller felt</h3>
        {edit ? <Segmented label="Sentiment" value={a.sentiment.label} onChange={(v) => v !== a.sentiment.label && dispatch({ type: 'analysis.edit', id: c.id, sentiment: v })} options={(['positive', 'neutral', 'negative'] as const).map((v) => [v, SENT_LABEL[v]])} /> : <Sentiment v={a.sentiment.label} />}
        <Confidence v={a.sentiment.confidence} />
      </div>
      <div className="stack tight"><h3>Topics</h3><div className="row wrap" style={{ gap: 6 }}>{a.topics.map((t) => <span key={t} className="chip t2">{t}{edit && <button aria-label={`Remove topic ${t}`} style={{ border: 0, background: 'none', padding: 3, margin: '0 -6px 0 0', display: 'grid' }} onClick={() => dispatch({ type: 'analysis.edit', id: c.id, topics: a.topics.filter((x) => x !== t) })}><X size={14} /></button>}</span>)}{!a.topics.length && <span className="muted small">None found</span>}</div></div>
      <div><h3 style={{ marginBottom: 8 }}>Next steps</h3>
        {a.actions.map((x) => <Action key={x.id} x={x} c={c} edit={edit} />)}{!a.actions.length && <p className="muted small">The draft found no agreed next step.</p>}
        {edit && <form className="row" style={{ marginTop: 12 }} onSubmit={async (e) => { e.preventDefault(); if (add.trim() && (await dispatch({ type: 'analysis.action', id: c.id, text: add })).ok) setAdd('') }}><input className="input sm grow" aria-label="Add a next step" placeholder="Add a next step" value={add} maxLength={200} onChange={(e) => setAdd(e.target.value)} /><button className="btn sm" disabled={!add.trim()}>Add</button></form>}
      </div>
      <div className="small muted stack tight" style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
        <span>{a.engine}</span>{a.editedAt && <span>Edited by {by(a.editedBy)}, {full(a.editedAt)}</span>}{a.approvedAt && <span>Approved by {by(a.approvedBy)}, {full(a.approvedAt)}</span>}
        {edit && a.editedAt && <button className="btn sm quiet" style={{ justifySelf: 'start', marginLeft: -12 }} onClick={() => dispatch({ type: 'analysis.restore', id: c.id })}><RotateCcw size={15} aria-hidden="true" />Restore the original draft</button>}
      </div>
    </section>
  )
}
function Action({ x, c, edit }: { x: ActionItem; c: Call; edit: boolean }) {
  const { now } = useApp(); const [on, setOn] = useState(false); const [text, setText] = useState(x.text); const [due, setDue] = useState(x.due ? toLocal(x.due) : '')
  if (on) return <form className="act" style={{ gridTemplateColumns: '1fr' }} onSubmit={async (e) => { e.preventDefault(); if ((await dispatch({ type: 'analysis.action', id: c.id, actionId: x.id, text, due: due ? new Date(due).getTime() : null })).ok) setOn(false) }}><input className="input sm" style={{ width: '100%' }} aria-label="Next step" value={text} onChange={(e) => setText(e.target.value)} autoFocus /><input className="input sm" type="datetime-local" aria-label="Due" value={due} onChange={(e) => setDue(e.target.value)} /><div className="row"><button className="btn sm primary">Save step</button><button type="button" className="btn sm" onClick={() => setOn(false)}>Cancel</button></div></form>
  return (
    <div className={`act ${x.status === 'dismissed' ? 'off' : ''}`}>
      <div className="stack tight"><b className="t">{x.text}</b><span className="small muted">{x.due ? `Due ${rel(x.due, now)}` : 'No date agreed'}{x.line !== null && c.transcript[x.line] && <> · <button className="link small" style={{ padding: 0 }} onClick={() => { const el = document.getElementById(`line-${x.line}`); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.focus({ preventScroll: true }) }}>See the line</button></>}</span>{x.kind !== 'custom' ? <Confidence v={x.confidence} /> : <span className="small muted">Added by a person</span>}</div>
      {x.status === 'task' ? <span className="chip good" style={{ alignSelf: 'start' }}>Task</span> : edit && <div className="row" style={{ gap: 2, alignSelf: 'start' }}>{x.status === 'open' ? <><button className="btn icon sm quiet" aria-label={`Edit: ${x.text}`} onClick={() => setOn(true)}><Pencil size={16} /></button><button className="btn icon sm quiet" aria-label={`Dismiss: ${x.text}`} onClick={() => dispatch({ type: 'analysis.action', id: c.id, actionId: x.id, status: 'dismissed' })}><X size={18} /></button></> : <button className="btn icon sm quiet" aria-label={`Bring back: ${x.text}`} onClick={() => dispatch({ type: 'analysis.action', id: c.id, actionId: x.id, status: 'open' })}><Undo2 size={16} /></button>}</div>}
    </div>
  )
}
