import { ArrowRight, Moon, Sun } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { go, type Theme } from '../App.tsx'
import { ROLE_LABEL } from '../core/permissions.ts'
import type { Role } from '../core/types.ts'
import { BACKEND, login, switchUser, useSnap } from '../store.ts'
import { HeroArt } from '../ui/art.tsx'
import { Avatar, Field } from '../ui/kit.tsx'

const WHAT: Partial<Record<Role, string>> = { owner: 'Sees everything. Sets roles, retention and connectors.', manager: 'Reviews AI drafts, assigns follow-ups, watches trends.', caller: 'Logs calls and works on their own people and tasks.', auditor: 'Checks activity. No numbers, recordings or transcripts.' }

export function Welcome({ theme, signedIn }: { theme: Theme; signedIn: boolean }) {
  const { state } = useSnap(); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); setErr(''); try { await login(String(f.get('name')), String(f.get('password'))); go('today') } catch (x) { setErr((x as Error).message) } finally { setBusy(false) } }
  const users = state?.users.filter((u) => u.active && u.id !== 'u4').slice(0, 4) ?? []
  return (
    <main className="welcome page">
      <div className="row spread"><span className="word" style={{ padding: 0 }}><b>Aram Chit Funds</b><span>Call Desk</span></span><div className="row">{BACKEND === 'local' && <span className="chip t3">Concept demo</span>}<button className="btn icon quiet" aria-label={theme.mode === 'dark' ? 'Use light mode' : 'Use dark mode'} onClick={() => theme.setMode(theme.mode === 'dark' ? 'light' : 'dark')}>{theme.mode === 'dark' ? <Sun size={20} /> : <Moon size={20} />}</button></div></div>
      <div className="hero-w">
        <div className="stack" style={{ gap: 18 }}>
          <h1 id="page-title" tabIndex={-1}>Every call remembered. Every promise kept.</h1>
          <p style={{ fontSize: '1.15rem', maxWidth: '48ch' }}>Tamil and English calls become a short summary and a list of next steps. A person checks each one before it counts.</p>
          {BACKEND === 'server' ? (
            <form className="glass pad stack" style={{ maxWidth: 400 }} onSubmit={submit}>{err && <p role="alert" className="banner bad">{err}</p>}<Field label="Name"><input className="input" name="name" autoComplete="username" required /></Field><Field label="Password"><input className="input" type="password" name="password" autoComplete="current-password" required /></Field><button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form>
          ) : <div className="row wrap"><button className="btn primary" onClick={() => { if (!signedIn) switchUser('u2'); go('today') }}>{signedIn ? 'Continue the demo' : 'Open the demo as manager'}<ArrowRight size={18} aria-hidden="true" /></button></div>}
        </div>
        <div className="art"><HeroArt /></div>
      </div>
      {BACKEND === 'local' && <>
        <h2 style={{ margin: '10px 0 12px' }}>Or pick a role to see what it can do</h2>
        <div className="roles">{users.map((u) => <button key={u.id} className="role glass" onClick={() => { switchUser(u.id); go('today') }}><Avatar who={u} /><b style={{ fontSize: '1.08rem' }}>{ROLE_LABEL[u.role]}</b><span className="small muted">{WHAT[u.role]}</span></button>)}</div>
        <p className="small muted" style={{ marginTop: 22, maxWidth: '78ch' }}>This is a design concept, not an official Aram Chit Funds service. Every name, number, call and voice is made up. What you do here stays in this browser. Please don't enter real customer details.</p>
      </>}
    </main>
  )
}
