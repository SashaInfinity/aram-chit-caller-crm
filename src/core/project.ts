/** What a given user is allowed to see. The server sends only this; the browser demo renders only this. */
import { visibleCall, visiblePerson } from './engine.ts'
import { can } from './permissions.ts'
import type { AppState } from './types.ts'

export const maskPhone = (p: string) => p.replace(/\d(?=(?:\D*\d){3})/g, '•')

export function project(s: AppState, actorId: string): AppState {
  const all = can(s, actorId, 'calls.viewAll'), listen = can(s, actorId, 'calls.listen')
  const calls = s.calls.filter((c) => visibleCall(s, actorId, c))
  const withCalls = new Set(calls.map((c) => c.personId))
  const people = s.people.filter((p) => visiblePerson(s, actorId, p) || withCalls.has(p.id))
  const ids = new Set(people.map((p) => p.id))
  const phone = can(s, actorId, 'people.phone')
  return {
    ...s,
    people: phone ? people : people.map((p) => ({ ...p, phone: maskPhone(p.phone) })),
    calls: listen ? calls : calls.map((c) => ({
      ...c, audio: null, transcript: [], note: '',
      analysis: c.analysis && redact(c.analysis),
    })),
    tasks: all ? s.tasks : s.tasks.filter((t) => t.ownerId === actorId),
    runs: all ? s.runs : s.runs.filter((r) => r.personId && ids.has(r.personId)),
    audit: can(s, actorId, 'audit.view') ? s.audit : [],
  }
}
type A = NonNullable<AppState['calls'][number]['analysis']>
function redact(a: A): A {
  const strip = { summary: { en: '', ta: '', confidence: a.summary.confidence }, actions: [], guardrails: [], sentiment: { ...a.sentiment, lines: [] } }
  return { ...a, ...strip, original: { ...a.original, ...strip } }
}
