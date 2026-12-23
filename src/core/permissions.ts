import type { AppState, Permission, Role } from './types.ts'

export const PERMISSIONS: { id: Permission; label: string; group: string }[] = [
  { id: 'calls.viewAll', label: "See everyone's calls and people", group: 'Calls' },
  { id: 'calls.log', label: 'Log calls and add transcripts', group: 'Calls' },
  { id: 'calls.listen', label: 'Listen to consented recordings', group: 'Calls' },
  { id: 'analysis.edit', label: 'Edit AI drafts', group: 'AI review' },
  { id: 'analysis.approve', label: 'Approve AI drafts', group: 'AI review' },
  { id: 'people.edit', label: 'Add and edit people', group: 'People' },
  { id: 'people.phone', label: 'See full phone numbers', group: 'People' },
  { id: 'people.reassign', label: 'Reassign people', group: 'People' },
  { id: 'people.export', label: 'Export people and calls', group: 'People' },
  { id: 'people.erase', label: "Erase a person's data", group: 'People' },
  { id: 'segments.edit', label: 'Create and delete segments', group: 'People' },
  { id: 'tasks.edit', label: 'Create and complete tasks', group: 'Tasks' },
  { id: 'tasks.assignAny', label: 'Assign tasks to anyone', group: 'Tasks' },
  { id: 'analytics.view', label: 'View analytics', group: 'Oversight' },
  { id: 'audit.view', label: 'View the audit log', group: 'Oversight' },
  { id: 'workflows.edit', label: 'Change workflow rules', group: 'Administration' },
  { id: 'settings.edit', label: 'Change retention and connectors', group: 'Administration' },
  { id: 'team.manage', label: 'Manage team and role permissions', group: 'Administration' },
]
const all = PERMISSIONS.map((p) => p.id)

export const DEFAULT_ROLES: Record<Role, Permission[]> = {
  owner: all,
  manager: all.filter((p) => !['settings.edit', 'team.manage', 'people.erase'].includes(p)),
  caller: ['calls.log', 'calls.listen', 'analysis.edit', 'people.edit', 'people.phone', 'tasks.edit'],
  auditor: ['calls.viewAll', 'analytics.view', 'audit.view'],
}
export const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', manager: 'Manager', caller: 'Caller', auditor: 'Auditor' }

export function can(state: Pick<AppState, 'users' | 'roles'>, actorId: string, perm: Permission): boolean {
  const u = state.users.find((x) => x.id === actorId)
  return !!u && u.active && state.roles[u.role].includes(perm)
}
