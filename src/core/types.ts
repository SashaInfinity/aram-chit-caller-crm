export type Role = 'owner' | 'manager' | 'caller' | 'auditor'
export type Lang = 'ta' | 'en' | 'mixed'
export type Stage = 'new' | 'contacted' | 'meeting' | 'documents' | 'joined' | 'closed'
export type SentimentLabel = 'positive' | 'neutral' | 'negative'
export type RecordingConsent = 'granted' | 'declined' | 'withdrawn' | 'not_asked'

export interface User { id: string; name: string; role: Role; active: boolean; hue: number }

export interface Note { id: string; at: number; by: string; text: string }

export interface Person {
  id: string; name: string; phone: string; kind: 'lead' | 'member'; stage: Stage
  language: Lang; source: string; area: string; tags: string[]; ownerId: string; group: string
  createdAt: number; closedReason?: string; followUpConsent: boolean
  recording: { status: RecordingConsent; at: number; method: string }
  notes: Note[]; synthetic: boolean
}

export interface Line { who: 'a' | 'c'; text: string; en: string; t?: [number, number] }

export type ActionKind = 'callback' | 'send_details' | 'check_receipt' | 'book_visit' | 'update_contact' | 'referral' | 'explain' | 'custom'
export interface ActionItem {
  id: string; kind: ActionKind; text: string; due: number | null; confidence: number
  line: number | null; status: 'open' | 'task' | 'dismissed'; taskId?: string
}
export interface AnalysisBody {
  language: Lang; topics: string[]
  sentiment: { label: SentimentLabel; confidence: number; lines: number[] }
  summary: { en: string; ta: string; confidence: number }
  actions: ActionItem[]; guardrails: string[]
}
export interface Analysis extends AnalysisBody {
  engine: string; at: number; original: AnalysisBody; editedBy?: string; editedAt?: number
  approvedBy?: string; approvedAt?: number
}

export interface Call {
  id: string; personId: string; agentId: string; direction: 'inbound' | 'outbound'
  status: 'completed' | 'missed'; at: number; duration: number; consent: RecordingConsent
  audio: { src: string; peaks: number[]; kind: 'synthetic' | 'upload' } | null
  audioRemoved?: { at: number; reason: string }
  transcript: Line[]; analysis: Analysis | null; review: 'none' | 'needs_review' | 'approved'
  note: string; handledAt?: number; flagged: boolean
}

export interface Task {
  id: string; title: string; personId: string | null; callId: string | null; ownerId: string
  due: number; priority: 'high' | 'normal' | 'low'; status: 'open' | 'done'; source: 'manual' | 'ai' | 'workflow'
  createdAt: number; completedAt?: number; outcome?: string
}

export type SegField = 'kind' | 'language' | 'source' | 'area' | 'stage' | 'tag' | 'sentiment' | 'silentDays' | 'openTask' | 'recording'
export interface SegRule { field: SegField; op: 'is' | 'not' | 'gte'; value: string }
export interface Segment { id: string; name: string; hue: number; rules: SegRule[]; match: 'all' | 'any' }

export type WorkflowId = 'missed_callback' | 'negative_flag' | 'approved_tasks' | 'silent_lead' | 'visit_stage'
export interface Workflow { id: WorkflowId; name: string; when: string; then: string; on: boolean; hours: number; unit: 'hours' | 'days' | null }
export interface WorkflowRun { id: string; workflowId: WorkflowId; at: number; detail: string; callId?: string; personId?: string }

export interface Connector { id: string; name: string; purpose: string; enabled: boolean; lastTest: number | null }
export interface AuditEntry { seq: number; at: number; actorId: string; action: string; target: string; detail: string; prev: string; hash: string }

export type Permission =
  | 'calls.viewAll' | 'calls.log' | 'calls.listen' | 'analysis.edit' | 'analysis.approve'
  | 'people.edit' | 'people.phone' | 'people.export' | 'people.erase' | 'people.reassign'
  | 'tasks.edit' | 'tasks.assignAny' | 'segments.edit' | 'analytics.view'
  | 'workflows.edit' | 'settings.edit' | 'team.manage' | 'audit.view'

export interface AppState {
  version: 1; org: { name: string; audioDays: number; transcriptDays: number }
  users: User[]; roles: Record<Role, Permission[]>; people: Person[]; calls: Call[]; tasks: Task[]
  segments: Segment[]; workflows: Workflow[]; runs: WorkflowRun[]; connectors: Connector[]; audit: AuditEntry[]
}
