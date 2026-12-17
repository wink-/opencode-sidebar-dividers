import assert from "node:assert/strict"
import * as model from "../tui/model.ts"

let state = model.defaultState()
state = model.addDivider(state, "local", {
  id: "d1",
  anchorSessionId: "s2",
  position: "before",
  label: "  Work  ",
  createdAt: 1,
})
state = model.addDivider(state, "local", {
  id: "d2",
  anchorSessionId: "s1",
  position: "after",
  label: "",
  createdAt: 2,
})
assert.deepEqual(model.listDividers(state, "local").map((d) => [d.id, d.label]), [
  ["d1", "Work"],
  ["d2", ""],
])

const sessions = [
  { id: "s1", title: "Older", time: { created: 1, updated: 100 } },
  { id: "s2", title: "Newer", time: { created: 2, updated: 300 } },
  { id: "s3", title: "Child", time: { created: 3, updated: 400 }, parentID: "s1" },
]
const layout = model.buildRows(sessions, model.listDividers(state, "local"))
assert.deepEqual(layout.sessions.map((s) => s.id), ["s2", "s1"])
assert.deepEqual(
  layout.rows.map((row) => (row.kind === "divider" ? `div:${row.divider.id}` : `ses:${row.session.id}`)),
  ["div:d1", "ses:s2", "ses:s1", "div:d2"],
)
assert.equal(layout.unanchored.length, 0)
const display = model.buildDisplayRows(sessions, model.listDividers(state, "local"))
assert.deepEqual(
  display.rows.map((r) =>
    r.kind === "gap" ? `gap:${r.key}` : r.kind === "divider" ? `div:${r.divider.id}` : `ses:${r.session.id}`,
  ),
  ["gap:top", "div:d1", "ses:s2", "gap:s2::s1", "ses:s1", "div:d2", "gap:s1::bottom"],
)

state = model.updateDivider(state, "local", "d1", { label: "Renamed" })
assert.equal(model.listDividers(state, "local")[0].label, "Renamed")
state = model.removeDivider(state, "local", "d1")
assert.deepEqual(model.listDividers(state, "local").map((d) => d.id), ["d2"])
assert.deepEqual(model.normalizeState({ scopes: { bad: "x" } }), { version: 1, scopes: {} })
console.log("tui model tests passed")
