// Pure data model for session dividers. CommonJS because OpenCode's Rune GUI
// plugin host loads gui/*.js as Psychoscript/CommonJS modules.
"use strict"

const STORE_VERSION = 1
const POSITIONS = new Set(["before", "after"])

function defaultState() {
  return { version: STORE_VERSION, scopes: {} }
}

function scopeKey(server, _directory) {
  // Dividers are anchored to session IDs and shared across the whole server so
  // the same set stays visible whether the sidebar shows one project or all.
  return server || "local"
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function normalizeState(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return defaultState()
  const scopes = {}
  const source = raw.scopes && typeof raw.scopes === "object" && !Array.isArray(raw.scopes) ? raw.scopes : {}
  for (const [key, list] of Object.entries(source)) {
    if (!Array.isArray(list)) continue
    scopes[key] = list.filter((item) => item && typeof item === "object" && typeof item.id === "string").map((item) => ({
      id: String(item.id),
      label: typeof item.label === "string" ? item.label : "",
      anchorSessionId: typeof item.anchorSessionId === "string" ? item.anchorSessionId : "",
      position: POSITIONS.has(item.position) ? item.position : "before",
      createdAt: Number.isFinite(item.createdAt) ? item.createdAt : 0,
    }))
  }
  return { version: STORE_VERSION, scopes }
}

function listDividers(state, scope) {
  const normalized = normalizeState(state)
  return (normalized.scopes[scope] || []).slice().sort(compareDividers)
}

function compareDividers(a, b) {
  return (a.createdAt || 0) - (b.createdAt || 0) || a.id.localeCompare(b.id)
}

function withScope(state, scope, update) {
  const next = normalizeState(state)
  const current = next.scopes[scope] || []
  const changed = update(current)
  if (changed === undefined) delete next.scopes[scope]
  else next.scopes[scope] = changed
  return next
}

function addDivider(state, scope, divider) {
  const entry = {
    id: String(divider.id),
    label: typeof divider.label === "string" ? divider.label.trim() : "",
    anchorSessionId: typeof divider.anchorSessionId === "string" ? divider.anchorSessionId : "",
    position: POSITIONS.has(divider.position) ? divider.position : "before",
    createdAt: Number.isFinite(divider.createdAt) ? divider.createdAt : 0,
  }
  return withScope(state, scope, (current) => [...current.filter((item) => item.id !== entry.id), entry].sort(compareDividers))
}

function updateDivider(state, scope, id, patch) {
  return withScope(state, scope, (current) => {
    let found = false
    const next = current.map((item) => {
      if (item.id !== id) return item
      found = true
      const updated = { ...item }
      if (patch && typeof patch.label === "string") updated.label = patch.label.trim()
      if (patch && POSITIONS.has(patch.position)) updated.position = patch.position
      if (patch && typeof patch.anchorSessionId === "string") updated.anchorSessionId = patch.anchorSessionId
      return updated
    })
    return found ? next.sort(compareDividers) : current
  })
}

function removeDivider(state, scope, id) {
  return withScope(state, scope, (current) => current.filter((item) => item.id !== id))
}

/** Sorts root sessions the way the session list presents them: most recently updated first. */
function sortSessions(sessions) {
  return sessions
    .filter((session) => session && typeof session.id === "string" && !session.parentId)
    .slice()
    .sort((a, b) => {
      const at = a.updated ?? a.created ?? 0
      const bt = b.updated ?? b.created ?? 0
      return bt - at || String(a.title || "").localeCompare(String(b.title || "")) || a.id.localeCompare(b.id)
    })
}

/**
 * Places dividers around the sessions they were inserted next to.
 * Returns ordered rows: { kind: "divider", divider } and { kind: "session", session }.
 * Dividers whose anchor session is no longer visible are returned separately so
 * they are never silently lost.
 */
function buildRows(sessions, dividers) {
  const roots = sortSessions(sessions)
  const byId = new Map(roots.map((session) => [session.id, session]))
  const before = new Map()
  const after = new Map()
  const unanchored = []
  for (const divider of dividers.slice().sort(compareDividers)) {
    if (!byId.has(divider.anchorSessionId)) {
      unanchored.push(divider)
      continue
    }
    const bucket = divider.position === "before" ? before : after
    const list = bucket.get(divider.anchorSessionId) || []
    list.push(divider)
    bucket.set(divider.anchorSessionId, list)
  }
  const rows = []
  for (const session of roots) {
    for (const divider of before.get(session.id) || []) rows.push({ kind: "divider", divider })
    rows.push({ kind: "session", session })
    for (const divider of after.get(session.id) || []) rows.push({ kind: "divider", divider })
  }
  return { sessions: roots, rows, unanchored }
}

/**
 * Adds an explicit insert affordance row before the first session, between
 * every pair of sessions, and after the last session. A gap row carries the
 * session id and side needed to anchor a divider there.
 */
function buildDisplayRows(sessions, dividers) {
  const layout = buildRows(sessions, dividers)
  const known = new Set(layout.sessions.map((session) => session.id))
  const before = new Map()
  const after = new Map()
  for (const divider of dividers.slice().sort(compareDividers)) {
    if (!known.has(divider.anchorSessionId)) continue
    const bucket = divider.position === "before" ? before : after
    const list = bucket.get(divider.anchorSessionId) || []
    list.push(divider)
    bucket.set(divider.anchorSessionId, list)
  }
  const rows = []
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

module.exports = {
  STORE_VERSION,
  defaultState,
  scopeKey,
  normalizeState,
  listDividers,
  addDivider,
  updateDivider,
  removeDivider,
  sortSessions,
  buildRows,
  buildDisplayRows,
  clone,
}
