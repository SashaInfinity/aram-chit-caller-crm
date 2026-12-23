/**
 * The single write path. Browser demo and server both call execute(); permissions, consent rules,
 * workflows and the audit chain live here, so the UI cannot skip them.
 */
import { analyze, ENGINE, parseTranscript } from './analyze.ts'
import { can, PERMISSIONS } from './permissions.ts'
import { sha256 } from './sha256.ts'
import type {
  ActionItem, AppState, Call, Lang, Permission, Person, RecordingConsent, Role, SegRule, Stage, Task, WorkflowId,
} from './types.ts'

export class AppError extends Error {
  code: 'forbidden' | 'invalid' | 'not_found'
  constructor(code: 'forbidden' | 'invalid' | 'not_found', message: string) { super(message); this.code = code }
}
const HOUR = 3_600_000, DAY = 24 * HOUR
export const STAGES: Stage[] = ['new', 'contacted', 'meeting', 'documents', 'joined', 'closed']
const LANGS: Lang[] = ['ta', 'en', 'mixed']
const FIELDS = ['kind', 'language', 'source', 'area', 'stage', 'tag', 'sentiment', 'silentDays', 'openTask', 'recording']

export type Command =
  | { type: 'person.create'; name: string; phone: string; kind: 'lead' | 'member'; language: Lang; source: string; area: string; followUpConsent: boolean; ownerId?: string }
  | { type: 'person.update'; id: string; patch: Partial<Pick<Person, 'name' | 'phone' | 'language' | 'source' | 'area' | 'group' | 'followUpConsent' | 'tags'>> }
  | { type: 'person.assign'; ids: string[]; ownerId: string }
  | { type: 'person.tag'; ids: string[]; tag: string }
  | { type: 'person.stage'; id: string; stage: Stage; reason?: string }
  | { type: 'person.note'; id: string; text: string }
  | { type: 'person.consent'; id: string; status: 'granted' | 'declined' | 'withdrawn'; method: string }
  | { type: 'person.erase'; id: string }
  | { type: 'call.log'; id?: string; personId: string; direction: 'inbound' | 'outbound'; status: 'completed' | 'missed'; at: number; duration: number; consent: RecordingConsent; transcript?: string; note?: string; audio?: { src: string; peaks: number[] } | null }
  | { type: 'call.analyze'; id: string }
  | { type: 'call.handled'; id: string }
  | { type: 'call.note'; id: string; text: string }
  | { type: 'call.unflag'; id: string }
  | { type: 'call.removeAudio'; id: string }
  | { type: 'analysis.edit'; id: string; summaryEn?: string; summaryTa?: string; sentiment?: 'positive' | 'neutral' | 'negative'; topics?: string[] }
  | { type: 'analysis.action'; id: string; actionId?: string; text?: string; due?: number | null; status?: 'open' | 'dismissed' }
  | { type: 'analysis.restore'; id: string }
  | { type: 'analysis.approve'; id: string }
  | { type: 'task.create'; title: string; personId?: string | null; callId?: string | null; ownerId?: string; due: number; priority: Task['priority'] }
  | { type: 'task.update'; id: string; title?: string; due?: number; priority?: Task['priority']; ownerId?: string }
  | { type: 'task.complete'; id: string; outcome?: string }
  | { type: 'task.reopen'; id: string }
  | { type: 'segment.save'; id?: string; name: string; hue: number; match: 'all' | 'any'; rules: SegRule[] }
  | { type: 'segment.delete'; id: string }
  | { type: 'workflow.set'; id: WorkflowId; on?: boolean; hours?: number }
  | { type: 'connector.set'; id: string; enabled?: boolean; test?: boolean }
  | { type: 'settings.retention'; audioDays: number; transcriptDays: number }
  | { type: 'role.set'; role: Role; permission: Permission; on: boolean }
  | { type: 'user.add'; name: string; role: Role }
  | { type: 'user.set'; id: string; role?: Role; active?: boolean }
  | { type: 'export.log'; what: string; count: number }
  | { type: 'system.sweep' }

export interface Result { state: AppState; id?: string; message: string }

const uid = (p: string) => `${p}_${globalThis.crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`
const bad = (m: string): never => { throw new AppError('invalid', m) }
function str(v: unknown, label: string, max: number, required = true): string {
  if (v === undefined || v === null) v = ''
  if (typeof v !== 'string') return bad(`${label} must be text.`)
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim()
  if (required && !s) bad(`${label} is required.`)
  if (s.length > max) bad(`${label} is too long (${max} characters at most).`)
  return s
}
function oneOf<T extends string>(v: unknown, options: readonly T[], label: string): T {
  return options.includes(v as T) ? (v as T) : bad(`${label} is not valid.`)
}
function num(v: unknown, label: string, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : bad(`${label} must be between ${min} and ${max}.`)
}
function when(v: unknown, now: number, label = 'Date'): number { return num(v, label, now - 3650 * DAY, now + 3650 * DAY) }
export function normalPhone(v: unknown): string {
  const s = str(v, 'Phone number', 24)
  const digits = s.replace(/\D/g, '')
  if (!/^[+\d][\d\s()-]*$/.test(s) || digits.length < 10 || digits.length > 14) bad('Enter a phone number with 10 to 14 digits.')
  return s.replace(/\s+/g, ' ')
}

export function auditHash(e: { seq: number; at: number; actorId: string; action: string; target: string; detail: string; prev: string }): string {
  return sha256(JSON.stringify([e.seq, e.at, e.actorId, e.action, e.target, e.detail, e.prev]))
}
export function appendAudit(s: AppState, at: number, actorId: string, action: string, target: string, detail = ''): void {
  const last = s.audit.at(-1)
  const e = { seq: (last?.seq ?? 0) + 1, at, actorId, action, target, detail, prev: last?.hash ?? 'start' }
  s.audit.push({ ...e, hash: auditHash(e) })
}
/** Returns the sequence number of the first broken entry, or null when the chain is intact. */
export function verifyAudit(audit: AppState['audit']): number | null {
  let prev = 'start', seq = 0
  for (const e of audit) {
    if (e.seq !== seq + 1 || e.prev !== prev || auditHash(e) !== e.hash) return e.seq
    prev = e.hash; seq = e.seq
  }
  return null
}

export function lastContact(s: AppState, personId: string): number | null {
  let t: number | null = null
  for (const c of s.calls) if (c.personId === personId && c.status === 'completed' && (t === null || c.at > t)) t = c.at
  return t
}

export function visiblePerson(s: AppState, actorId: string, p: Person): boolean {
  return can(s, actorId, 'calls.viewAll') || p.ownerId === actorId
}
export function visibleCall(s: AppState, actorId: string, c: Call): boolean {
  if (can(s, actorId, 'calls.viewAll') || c.agentId === actorId) return true
  return s.people.some((p) => p.id === c.personId && p.ownerId === actorId)
}

export function execute(prev: AppState, actorId: string, cmd: Command, now: number): Result {
  const s: AppState = structuredClone(prev)
  const actor = s.users.find((u) => u.id === actorId)
  if (!actor || !actor.active) throw new AppError('forbidden', 'This user is not active.')
  const need = (p: Permission) => {
    if (!can(s, actorId, p)) throw new AppError('forbidden', `Your role can't do this: ${PERMISSIONS.find((x) => x.id === p)!.label.toLowerCase()}.`)
  }
  const log = (action: string, target: string, detail = '') => appendAudit(s, now, actorId, action, target, detail)
  const person = (id: string): Person => {
    const p = s.people.find((x) => x.id === id)
    if (!p || !visiblePerson(s, actorId, p)) throw new AppError('not_found', 'That person was not found.')
    return p
  }
  const call = (id: string): Call => {
    const c = s.calls.find((x) => x.id === id)
    if (!c || !visibleCall(s, actorId, c)) throw new AppError('not_found', 'That call was not found.')
    return c
  }
  const task = (id: string): Task => {
    const t = s.tasks.find((x) => x.id === id)
    if (!t || (!can(s, actorId, 'calls.viewAll') && t.ownerId !== actorId)) throw new AppError('not_found', 'That task was not found.')
    return t
  }
  const activeUser = (id: string) => (s.users.some((u) => u.id === id && u.active) ? id : bad('Choose an active team member.'))
  const flow = (id: WorkflowId) => { const w = s.workflows.find((x) => x.id === id)!; return w.on ? w : null }
  const ran = (workflowId: WorkflowId, detail: string, callId?: string, personId?: string) => {
    s.runs.unshift({ id: uid('r'), workflowId, at: now, detail, callId, personId }); s.runs.length = Math.min(s.runs.length, 200)
  }
  const addTask = (t: Omit<Task, 'id' | 'createdAt' | 'status'>): Task => {
    const x: Task = { ...t, id: uid('t'), createdAt: now, status: 'open' }; s.tasks.push(x); return x
  }
  const managerId = () => s.users.find((u) => u.active && u.role === 'manager')?.id ?? s.users.find((u) => u.active && u.role === 'owner')!.id
  const runAnalysis = (c: Call) => {
    const body = analyze(c.transcript, c.at)
    c.analysis = { ...body, engine: ENGINE, at: now, original: structuredClone(body) }
    c.review = 'needs_review'
    const w = flow('negative_flag')
    if (w && body.sentiment.label === 'negative' && !c.flagged) {
      c.flagged = true
      addTask({ title: 'Review an unhappy call', personId: c.personId, callId: c.id, ownerId: managerId(), due: now + w.hours * HOUR, priority: 'high', source: 'workflow' })
      ran(w.id, 'Flagged an unhappy call and created a manager task', c.id, c.personId)
    }
  }
  const wipeContent = (c: Call, reason: string) => {
    if (c.audio) { c.audio = null; c.audioRemoved = { at: now, reason } }
    c.transcript = []; c.analysis = null; c.review = 'none'
  }
  const editable = (c: Call) => { if (!c.analysis) bad('This call has no AI draft.'); return c.analysis! }
  const touch = (c: Call) => {
    const a = editable(c); a.editedBy = actorId; a.editedAt = now
    if (c.review === 'approved') { c.review = 'needs_review'; delete a.approvedBy; delete a.approvedAt }
    return a
  }
  const done = (message: string, id?: string): Result => ({ state: s, message, id })

  switch (cmd.type) {
    case 'person.create': {
      need('people.edit')
      const ownerId = cmd.ownerId && cmd.ownerId !== actorId ? (need('people.reassign'), activeUser(cmd.ownerId)) : actorId
      const phone = normalPhone(cmd.phone)
      if (s.people.some((p) => p.phone.replace(/\D/g, '') === phone.replace(/\D/g, ''))) bad('Someone with this phone number already exists.')
      const kind = oneOf(cmd.kind, ['lead', 'member'] as const, 'Type')
      const p: Person = {
        id: uid('p'), name: str(cmd.name, 'Name', 80), phone, kind, stage: kind === 'member' ? 'joined' : 'new',
        language: oneOf(cmd.language, LANGS, 'Language'), source: str(cmd.source, 'Source', 40), area: str(cmd.area, 'Area', 60, false),
        tags: [], ownerId, group: '', createdAt: now, followUpConsent: cmd.followUpConsent === true,
        recording: { status: 'not_asked', at: now, method: '' }, notes: [], synthetic: false,
      }
      s.people.push(p); log('person.create', p.id, kind); return done(`${p.name} added`, p.id)
    }
    case 'person.update': {
      need('people.edit'); const p = person(cmd.id); const x = cmd.patch; const changed: string[] = []
      if (x.name !== undefined) { p.name = str(x.name, 'Name', 80); changed.push('name') }
      if (x.phone !== undefined) { need('people.phone'); p.phone = normalPhone(x.phone); changed.push('phone') }
      if (x.language !== undefined) { p.language = oneOf(x.language, LANGS, 'Language'); changed.push('language') }
      if (x.source !== undefined) { p.source = str(x.source, 'Source', 40); changed.push('source') }
      if (x.area !== undefined) { p.area = str(x.area, 'Area', 60, false); changed.push('area') }
      if (x.group !== undefined) { p.group = str(x.group, 'Group', 40, false); changed.push('group') }
      if (x.followUpConsent !== undefined) { p.followUpConsent = x.followUpConsent === true; changed.push('follow-up consent') }
      if (x.tags !== undefined) {
        if (!Array.isArray(x.tags) || x.tags.length > 12) bad('Use up to 12 tags.')
        p.tags = [...new Set(x.tags.map((t) => str(t, 'Tag', 24)))]; changed.push('tags')
      }
      log('person.update', p.id, changed.join(', ')); return done('Changes saved', p.id)
    }
    case 'person.assign': {
      need('people.reassign'); activeUser(cmd.ownerId)
      cmd.ids.forEach((id) => { person(id).ownerId = cmd.ownerId; log('person.assign', id, `to ${cmd.ownerId}`) })
      return done(`${cmd.ids.length} reassigned`)
    }
    case 'person.tag': {
      need('people.edit'); const tag = str(cmd.tag, 'Tag', 24)
      cmd.ids.forEach((id) => { const p = person(id); if (!p.tags.includes(tag) && p.tags.length < 12) p.tags.push(tag); log('person.tag', id, tag) })
      return done(`Tagged ${cmd.ids.length} with “${tag}”`)
    }
    case 'person.stage': {
      need('people.edit'); const p = person(cmd.id); const stage = oneOf(cmd.stage, STAGES, 'Stage')
      if (stage === 'closed') p.closedReason = str(cmd.reason, 'A reason', 120); else delete p.closedReason
      const from = p.stage; p.stage = stage
      if (stage === 'joined') p.kind = 'member'; else if (from === 'joined') p.kind = 'lead'
      log('person.stage', p.id, `${from} → ${stage}`); return done(`${p.name} moved`, p.id)
    }
    case 'person.note': {
      need('people.edit'); const p = person(cmd.id)
      p.notes.unshift({ id: uid('n'), at: now, by: actorId, text: str(cmd.text, 'Note', 1000) })
      log('person.note', p.id); return done('Note added', p.id)
    }
    case 'person.consent': {
      need('people.edit'); const p = person(cmd.id)
      p.recording = { status: oneOf(cmd.status, ['granted', 'declined', 'withdrawn'] as const, 'Consent'), at: now, method: str(cmd.method, 'How consent was given', 80) }
      let n = 0
      if (cmd.status === 'withdrawn') s.calls.filter((c) => c.personId === p.id && c.consent === 'granted').forEach((c) => {
        wipeContent(c, 'Consent withdrawn'); c.consent = 'withdrawn'; n++
      })
      log('person.consent', p.id, cmd.status + (n ? `; content deleted from ${n} calls` : ''))
      return done(cmd.status === 'withdrawn' ? `Consent withdrawn. Recordings and transcripts deleted from ${n} calls.` : 'Consent updated', p.id)
    }
    case 'person.erase': {
      need('people.erase'); const p = person(cmd.id); const calls = s.calls.filter((c) => c.personId === p.id).map((c) => c.id)
      s.people = s.people.filter((x) => x.id !== p.id); s.calls = s.calls.filter((c) => c.personId !== p.id)
      s.tasks = s.tasks.filter((t) => t.personId !== p.id && !calls.includes(t.callId ?? ''))
      s.runs = s.runs.filter((r) => r.personId !== p.id)
      log('person.erase', p.id, `${calls.length} calls erased`); return done('All data for this person was erased')
    }
    case 'call.log': {
      need('calls.log'); const p = person(cmd.personId)
      const status = oneOf(cmd.status, ['completed', 'missed'] as const, 'Status')
      const consent = oneOf(cmd.consent, ['granted', 'declined', 'not_asked'] as const, 'Consent')
      const lines = status === 'completed' ? parseTranscript(str(cmd.transcript, 'Transcript', 20_000, false)) : []
      if ((lines.length || cmd.audio) && consent !== 'granted') throw new AppError('invalid', 'A recording or transcript can only be saved when the caller agreed to it.')
      let audio: Call['audio'] = null
      if (cmd.audio && status === 'completed') {
        if (!/^(blob-store|server):[\w-]{1,64}$/.test(cmd.audio.src)) bad('That audio source is not allowed.')
        audio = { src: cmd.audio.src, kind: 'upload', peaks: (Array.isArray(cmd.audio.peaks) ? cmd.audio.peaks : []).slice(0, 200).map((x) => Math.min(1, Math.max(0, Number(x) || 0))) }
      }
      const c: Call = {
        id: uid('c'), personId: p.id, agentId: actorId, direction: oneOf(cmd.direction, ['inbound', 'outbound'] as const, 'Direction'),
        status, at: Math.min(now, when(cmd.at, now)), duration: status === 'missed' ? 0 : num(cmd.duration, 'Duration', 0, 14_400),
        consent: status === 'missed' ? 'not_asked' : consent, audio, transcript: lines, analysis: null, review: 'none',
        note: str(cmd.note, 'Note', 1000, false), flagged: false,
      }
      s.calls.push(c)
      if (consent !== 'not_asked' && status === 'completed') p.recording = { status: consent, at: now, method: 'Asked during the call' }
      if (status === 'completed' && p.stage === 'new') p.stage = 'contacted'
      log('call.log', c.id, `${c.direction} ${status}`)
      const w = flow('missed_callback')
      if (w && status === 'missed' && c.direction === 'inbound') {
        addTask({ title: 'Call back a missed call', personId: p.id, callId: c.id, ownerId: p.ownerId, due: now + w.hours * HOUR, priority: 'high', source: 'workflow' })
        ran(w.id, 'Created a call-back task', c.id, p.id)
      }
      if (lines.length) { runAnalysis(c); log('analysis.draft', c.id, ENGINE) }
      return done(lines.length ? 'Call saved. The AI draft is ready for review.' : 'Call saved', c.id)
    }
    case 'call.analyze': {
      need('analysis.edit'); const c = call(cmd.id)
      if (c.consent !== 'granted' || !c.transcript.length) bad('There is no consented transcript to analyse.')
      runAnalysis(c); log('analysis.draft', c.id, ENGINE); return done('New AI draft ready', c.id)
    }
    case 'call.handled': {
      need('calls.log'); const c = call(cmd.id); if (c.status !== 'missed') bad('Only missed calls can be marked as handled.')
      c.handledAt = now; log('call.handled', c.id); return done('Marked as handled', c.id)
    }
    case 'call.note': { need('calls.log'); const c = call(cmd.id); c.note = str(cmd.text, 'Note', 1000, false); log('call.note', c.id); return done('Note saved', c.id) }
    case 'call.unflag': { need('analysis.approve'); const c = call(cmd.id); c.flagged = false; log('call.unflag', c.id); return done('Flag cleared', c.id) }
    case 'call.removeAudio': {
      need('analysis.approve'); const c = call(cmd.id); if (!c.audio) bad('This call has no recording.')
      c.audio = null; c.audioRemoved = { at: now, reason: 'Removed by a manager' }; log('call.removeAudio', c.id); return done('Recording deleted', c.id)
    }
    case 'analysis.edit': {
      need('analysis.edit'); const c = call(cmd.id); const a = touch(c); const f: string[] = []
      if (cmd.summaryEn !== undefined) { a.summary.en = str(cmd.summaryEn, 'Summary', 1500); f.push('summary') }
      if (cmd.summaryTa !== undefined) { a.summary.ta = str(cmd.summaryTa, 'Tamil summary', 1500, false); f.push('Tamil summary') }
      if (cmd.sentiment !== undefined) { a.sentiment.label = oneOf(cmd.sentiment, ['positive', 'neutral', 'negative'] as const, 'Sentiment'); f.push('sentiment') }
      if (cmd.topics !== undefined) { if (!Array.isArray(cmd.topics) || cmd.topics.length > 8) bad('Use up to 8 topics.'); a.topics = [...new Set(cmd.topics.map((t) => str(t, 'Topic', 40)))]; f.push('topics') }
      log('analysis.edit', c.id, f.join(', ')); return done('Draft updated', c.id)
    }
    case 'analysis.action': {
      need('analysis.edit'); const c = call(cmd.id); const a = touch(c)
      const due = cmd.due === undefined || cmd.due === null ? cmd.due : when(cmd.due, now, 'Due date')
      if (cmd.actionId) {
        const x = a.actions.find((i) => i.id === cmd.actionId); if (!x) return bad('That action item was not found.')
        if (x.status === 'task') bad('This is already a task. Edit it in Tasks.')
        if (cmd.text !== undefined) x.text = str(cmd.text, 'Action', 200)
        if (due !== undefined) x.due = due
        if (cmd.status) x.status = oneOf(cmd.status, ['open', 'dismissed'] as const, 'Status')
      } else a.actions.push({ id: uid('x'), kind: 'custom', text: str(cmd.text, 'Action', 200), due: due ?? null, confidence: 1, line: null, status: 'open' })
      log('analysis.edit', c.id, 'action items'); return done('Action items updated', c.id)
    }
    case 'analysis.restore': {
      need('analysis.edit'); const c = call(cmd.id); const a = touch(c); const kept = a.actions.filter((x) => x.status === 'task')
      Object.assign(a, structuredClone(a.original))
      a.actions = a.actions.map((x) => kept.find((k) => k.id === x.id) ?? x)
      delete a.editedAt; delete a.editedBy
      log('analysis.restore', c.id); return done('Original AI draft restored', c.id)
    }
    case 'analysis.approve': {
      need('analysis.approve'); const c = call(cmd.id); const a = editable(c); if (c.review === 'approved') bad('This draft is already approved.')
      c.review = 'approved'; a.approvedBy = actorId; a.approvedAt = now
      const open = a.actions.filter((x: ActionItem) => x.status === 'open'); const p = s.people.find((x) => x.id === c.personId)!
      let made = 0
      if (flow('approved_tasks')) for (const x of open) {
        const t = addTask({ title: x.text, personId: c.personId, callId: c.id, ownerId: p.ownerId, due: x.due && x.due > now ? x.due : now + DAY, priority: x.kind === 'callback' ? 'high' : 'normal', source: 'ai' })
        x.status = 'task'; x.taskId = t.id; made++
      }
      if (made) ran('approved_tasks', `Created ${made} task${made > 1 ? 's' : ''} from an approved draft`, c.id, c.personId)
      if (flow('visit_stage') && a.actions.some((x) => x.kind === 'book_visit' && x.status !== 'dismissed') && (p.stage === 'new' || p.stage === 'contacted')) {
        p.stage = 'meeting'; ran('visit_stage', 'Moved a lead to Meeting booked', c.id, c.personId); log('person.stage', p.id, 'workflow → meeting')
      }
      log('analysis.approve', c.id, `${made} tasks created`)
      return done(made ? `Approved. ${made} task${made > 1 ? 's' : ''} created.` : 'Approved', c.id)
    }
    case 'task.create': {
      need('tasks.edit'); const ownerId = cmd.ownerId && cmd.ownerId !== actorId ? (need('tasks.assignAny'), activeUser(cmd.ownerId)) : actorId
      if (cmd.personId) person(cmd.personId); if (cmd.callId) call(cmd.callId)
      const t = addTask({ title: str(cmd.title, 'Task', 200), personId: cmd.personId ?? null, callId: cmd.callId ?? null, ownerId, due: when(cmd.due, now, 'Due date'), priority: oneOf(cmd.priority, ['high', 'normal', 'low'] as const, 'Priority'), source: 'manual' })
      log('task.create', t.id); return done('Task created', t.id)
    }
    case 'task.update': {
      need('tasks.edit'); const t = task(cmd.id)
      if (cmd.title !== undefined) t.title = str(cmd.title, 'Task', 200)
      if (cmd.due !== undefined) t.due = when(cmd.due, now, 'Due date')
      if (cmd.priority !== undefined) t.priority = oneOf(cmd.priority, ['high', 'normal', 'low'] as const, 'Priority')
      if (cmd.ownerId !== undefined && cmd.ownerId !== t.ownerId) { need('tasks.assignAny'); t.ownerId = activeUser(cmd.ownerId) }
      log('task.update', t.id); return done('Task updated', t.id)
    }
    case 'task.complete': {
      need('tasks.edit'); const t = task(cmd.id); if (t.status === 'done') bad('This task is already done.')
      t.status = 'done'; t.completedAt = now; t.outcome = str(cmd.outcome, 'Outcome', 300, false)
      const c = s.calls.find((x) => x.id === t.callId); if (c?.status === 'missed' && !c.handledAt) c.handledAt = now
      log('task.complete', t.id); return done('Task completed', t.id)
    }
    case 'task.reopen': { need('tasks.edit'); const t = task(cmd.id); t.status = 'open'; delete t.completedAt; log('task.reopen', t.id); return done('Task reopened', t.id) }
    case 'segment.save': {
      need('segments.edit'); if (!Array.isArray(cmd.rules) || !cmd.rules.length || cmd.rules.length > 6) bad('Add between 1 and 6 rules.')
      const rules = cmd.rules.map((r) => ({ field: oneOf(r.field, FIELDS as SegRule['field'][], 'Rule'), op: oneOf(r.op, ['is', 'not', 'gte'] as const, 'Rule'), value: str(r.value, 'Rule value', 60) }))
      const seg = { id: cmd.id ?? uid('g'), name: str(cmd.name, 'Segment name', 40), hue: num(cmd.hue, 'Colour', 1, 6), match: oneOf(cmd.match, ['all', 'any'] as const, 'Match'), rules }
      const i = s.segments.findIndex((x) => x.id === cmd.id)
      if (cmd.id && i < 0) throw new AppError('not_found', 'That segment was not found.')
      if (i >= 0) s.segments[i] = seg; else s.segments.push(seg)
      log('segment.save', seg.id, seg.name); return done('Segment saved', seg.id)
    }
    case 'segment.delete': { need('segments.edit'); s.segments = s.segments.filter((x) => x.id !== cmd.id); log('segment.delete', cmd.id); return done('Segment deleted') }
    case 'workflow.set': {
      need('workflows.edit'); const w = s.workflows.find((x) => x.id === cmd.id); if (!w) return bad('That workflow was not found.')
      if (cmd.on !== undefined) w.on = cmd.on === true
      if (cmd.hours !== undefined) w.hours = Math.round(num(cmd.hours, 'Time', 1, 2160))
      log('workflow.set', w.id, `${w.on ? 'on' : 'off'}, ${w.hours}h`); return done('Workflow updated', w.id)
    }
    case 'connector.set': {
      need('settings.edit'); const k = s.connectors.find((x) => x.id === cmd.id); if (!k) return bad('That connector was not found.')
      if (cmd.enabled !== undefined) k.enabled = cmd.enabled === true
      if (cmd.test) k.lastTest = now
      log('connector.set', k.id, cmd.test ? 'simulated test' : k.enabled ? 'simulation on' : 'simulation off')
      return done(cmd.test ? 'Simulated test passed. Nothing was contacted.' : k.enabled ? 'Simulation turned on' : 'Simulation turned off', k.id)
    }
    case 'settings.retention': {
      need('settings.edit')
      const a = Math.round(num(cmd.audioDays, 'Recording retention', 1, 365)), t = Math.round(num(cmd.transcriptDays, 'Transcript retention', 1, 1095))
      if (t < a) bad('Keep transcripts at least as long as recordings.')
      s.org.audioDays = a; s.org.transcriptDays = t; log('settings.retention', 'org', `audio ${a}d, transcript ${t}d`)
      const n = retention(s, now, wipeContent); if (n) log('retention.run', 'org', `${n} calls cleaned`)
      return done(n ? `Saved. Old content removed from ${n} calls.` : 'Retention saved')
    }
    case 'role.set': {
      need('team.manage'); const role = oneOf(cmd.role, ['owner', 'manager', 'caller', 'auditor'] as const, 'Role')
      const perm = oneOf(cmd.permission, PERMISSIONS.map((p) => p.id), 'Permission')
      if (role === 'owner') bad('The owner role always keeps every permission.')
      s.roles[role] = s.roles[role].filter((x) => x !== perm); if (cmd.on) s.roles[role].push(perm)
      log('role.set', role, `${perm} ${cmd.on ? 'on' : 'off'}`); return done('Permission updated')
    }
    case 'user.add': {
      need('team.manage'); const u = { id: uid('u'), name: str(cmd.name, 'Name', 60), role: oneOf(cmd.role, ['owner', 'manager', 'caller', 'auditor'] as const, 'Role'), active: true, hue: (s.users.length % 6) + 1 }
      s.users.push(u); log('user.add', u.id, u.role); return done(`${u.name} added`, u.id)
    }
    case 'user.set': {
      need('team.manage'); const u = s.users.find((x) => x.id === cmd.id); if (!u) return bad('That team member was not found.')
      if (cmd.role) u.role = oneOf(cmd.role, ['owner', 'manager', 'caller', 'auditor'] as const, 'Role')
      if (cmd.active !== undefined) u.active = cmd.active === true
      if (!s.users.some((x) => x.active && x.role === 'owner')) bad('Keep at least one active owner.')
      log('user.set', u.id, `${u.role}, ${u.active ? 'active' : 'inactive'}`); return done('Team member updated', u.id)
    }
    case 'export.log': { need('people.export'); log('export', str(cmd.what, 'Export', 40), `${num(cmd.count, 'Count', 0, 1e6)} rows`); return done('Exported') }
    case 'system.sweep': {
      const n = retention(s, now, wipeContent)
      if (n) appendAudit(s, now, 'system', 'retention.run', 'org', `${n} calls cleaned`)
      const w = flow('silent_lead'); let m = 0
      if (w) for (const p of s.people) {
        if (p.kind !== 'lead' || p.stage === 'closed' || !p.followUpConsent) continue
        if (s.tasks.some((t) => t.personId === p.id && t.status === 'open')) continue
        const seen = Math.max(lastContact(s, p.id) ?? p.createdAt, ...s.tasks.filter((t) => t.personId === p.id).map((t) => t.completedAt ?? 0))
        if (now - seen < w.hours * HOUR) continue
        addTask({ title: 'Check in with a quiet lead', personId: p.id, callId: null, ownerId: p.ownerId, due: now + 4 * HOUR, priority: 'low', source: 'workflow' })
        ran(w.id, 'Created a check-in task for a quiet lead', undefined, p.id); m++
      }
      if (m) appendAudit(s, now, 'system', 'workflow.run', 'silent_lead', `${m} task${m > 1 ? 's' : ''}`)
      return n || m ? done(`${m} follow-ups created, ${n} calls cleaned`) : { state: prev, message: 'Nothing due' }
    }
    default: return bad('Unknown command.')
  }
}

function retention(s: AppState, now: number, wipe: (c: Call, reason: string) => void): number {
  let n = 0
  for (const c of s.calls) {
    const age = (now - c.at) / DAY
    if (age > s.org.transcriptDays && (c.transcript.length || c.audio || c.analysis)) { wipe(c, 'Retention period ended'); n++ }
    else if (age > s.org.audioDays && c.audio) { c.audio = null; c.audioRemoved = { at: now, reason: 'Retention period ended' }; n++ }
  }
  return n
}
