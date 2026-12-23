import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { analyze, detectLanguage, findDue, GUARD_TEXT, parseTranscript } from '../../src/core/analyze.ts'
import { type Command, execute, verifyAudit } from '../../src/core/engine.ts'
import { project } from '../../src/core/project.ts'
import { inSegment, metrics, toCsv, toIcs } from '../../src/core/selectors.ts'
import { sha256 } from '../../src/core/sha256.ts'
import type { AppState } from '../../src/core/types.ts'
import { seed } from '../../src/data/seed.ts'

const NOW = new Date(2026, 11, 23, 13, 0).getTime() // a Wednesday
const HOUR = 3_600_000, DAY = 24 * HOUR
let s: AppState
const run = (actor: string, cmd: Command, now = NOW) => { const r = execute(s, actor, cmd, now); s = r.state; return r }
beforeEach(() => { s = seed(NOW) })
const T = 'Agent: May we record?\nCaller: Yes. Nobody called me back, it is frustrating.\nAgent: I will call you tomorrow morning.'
const logCall = (over = {}): Command => ({ type: 'call.log', personId: 'p1', direction: 'inbound', status: 'completed', at: NOW, duration: 60, consent: 'granted', transcript: T, ...over }) as Command

describe('sha256', () => {
  it.each(['', 'abc', 'அறம்', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'y'.repeat(1000)])('matches node for %#', (t) => {
    expect(sha256(t)).toBe(createHash('sha256').update(t).digest('hex'))
  })
})

describe('analysis', () => {
  const lines = (id: string) => s.calls.find((c) => c.audio?.src === `audio/${id}.mp3`)!
  it('detects Tamil, English and mixed calls', () => {
    expect(detectLanguage(lines('s1').transcript)).toBe('ta'); expect(detectLanguage(lines('s2').transcript)).toBe('en'); expect(detectLanguage(lines('s4').transcript)).toBe('mixed')
  })
  it.each([['s1', 'neutral'], ['s2', 'positive'], ['s3', 'negative'], ['s4', 'neutral'], ['s5', 'negative'], ['s6', 'positive'], ['s8', 'neutral']])('reads %s as %s', (id, label) => {
    expect(lines(id).analysis!.sentiment.label).toBe(label)
  })
  it('finds action items in Tamil with the agreed time', () => {
    const a = lines('s1').analysis!; expect(a.actions.map((x) => x.kind)).toEqual(['callback', 'send_details'])
    const d = new Date(a.actions[0].due!); expect(d.getHours()).toBe(17); expect(d.getDate()).toBe(24)
  })
  it('resolves days in both languages and never returns the past', () => {
    expect(new Date(findDue('Saturday at eleven', NOW)!).getDay()).toBe(6)
    expect(new Date(findDue('திங்கள் காலை பத்து மணிக்கு', NOW)!).getHours()).toBe(10)
    expect(findDue('today in the morning', NOW)!).toBeGreaterThan(NOW)
    expect(findDue('the Tuesday group', NOW)).toBeNull(); expect(findDue('no date', NOW)).toBeNull()
  })
  it('gives two promises in one line their own days', () => {
    const a = analyze(parseTranscript('Caller: hello\nAgent: இன்று ரசீதை சரிபார்க்கிறேன். நாளை காலை நானே அழைக்கிறேன்.'), NOW).actions; const day = (k: string) => new Date(a.find((x) => x.kind === k)!.due!).getDate()
    expect(day('check_receipt')).toBe(23); expect(day('callback')).toBe(24)
  })
  it('handles negation', () => { expect(analyze(parseTranscript('Agent: hi\nCaller: I am not happy'), NOW).sentiment.label).toBe('negative') })
  it('refuses eligibility and never outputs a score for the person', () => {
    const a = lines('s7').analysis!; expect(a.guardrails).toEqual([GUARD_TEXT])
    const keys: string[] = []; JSON.stringify(s, (k, v) => { keys.push(k); return v })
    expect(keys.filter((k) => /credit|eligib|risk|score|cibil|income|salary/i.test(k))).toEqual([])
  })
  it('keeps confidence between 0 and 1 and marks unclear text', () => {
    const a = analyze(parseTranscript('hello\nok'), NOW); expect(a.actions).toEqual([]); expect(a.summary.en).toContain('not clear')
    for (const c of s.calls) if (c.analysis) for (const n of [c.analysis.sentiment.confidence, c.analysis.summary.confidence, ...c.analysis.actions.map((x) => x.confidence)]) expect(n > 0 && n < 1).toBe(true)
  })
  it('parses labelled and unlabelled lines', () => {
    expect(parseTranscript('Agent: a\nCaller: b\nc').map((l) => l.who)).toEqual(['a', 'c', 'a']); expect(parseTranscript('முகவர்: வணக்கம்')[0]).toMatchObject({ who: 'a', text: 'வணக்கம்' })
  })
})

describe('consent', () => {
  it('rejects a transcript or audio without consent', () => {
    for (const consent of ['declined', 'not_asked']) expect(() => run('u3', logCall({ consent }))).toThrow(/agreed/)
    expect(() => run('u3', logCall({ consent: 'declined', transcript: '', audio: { src: 'blob-store:x', peaks: [] } }))).toThrow(/agreed/)
  })
  it('withdrawal deletes recordings, transcripts and drafts', () => {
    run('u3', { type: 'person.consent', id: 'p1', status: 'withdrawn', method: 'Phone' })
    const c = s.calls.find((x) => x.id === 'c1')!; expect(c).toMatchObject({ consent: 'withdrawn', audio: null, transcript: [], analysis: null, review: 'none' })
  })
  it('retention removes audio first and the transcript later', () => {
    run('u1', { type: 'system.sweep' }, NOW + 40 * DAY); let c = s.calls.find((x) => x.id === 'c1')!; expect(c.audio).toBeNull(); expect(c.transcript.length).toBeGreaterThan(0)
    run('u1', { type: 'system.sweep' }, NOW + 200 * DAY); c = s.calls.find((x) => x.id === 'c1')!; expect(c.transcript).toEqual([]); expect(c.analysis).toBeNull()
  })
  it('erase removes every trace except an id in the audit log', () => {
    run('u1', { type: 'person.erase', id: 'p1' }); expect(JSON.stringify(s)).not.toContain('Kavitha'); expect(s.tasks.some((t) => t.personId === 'p1')).toBe(false); expect(verifyAudit(s.audit)).toBeNull()
  })
})

describe('permissions', () => {
  const denied: [string, Command][] = [
    ['u3', { type: 'analysis.approve', id: 'c1' }], ['u3', { type: 'person.erase', id: 'p1' }], ['u3', { type: 'workflow.set', id: 'silent_lead', on: false }],
    ['u3', { type: 'task.create', title: 'x', ownerId: 'u4', due: NOW, priority: 'low' }], ['u3', { type: 'export.log', what: 'people', count: 1 }],
    ['u2', { type: 'role.set', role: 'caller', permission: 'people.erase', on: true }], ['u2', { type: 'settings.retention', audioDays: 1, transcriptDays: 1 }],
    ['u5', { type: 'person.note', id: 'p1', text: 'x' }], ['u5', { type: 'call.note', id: 'c1', text: 'x' }], ['nobody', { type: 'system.sweep' }],
  ]
  it.each(denied)('%s cannot run %o', (u, c) => { expect(() => run(u, c)).toThrow(); expect(s).toEqual(seed(NOW)) })
  it("callers cannot touch or see another caller's people, calls or tasks", () => {
    expect(() => run('u3', { type: 'person.note', id: 'p2', text: 'x' })).toThrow(/not found/); expect(() => run('u3', { type: 'call.note', id: 'c2', text: 'x' })).toThrow(/not found/)
    expect(() => run('u3', { type: 'task.complete', id: 't3' })).toThrow(/not found/)
    const v = project(s, 'u3'); expect(v.calls.some((c) => c.id === 'c2')).toBe(false); expect(v.tasks.every((t) => t.ownerId === 'u3')).toBe(true); expect(v.audit).toEqual([])
  })
  it('auditors get no phone numbers, audio, transcripts or summaries', () => {
    const v = project(s, 'u5'); const j = JSON.stringify({ calls: v.calls, people: v.people }); expect(j).not.toMatch(/audio\/s|வணக்கம்|Agreed next steps/); expect(v.people[0].phone).toMatch(/•/); expect(v.audit.length).toBeGreaterThan(0)
  })
  it('deactivated users lose access and one owner must remain', () => {
    run('u1', { type: 'user.set', id: 'u3', active: false }); expect(() => run('u3', { type: 'call.handled', id: 'c9' })).toThrow(/not active/)
    expect(() => run('u1', { type: 'user.set', id: 'u1', active: false })).toThrow(/one active owner/); expect(() => run('u1', { type: 'role.set', role: 'owner', permission: 'team.manage', on: false })).toThrow()
  })
})

describe('validation', () => {
  it('rejects bad input', () => {
    const P = { type: 'person.create', name: 'A', phone: '+91 00000 99999', kind: 'lead', language: 'ta', source: 'Walk-in', area: '', followUpConsent: true } as Command
    for (const over of [{ name: ' ' }, { name: 'x'.repeat(99) }, { phone: '123' }, { phone: 'javascript:alert(1)' }, { kind: 'admin' }, { language: 'xx' }]) expect(() => run('u3', { ...P, ...over } as Command)).toThrow()
    expect(run('u3', P).id).toBeTruthy(); expect(() => run('u3', P)).toThrow(/already exists/)
    expect(() => run('u3', logCall({ audio: { src: 'https://evil.example/a.mp3', peaks: [] } }))).toThrow(/not allowed/)
    expect(() => run('u1', { type: 'nope' } as unknown as Command)).toThrow(/Unknown/)
  })
  it('ignores fields that are not editable', () => {
    run('u3', { type: 'person.update', id: 'p1', patch: { ownerId: 'u4', area: 'Omalur' } as never }); expect(s.people[0]).toMatchObject({ ownerId: 'u3', area: 'Omalur' })
  })
})

describe('workflows', () => {
  it('missed call creates a call-back task, and finishing it handles the call', () => {
    const r = run('u3', logCall({ status: 'missed', transcript: '', consent: 'not_asked' })); const t = s.tasks.at(-1)!; expect(t).toMatchObject({ callId: r.id, due: NOW + 4 * HOUR, source: 'workflow' })
    run('u3', { type: 'task.complete', id: t.id }); expect(s.calls.find((c) => c.id === r.id)!.handledAt).toBe(NOW)
  })
  it('does nothing when switched off', () => {
    run('u2', { type: 'workflow.set', id: 'missed_callback', on: false }); const n = s.tasks.length; run('u3', logCall({ status: 'missed', transcript: '', consent: 'not_asked' })); expect(s.tasks.length).toBe(n)
  })
  it('unhappy call is flagged for a manager', () => {
    const r = run('u3', logCall()); expect(s.calls.find((c) => c.id === r.id)).toMatchObject({ flagged: true, review: 'needs_review' }); expect(s.tasks.at(-1)).toMatchObject({ ownerId: 'u2', priority: 'high' })
  })
  it('approval turns open items into tasks once, skips dismissed ones and moves the lead', () => {
    const c = () => s.calls.find((x) => x.id === 'c4')!; const [first, ...rest] = c().analysis!.actions
    run('u4', { type: 'analysis.action', id: 'c4', actionId: first.id, status: 'dismissed' }); const n = s.tasks.length
    run('u2', { type: 'analysis.approve', id: 'c4' }); expect(s.tasks.length).toBe(n + rest.length); expect(s.people.find((p) => p.id === 'p4')!.stage).toBe('meeting')
    expect(() => run('u2', { type: 'analysis.approve', id: 'c4' })).toThrow(/already/)
    run('u4', { type: 'analysis.edit', id: 'c4', summaryEn: 'Edited' }); expect(c().review).toBe('needs_review'); run('u2', { type: 'analysis.approve', id: 'c4' }); expect(s.tasks.length).toBe(n + rest.length)
  })
  it('keeps the original draft and can restore it', () => {
    const o = s.calls[0].analysis!.summary.en; run('u3', { type: 'analysis.edit', id: 'c1', summaryEn: 'Mine', sentiment: 'positive' }); expect(s.calls[0].analysis!.original.summary.en).toBe(o)
    run('u3', { type: 'analysis.restore', id: 'c1' }); expect(s.calls[0].analysis!).toMatchObject({ summary: { en: o }, sentiment: { label: 'neutral' } }); expect(s.calls[0].analysis!.editedAt).toBeUndefined()
  })
  it('quiet leads get one check-in, only with follow-up consent', () => {
    run('u1', { type: 'system.sweep' }, NOW + 20 * DAY); const made = s.tasks.filter((t) => t.title.startsWith('Check in')); expect(made.length).toBeGreaterThan(0)
    for (const t of made) expect(s.people.find((p) => p.id === t.personId)).toMatchObject({ kind: 'lead', followUpConsent: true })
    const n = s.tasks.length; run('u1', { type: 'system.sweep' }, NOW + 20 * DAY); expect(s.tasks.length).toBe(n)
  })
})

describe('audit, metrics and exports', () => {
  it('detects edits, removals and reordering', () => {
    expect(verifyAudit(s.audit)).toBeNull(); const t = structuredClone(s.audit); t[4].detail = 'x'; expect(verifyAudit(t)).toBe(5); const u = structuredClone(s.audit); u.splice(3, 1); expect(verifyAudit(u)).not.toBeNull()
  })
  it('does not mutate the previous state', () => { const b = structuredClone(s); execute(s, 'u1', { type: 'person.note', id: 'p1', text: 'x' }, NOW); expect(s).toEqual(b) })
  it('daily counts add up to the total', () => {
    const m = metrics(s, { from: NOW - 30 * DAY, to: NOW + 1, agentId: '' }); expect(m.days.reduce((a, d) => a + d.completed + d.missed, 0)).toBe(m.total); expect(m.completed + m.missed).toBe(m.total); expect(m.total).toBe(35)
  })
  it('segments combine rules', () => {
    const g = s.segments[0]; const hit = s.people.filter((p) => inSegment(s, p, g, NOW)); expect(hit.length).toBeGreaterThan(2); expect(hit.every((p) => p.kind === 'lead' && p.language === 'ta')).toBe(true)
  })
  it('CSV is safe in a spreadsheet and ICS is escaped', () => {
    const c = toCsv([['=HYPERLINK("x")', '+91', 'a"b', 5]]); expect(c).toContain(`"'=HYPERLINK(""x"")"`); expect(c).toContain('"a""b"'); expect(toIcs('t', 'a;b,c\nd', NOW, '')).toContain('SUMMARY:a\\;b\\,c\\nd')
  })
  it('seed is synthetic: undiallable numbers and existing audio files', () => {
    for (const p of s.people) expect(p.phone).toMatch(/^\+91 00000 \d{5}$/)
    for (const c of s.calls) { if (c.audio) expect(readFileSync(`public/${c.audio.src}`).length).toBeGreaterThan(50_000); expect(c.at).toBeLessThanOrEqual(NOW) }
  })
})
