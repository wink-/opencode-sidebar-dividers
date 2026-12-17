export type DividerPosition = "before" | "after"

export interface Divider {
  id: string
  label: string
  anchorSessionId: string
  position: DividerPosition
  createdAt: number
}

export interface DividerState {
  version: number
  scopes: Record<string, Divider[]>
}

export interface TuiSession {
  id: string
  title?: string
  parentID?: string
  parentId?: string
  time?: { created?: number; updated?: number }
  created?: number
  updated?: number
  [key: string]: unknown
}

export const STORE_VERSION = 1

export function defaultState(): DividerState {
  return { version: STORE_VERSION, scopes: {} }
}

export function normalizeState(raw: unknown): DividerState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return defaultState()
  const input = raw as { scopes?: unknown }
  const scopes: Record<string, Divider[]> = {}
  if (input.scopes && typeof input.scopes === "object" && !Array.isArray(input.scopes)) {
    for (const [key, list] of Object.entries(input.scopes as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue
      scopes[key] = list
        .filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && typeof (item as { id?: unknown }).id === "string")
        .map((item) => ({
          id: String(item.id),
          label: typeof item.label === "string" ? item.label : "",
          anchorSessionId: typeof item.anchorSessionId === "string" ? item.anchorSessionId : "",
          position: item.position === "after" ? "after" : "before",
          createdAt: Number.isFinite(item.createdAt) ? Number(item.createdAt) : 0,
        }))
    }
  }
  return { version: STORE_VERSION, scopes }
}

export function compareDividers(a: Divider, b: Divider) {
  return (a.createdAt || 0) - (b.createdAt || 0) || a.id.localeCompare(b.id)
}

export function listDividers(state: unknown, scope: string): Divider[] {
  return (normalizeState(state).scopes[scope] || []).slice().sort(compareDividers)
}

function withScope(state: unknown, scope: string, change: (current: Divider[]) => Divider[]): DividerState {
  const next = normalizeState(state)
  const current = next.scopes[scope] || []
  const changed = change(current)
  if (changed.length === 0) delete next.scopes[scope]
  else next.scopes[scope] = changed
  return next
}

export function addDivider(
  state: unknown,
  scope: string,
  input: { id: string; anchorSessionId: string; position: DividerPosition; label?: string; createdAt: number },
): DividerState {
  const divider: Divider = {
    id: String(input.id),
    label: typeof input.label === "string" ? input.label.trim() : "",
    anchorSessionId: input.anchorSessionId,
    position: input.position === "after" ? "after" : "before",
    createdAt: Number.isFinite(input.createdAt) ? input.createdAt : 0,
  }
  return withScope(state, scope, (current) =>
    [...current.filter((item) => item.id !== divider.id), divider].sort(compareDividers),
  )
}

export function updateDivider(state: unknown, scope: string, id: string, patch: { label?: string }): DividerState {
  return withScope(state, scope, (current) =>
    current.map((item) => (item.id === id ? { ...item, label: typeof patch.label === "string" ? patch.label.trim() : item.label } : item)),
  )
}

export function removeDivider(state: unknown, scope: string, id: string): DividerState {
  return withScope(state, scope, (current) => current.filter((item) => item.id !== id))
}

export function sortSessions(sessions: readonly TuiSession[]): TuiSession[] {
  return sessions
    .filter((session) => session && typeof session.id === "string" && !session.parentID && !session.parentId)
    .slice()
    .sort((a, b) => {
      const at = a.time?.updated ?? a.time?.created ?? a.updated ?? a.created ?? 0
      const bt = b.time?.updated ?? b.time?.created ?? b.updated ?? b.created ?? 0
      return bt - at || String(a.title || "").localeCompare(String(b.title || "")) || a.id.localeCompare(b.id)
    })
}

export type Row =
  | { kind: "divider"; divider: Divider }
  | { kind: "session"; session: TuiSession }
  | {
      kind: "gap"
      key: string
      anchorSessionId: string
      position: DividerPosition
      before: TuiSession | null
      after: TuiSession | null
    }

export function buildRows(
  sessions: readonly TuiSession[],
  dividers: readonly Divider[],
): { sessions: TuiSession[]; rows: Row[]; unanchored: Divider[] } {
  const roots = sortSessions(sessions)
  const known = new Set(roots.map((session) => session.id))
  const before = new Map<string, Divider[]>()
  const after = new Map<string, Divider[]>()
  const unanchored: Divider[] = []
  for (const divider of dividers.slice().sort(compareDividers)) {
    if (!known.has(divider.anchorSessionId)) {
      unanchored.push(divider)
      continue
    }
    const bucket = divider.position === "before" ? before : after
    const list = bucket.get(divider.anchorSessionId) || []
    list.push(divider)
    bucket.set(divider.anchorSessionId, list)
  }
  const rows: Row[] = []
  for (const session of roots) {
    for (const divider of before.get(session.id) || []) rows.push({ kind: "divider", divider })
    rows.push({ kind: "session", session })
    for (const divider of after.get(session.id) || []) rows.push({ kind: "divider", divider })
  }
  return { sessions: roots, rows, unanchored }
}

export function buildDisplayRows(
  sessions: readonly TuiSession[],
  dividers: readonly Divider[],
): { sessions: TuiSession[]; rows: Row[]; unanchored: Divider[] } {
  const layout = buildRows(sessions, dividers)
  const known = new Set(layout.sessions.map((session) => session.id))
  const before = new Map<string, Divider[]>()
  const after = new Map<string, Divider[]>()
  for (const divider of dividers.slice().sort(compareDividers)) {
    if (!known.has(divider.anchorSessionId)) continue
    const bucket = divider.position === "before" ? before : after
    const list = bucket.get(divider.anchorSessionId) || []
    list.push(divider)
    bucket.set(divider.anchorSessionId, list)
  }
  const rows: Row[] = []
  if (layout.sessions.length > 0) {
    const first = layout.sessions[0]
    rows.push({
      kind: "gap",
      key: "top",
      anchorSessionId: first.id,
      position: "before",
      before: null,
      after: first,
    })
  }
  for (let index = 0; index < layout.sessions.length; index++) {
    const session = layout.sessions[index]
    for (const divider of before.get(session.id) || []) rows.push({ kind: "divider", divider })
    rows.push({ kind: "session", session })
    for (const divider of after.get(session.id) || []) rows.push({ kind: "divider", divider })
    const next = layout.sessions[index + 1]
    if (next) {
      rows.push({
        kind: "gap",
        key: `${session.id}::${next.id}`,
        anchorSessionId: next.id,
        position: "before",
        before: session,
        after: next,
      })
    } else {
      rows.push({
        kind: "gap",
        key: `${session.id}::bottom`,
        anchorSessionId: session.id,
        position: "after",
        before: session,
        after: null,
      })
    }
  }
  return { sessions: layout.sessions, rows, unanchored: layout.unanchored }
}
