import { lastContact } from './engine.ts'
import type { AppState, Person, Segment, SegRule } from './types.ts'

export const DAY = 86_400_000
export const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }

export function lastSentiment(s: AppState, id: string) {
  return s.calls.filter((c) => c.personId === id && c.analysis).sort((a, b) => b.at - a.at)[0]?.analysis?.sentiment.label ?? null
}
export function ruleMatches(s: AppState, p: Person, r: SegRule, now: number): boolean {
  if (r.field === 'silentDays') return (now - (lastContact(s, p.id) ?? p.createdAt)) / DAY >= Number(r.value)
  const v = r.field === 'tag' ? p.tags.map((t) => t.toLowerCase()).includes(r.value.toLowerCase())
    : r.field === 'openTask' ? (s.tasks.some((t) => t.personId === p.id && t.status === 'open') ? 'yes' : 'no') === r.value
    : r.field === 'sentiment' ? lastSentiment(s, p.id) === r.value
    : r.field === 'recording' ? p.recording.status === r.value
    : String(p[r.field]).toLowerCase() === r.value.toLowerCase()
  return r.op === 'not' ? !v : v
}
export function inSegment(s: AppState, p: Person, g: Pick<Segment, 'rules' | 'match'>, now: number): boolean {
  return g.match === 'all' ? g.rules.every((r) => ruleMatches(s, p, r, now)) : g.rules.some((r) => ruleMatches(s, p, r, now))
}

export interface Filter { from: number; to: number; agentId: string }
export function metrics(s: AppState, f: Filter) {
  const calls = s.calls.filter((c) => c.at >= f.from && c.at < f.to && (!f.agentId || c.agentId === f.agentId))
  const completed = calls.filter((c) => c.status === 'completed'), missed = calls.filter((c) => c.status === 'missed')
  const count = <T extends string>(xs: T[]) => xs.reduce((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {} as Record<string, number>)
  const analysed = calls.filter((c) => c.analysis)
  const days: { day: number; completed: number; missed: number }[] = []
  for (let d = startOfDay(f.from); d < f.to; ) {
    const n = new Date(d); n.setDate(n.getDate() + 1); const e = n.getTime()
    const x = calls.filter((c) => c.at >= d && c.at < e)
    days.push({ day: d, completed: x.filter((c) => c.status === 'completed').length, missed: x.filter((c) => c.status === 'missed').length }); d = e
  }
  const handled = missed.filter((c) => c.handledAt)
  return {
    total: calls.length, completed: completed.length, missed: missed.length, handled: handled.length,
    avgSeconds: completed.length ? completed.reduce((a, c) => a + c.duration, 0) / completed.length : 0,
    consentRate: completed.length ? completed.filter((c) => c.consent === 'granted').length / completed.length : 0,
    needsReview: calls.filter((c) => c.review === 'needs_review').length, approved: calls.filter((c) => c.review === 'approved').length,
    callbackHours: handled.length ? handled.reduce((a, c) => a + (c.handledAt! - c.at), 0) / handled.length / 3_600_000 : null,
    sentiment: count(analysed.map((c) => c.analysis!.sentiment.label)),
    language: count(analysed.map((c) => c.analysis!.language)),
    topics: Object.entries(count(analysed.flatMap((c) => c.analysis!.topics))).sort((a, b) => b[1] - a[1]),
    edited: analysed.filter((c) => c.analysis!.editedAt).length, analysed: analysed.length, days,
  }
}

/** Quotes every cell and defuses spreadsheet formulas (=, +, -, @) so exports are safe to open in Excel. */
export function toCsv(rows: (string | number)[][]): string {
  return '\ufeff' + rows.map((r) => r.map((v) => {
    const t = String(v); const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(t) ? `'${t}` : t
    return `"${safe.replaceAll('"', '""')}"`
  }).join(',')).join('\r\n')
}
const esc = (x: string) => x.replace(/[\\;,]/g, (c) => '\\' + c).replace(/\r?\n/g, '\\n')
export function toIcs(id: string, title: string, at: number, note: string): string {
  const f = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Aram Call Desk demo//EN', 'BEGIN:VEVENT', `UID:${id}@aram-call-desk.invalid`, `DTSTAMP:${f(at)}`, `DTSTART:${f(at)}`,
    `DTEND:${f(at + 15 * 60_000)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(note)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT10M', `DESCRIPTION:${esc(title)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
}
