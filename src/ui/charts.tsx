import { useEffect, useRef, useState } from 'react'
import { date } from './kit.tsx'

export interface Series { name: string; color: string }
export function Legend({ series }: { series: Series[] }) {
  return <div className="legend">{series.map((s) => <span key={s.name}><i className="dot" style={{ ['--c' as string]: s.color }} />{s.name}</span>)}</div>
}
const nice = (m: number) => { const s = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((x) => m / x <= 4) ?? Math.ceil(m / 4); return { step: s, max: Math.max(s, Math.ceil(m / s) * s) } }

/** Stacked daily columns with a hover and keyboard tooltip. */
export function DayColumns({ days }: { days: { day: number; completed: number; missed: number }[] }) {
  const [on, setOn] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null); const [W, setW] = useState(720)
  // Draw at the real width, so labels keep their size on a phone.
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width)))); o.observe(box.current!); return () => o.disconnect() }, [])
  const H = 230, L = 30, B = 26, T = 8, w = (W - L) / days.length, bw = Math.min(22, w * 0.68)
  const { step, max } = nice(Math.max(1, ...days.map((d) => d.completed + d.missed))); const y = (v: number) => T + (H - T - B) * (1 - v / max); const each = Math.ceil(days.length / Math.max(3, Math.floor(W / 95)))
  const d = on === null ? null : days[on]
  const top = (x: number, y0: number, y1: number) => { const r = Math.min(4, y1 - y0); return `M${x} ${y1}V${y0 + r}q0-${r} ${r}-${r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y1}Z` }
  return (
    <div ref={box} className="chart" onMouseLeave={() => setOn(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Calls per day, answered and missed. The same numbers are in the table view.">
        {Array.from({ length: max / step + 1 }, (_, i) => i * step).map((v) => <g key={v}><line x1={L} x2={W} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        {days.map((p, i) => {
          const x = L + i * w + (w - bw) / 2, gap = p.completed && p.missed ? 2 : 0
          return (
            <g key={p.day} opacity={on === null || on === i ? 1 : 0.45}>
              {p.completed > 0 && (p.missed ? <rect x={x} width={bw} y={y(p.completed)} height={y(0) - y(p.completed)} fill="var(--s1)" /> : <path d={top(x, y(p.completed), y(0))} fill="var(--s1)" />)}
              {p.missed > 0 && <path d={top(x, y(p.completed + p.missed), y(p.completed) - gap)} fill="var(--s2)" />}
              {i % each === 0 && <text x={x + bw / 2} y={H - 6} textAnchor="middle">{date(p.day)}</text>}
              <rect x={L + i * w} width={w} y={0} height={H - B} fill="transparent" onMouseEnter={() => setOn(i)} onClick={() => setOn(i)} />
            </g>
          )
        })}
      </svg>
      {d && <div className="tip" style={{ left: `${Math.min(88, Math.max(12, ((L + (on! + 0.5) * w) / W) * 100))}%`, top: `${(y(d.completed + d.missed) / H) * 100}%` }}><b>{date(d.day)}</b> · {d.completed} answered · {d.missed} missed</div>}
    </div>
  )
}

export function Bars({ rows, unit = '' }: { rows: { label: string; value: number; color?: string; note?: string }[]; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div className="bars">
      {rows.map((r) => <div key={r.label} title={`${r.label}: ${r.value}${unit}`}><div className="row spread small"><span>{r.label}</span><b className="num">{r.value}{unit}{r.note && <span className="muted" style={{ fontWeight: 450 }}> {r.note}</span>}</b></div><div className="track"><div className="fill" style={{ ['--w' as string]: `${(r.value / max) * 100}%`, ['--c' as string]: r.color ?? 'var(--s1)' }} /></div></div>)}
    </div>
  )
}
