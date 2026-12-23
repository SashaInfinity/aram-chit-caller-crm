import { Bell, ChartColumn, Ellipsis, House, ListChecks, LogOut, Moon, Palette, Phone, ScrollText, Search, Settings as Cog, SquareKanban, Sun, Users, Workflow } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ROLE_LABEL } from './core/permissions.ts'
import type { Permission } from './core/types.ts'
import { Analytics } from './screens/Analytics.tsx'
import { CallDetail } from './screens/CallDetail.tsx'
import { Calls } from './screens/Calls.tsx'
import { Audit, Settings } from './screens/Settings.tsx'
import { People } from './screens/People.tsx'
import { PersonDetail } from './screens/PersonDetail.tsx'
import { Pipeline } from './screens/Pipeline.tsx'
import { Tasks } from './screens/Tasks.tsx'
import { Today } from './screens/Today.tsx'
import { Welcome } from './screens/Welcome.tsx'
import { Workflows } from './screens/Workflows.tsx'
import { type App as AppValue, BACKEND, Ctx, logout, switchUser, useAppValue, useSnap, useToasts } from './store.ts'
import { Avatar, Empty, rel, time } from './ui/kit.tsx'
import { PhoneArt } from './ui/art.tsx'

const NAV: { to: string; label: string; icon: typeof Phone; perm?: Permission }[] = [
  { to: 'today', label: 'Today', icon: House }, { to: 'calls', label: 'Calls', icon: Phone }, { to: 'people', label: 'People', icon: Users }, { to: 'tasks', label: 'Tasks', icon: ListChecks },
  { to: 'pipeline', label: 'Pipeline', icon: SquareKanban }, { to: 'analytics', label: 'Analytics', icon: ChartColumn, perm: 'analytics.view' }, { to: 'workflows', label: 'Workflows', icon: Workflow },
  { to: 'audit', label: 'Audit log', icon: ScrollText, perm: 'audit.view' }, { to: 'settings', label: 'Settings', icon: Cog },
]
const getRoute = () => location.hash.replace(/^#\/?/, '').split('/')
function useRoute() {
  const [r, set] = useState(getRoute)
  useEffect(() => { const f = () => { set(getRoute()); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return r
}
export const go = (to: string) => { location.hash = `#/${to}` }

const THEMES = [['kanchi', 'Kanchi silk'], ['peacock', 'Peacock'], ['marigold', 'Marigold']] as const
export function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('aram-theme') ?? 'kanchi'); const [mode, setMode] = useState(() => localStorage.getItem('aram-mode') ?? 'light')
  useEffect(() => { document.documentElement.dataset.theme = theme; document.documentElement.dataset.mode = mode; localStorage.setItem('aram-theme', theme); localStorage.setItem('aram-mode', mode) }, [theme, mode])
  return { theme, setTheme, mode, setMode }
}
export type Theme = ReturnType<typeof useTheme>

export function App() {
  const [now, setNow] = useState(Date.now); useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t) }, [])
  const { ready } = useSnap(); const app = useAppValue(now); const theme = useTheme(); const route = useRoute()
  return (
    <>
      <div className="sky" aria-hidden="true"><i /><i /><i /></div>
      {ready && (app && route[0] ? <Ctx.Provider value={app}><Shell app={app} route={route} theme={theme} /></Ctx.Provider> : <Welcome theme={theme} signedIn={!!app} />)}
      <Toasts />
    </>
  )
}
function Toasts() { const t = useToasts(); return <div className="toasts" role="status" aria-live="polite">{t.map((x) => <div key={x.id} className={`toast ${x.bad ? 'err' : ''}`}>{x.text}</div>)}</div> }

function Pop({ open, onClose, children, style }: { open: boolean; onClose: () => void; children: ReactNode; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const d = (e: Event) => { if (!ref.current?.parentElement?.contains(e.target as Node)) onClose() }; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('pointerdown', d); document.addEventListener('keydown', k); return () => { document.removeEventListener('pointerdown', d); document.removeEventListener('keydown', k) }
  }, [open, onClose])
  return open ? <div ref={ref} className="pop" style={style}>{children}</div> : null
}

function Shell({ app, route, theme }: { app: AppValue; route: string[]; theme: Theme }) {
  const { s, me, now, can } = app; const [page, id] = route; const [more, setMore] = useState(false)
  const nav = NAV.filter((n) => !n.perm || can(n.perm))
  const mine = s.tasks.filter((t) => t.status === 'open' && t.ownerId === me.id)
  const counts: Record<string, number> = { calls: s.calls.filter((c) => c.review === 'needs_review').length, tasks: mine.filter((t) => t.due < now).length }
  const first = useRef(true)
  useEffect(() => { document.title = `${NAV.find((n) => n.to === page)?.label ?? 'Call Desk'} · Aram Chit Funds (concept demo)`; setMore(false); if (first.current) { first.current = false; return } document.getElementById('page-title')?.focus({ preventScroll: true }) }, [page, id])
  useReminders(app)
  const current = (to: string) => (page === to ? 'page' as const : undefined)
  const denied = NAV.find((n) => n.to === page)?.perm; const blocked = denied && !can(denied)
  const body = blocked ? <NoAccess /> : page === 'today' ? <Today /> : page === 'calls' ? (id ? <CallDetail key={id} id={id} /> : <Calls />) : page === 'people' ? (id ? <PersonDetail key={id} id={id} /> : <People />)
    : page === 'pipeline' ? <Pipeline /> : page === 'tasks' ? <Tasks /> : page === 'analytics' ? <Analytics /> : page === 'workflows' ? <Workflows /> : page === 'settings' ? <Settings tab={id} theme={theme} /> : page === 'audit' ? <Audit />
    : <Empty art={<PhoneArt />} title="This page does not exist"><a href="#/today">Go to Today</a></Empty>
  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('page-title')?.focus() }}>Skip to content</a>
      <nav className="nav glass" aria-label="Main">
        <a className="word" href="#/today"><b>Aram Chit Funds</b><span>Call Desk</span></a>
        {nav.map((n) => <a key={n.to} className="item" href={`#/${n.to}`} aria-current={current(n.to)}><n.icon size={20} aria-hidden="true" />{n.label}{counts[n.to] > 0 && <span className="count">{counts[n.to]}<span className="sr"> need attention</span></span>}</a>)}
        <div style={{ marginTop: 'auto', padding: '14px 10px 4px' }} className="small muted">{BACKEND === 'local' ? 'Concept demo. All people, calls and voices are made up.' : 'Self-hosted workspace'}</div>
      </nav>
      <div style={{ minWidth: 0 }}>
        <Top app={app} theme={theme} />
        <main id="main" key={`${page}/${id ?? ''}`} className="page">{body}</main>
      </div>
      <nav className="tabbar glass" aria-label="Main, mobile">
        {nav.slice(0, 4).map((n) => <a key={n.to} href={`#/${n.to}`} aria-current={current(n.to)}><n.icon size={22} aria-hidden="true" />{n.label}{counts[n.to] > 0 && <em>{counts[n.to]}</em>}</a>)}
        <button onClick={() => setMore(!more)} aria-expanded={more} aria-current={nav.slice(4).some((n) => n.to === page) ? 'page' : undefined}><Ellipsis size={22} aria-hidden="true" />More</button>
      </nav>
      {more && <div className="pop more" style={{ top: 'auto', bottom: 96, position: 'fixed' }}>{nav.slice(4).map((n) => <a key={n.to} className="item" href={`#/${n.to}`} onClick={() => setMore(false)}><n.icon size={20} aria-hidden="true" />{n.label}</a>)}</div>}
    </div>
  )
}
const NoAccess = () => <Empty art={<PhoneArt />} title="Your role can't open this page"><p>Ask an owner to change your permissions, or switch to another demo role.</p></Empty>

function Top({ app, theme }: { app: AppValue; theme: Theme }) {
  const { s, me, now } = app; const [q, setQ] = useState(''); const [open, setOpen] = useState<'search' | 'bell' | 'user' | 'theme' | null>(null); const [on, setOn] = useState(0)
  const close = useCallback(() => setOpen(null), []); const box = useRef<HTMLInputElement>(null)
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); box.current?.focus() } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase(); if (t.length < 2) return []
    const people = s.people.filter((p) => `${p.name} ${p.area} ${p.tags.join(' ')} ${p.phone}`.toLowerCase().includes(t)).slice(0, 5).map((p) => ({ to: `people/${p.id}`, a: p.name, b: `${p.kind === 'lead' ? 'Lead' : 'Member'}${p.area ? `, ${p.area}` : ''}` }))
    const calls = s.calls.filter((c) => c.transcript.some((l) => `${l.text} ${l.en}`.toLowerCase().includes(t)) || c.analysis?.summary.en.toLowerCase().includes(t)).slice(0, 5).map((c) => ({ to: `calls/${c.id}`, a: `Call with ${s.people.find((p) => p.id === c.personId)?.name}`, b: rel(c.at, now) }))
    return [...people, ...calls]
  }, [q, s, now])
  const pick = (to: string) => { go(to); setQ(''); close(); box.current?.blur() }
  const due = s.tasks.filter((t) => t.status === 'open' && t.ownerId === me.id && t.due < now + 86_400_000).sort((a, b) => a.due - b.due)
  return (
    <div className="top glass">
      <div className="search">
        <Search size={18} aria-hidden="true" />
        <input ref={box} className="input" type="search" role="combobox" aria-expanded={open === 'search' && hits.length > 0} aria-controls="hits" aria-label="Search people and calls" placeholder="Search" value={q}
          onChange={(e) => { setQ(e.target.value); setOn(0); setOpen('search') }} onFocus={() => setOpen('search')}
          onKeyDown={(e) => { if (e.key === 'ArrowDown' && hits.length) { e.preventDefault(); setOn((on + 1) % hits.length) } if (e.key === 'ArrowUp' && hits.length) { e.preventDefault(); setOn((on + hits.length - 1) % hits.length) } if (e.key === 'Enter' && hits[on]) pick(hits[on].to) }} />
        <Pop open={open === 'search' && q.trim().length >= 2} onClose={close} style={{ left: 0, right: 0 }}><div id="hits" role="listbox" aria-label="Results">{hits.map((h, i) => <button key={h.to} role="option" aria-selected={i === on} className={`opt ${i === on ? 'on' : ''}`} onClick={() => pick(h.to)}><span className="grow clip"><b>{h.a}</b></span><span className="small muted">{h.b}</span></button>)}{!hits.length && <p className="small muted" style={{ padding: 10 }}>Nothing matches “{q}”.</p>}</div></Pop>
      </div>
      <span className="grow hide-m" />
      <div style={{ position: 'relative' }}>
        <button className="btn icon quiet" aria-label="Appearance" aria-expanded={open === 'theme'} onClick={() => setOpen(open === 'theme' ? null : 'theme')}><Palette size={20} /></button>
        <Pop open={open === 'theme'} onClose={close} style={{ right: 0, width: 220 }}><ThemePicker t={theme} /></Pop>
      </div>
      <div style={{ position: 'relative' }}>
        <button className="btn icon quiet" aria-label={`Reminders, ${due.length} due soon`} aria-expanded={open === 'bell'} onClick={() => setOpen(open === 'bell' ? null : 'bell')} style={{ position: 'relative' }}><Bell size={20} />{due.length > 0 && <span className="count" style={{ position: 'absolute', top: -3, right: -4, background: 'var(--accent)', color: 'var(--on-accent)', lineHeight: '20px', minWidth: 20, padding: '0 5px' }}>{due.length}</span>}</button>
        <Pop open={open === 'bell'} onClose={close} style={{ right: 0, width: 330 }}>
          <h2 style={{ padding: '6px 10px' }}>Due soon</h2>
          {due.slice(0, 6).map((t) => <a key={t.id} className="opt" href="#/tasks" onClick={close}><span className="grow"><b>{t.title}</b><br /><span className="small muted">{s.people.find((p) => p.id === t.personId)?.name ?? 'General'}</span></span><span className={`chip ${t.due < now ? 'bad' : 'plain'}`}>{t.due < now ? 'Overdue' : time(t.due)}</span></a>)}
          {!due.length && <p className="small muted" style={{ padding: 10 }}>No follow-ups in the next 24 hours.</p>}
          <NotifyButton />
        </Pop>
      </div>
      <div style={{ position: 'relative' }}>
        <button className="btn quiet" style={{ padding: '4px 8px' }} aria-label={`${me.name}, ${ROLE_LABEL[me.role]}. Switch user`} aria-expanded={open === 'user'} onClick={() => setOpen(open === 'user' ? null : 'user')}><Avatar who={me} size="sm" /><span className="hide-m" style={{ textAlign: 'left', lineHeight: 1.15 }}>{me.name}<br /><span className="small muted" style={{ fontWeight: 500 }}>{ROLE_LABEL[me.role]}</span></span></button>
        <Pop open={open === 'user'} onClose={close} style={{ right: 0, width: 250 }}>
          {BACKEND === 'local' && <><p className="small muted" style={{ padding: '6px 10px' }}>Try the demo as</p>{s.users.filter((u) => u.active).map((u) => <button key={u.id} className={`opt ${u.id === me.id ? 'on' : ''}`} onClick={() => { switchUser(u.id); close(); go('today') }}><Avatar who={u} size="sm" /><span className="grow"><b>{u.name}</b></span><span className="small muted">{ROLE_LABEL[u.role]}</span></button>)}</>}
          <button className="opt" onClick={() => { void logout(); go('') }}><LogOut size={18} aria-hidden="true" />{BACKEND === 'local' ? 'Leave the demo' : 'Sign out'}</button>
        </Pop>
      </div>
    </div>
  )
}
export function ThemePicker({ t }: { t: Theme }) {
  const swatch: Record<string, string[]> = { kanchi: ['#ad1457', '#00868c', '#f5a623'], peacock: ['#00618a', '#5b34a8', '#3cbf6a'], marigold: ['#a83a00', '#6e8f0a', '#ffb52e'] }
  return (
    <div className="stack tight">
      {THEMES.map(([k, l]) => <button key={k} className={`opt ${t.theme === k ? 'on' : ''}`} aria-pressed={t.theme === k} onClick={() => t.setTheme(k)}><span className="row" style={{ gap: 0 }}>{swatch[k].map((c, i) => <i key={c} style={{ width: 20, height: 20, borderRadius: 7, background: c, marginLeft: i ? -7 : 0 }} />)}</span>{l}</button>)}
      <button className="opt" onClick={() => t.setMode(t.mode === 'dark' ? 'light' : 'dark')}>{t.mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}{t.mode === 'dark' ? 'Use light mode' : 'Use dark mode'}</button>
    </div>
  )
}
function NotifyButton() {
  const [p, set] = useState(() => ('Notification' in window ? Notification.permission : 'denied'))
  if (p === 'granted') return <p className="small muted" style={{ padding: 10 }}>Browser reminders are on while this app is open.</p>
  if (p === 'denied') return <p className="small muted" style={{ padding: 10 }}>Browser reminders are blocked. You can add a task to your calendar from Tasks.</p>
  return <button className="btn sm" style={{ margin: 8 }} onClick={() => void Notification.requestPermission().then(set)}>Turn on browser reminders</button>
}
/** Fires a browser notification once per task when it falls due while the app is open. No names on the lock screen. */
function useReminders({ s, me, now }: AppValue) {
  const sent = useRef(new Set<string>()); const since = useRef(now)
  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    for (const t of s.tasks) if (t.status === 'open' && t.ownerId === me.id && t.due <= now && t.due > since.current - 60_000 && !sent.current.has(t.id)) { sent.current.add(t.id); new Notification('Follow-up due', { body: t.title, tag: t.id }) }
  }, [s.tasks, me.id, now])
}
