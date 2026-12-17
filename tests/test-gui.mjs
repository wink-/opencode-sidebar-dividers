import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import vm from "node:vm"

function loadCommonJS(rel) {
  const file = fileURLToPath(new URL(rel, import.meta.url))
  const code = readFileSync(file, "utf8")
  const module = { exports: {} }
  const fn = new vm.Script(`(function (module, exports, require) {\n${code}\n})`, { filename: file }).runInThisContext()
  fn(module, module.exports, (id) => {
    throw new Error(`unexpected require(${id}) from ${rel}`)
  })
  return module.exports
}

const model = loadCommonJS("../gui/model.js")

// Model tests
{
  let state = model.defaultState()
  const scope = model.scopeKey("local", "/tmp/a")
  assert.equal(scope, "local")
  state = model.addDivider(state, scope, { id: "d1", anchorSessionId: "s2", position: "before", label: " Work ", createdAt: 1 })
  state = model.addDivider(state, scope, { id: "d2", anchorSessionId: "s1", position: "after", label: "", createdAt: 2 })
  assert.deepEqual(model.listDividers(state, scope).map((d) => [d.id, d.label]), [["d1", "Work"], ["d2", ""]])

  const sessions = [
    { id: "s1", title: "Older", updated: 100 },
    { id: "s2", title: "Newer", updated: 300 },
    { id: "s3", title: "Child", updated: 400, parentId: "s1" },
  ]
  const { sessions: roots, rows, unanchored } = model.buildRows(sessions, model.listDividers(state, scope))
  assert.deepEqual(roots.map((s) => s.id), ["s2", "s1"])
  assert.deepEqual(rows.map((r) => (r.kind === "divider" ? `div:${r.divider.id}` : `ses:${r.session.id}`)), [
    "div:d1",
    "ses:s2",
    "ses:s1",
    "div:d2",
  ])
  assert.equal(unanchored.length, 0)
  const display = model.buildDisplayRows(sessions, model.listDividers(state, scope))
  assert.deepEqual(
    display.rows.map((r) => (r.kind === "gap" ? `gap:${r.key}` : r.kind === "divider" ? `div:${r.divider.id}` : `ses:${r.session.id}`)),
    ["gap:top", "div:d1", "ses:s2", "gap:s2::s1", "ses:s1", "div:d2", "gap:s1::bottom"],
  )

  state = model.updateDivider(state, scope, "d1", { label: "Renamed" })
  assert.equal(model.listDividers(state, scope)[0].label, "Renamed")
  state = model.removeDivider(state, scope, "d1")
  assert.deepEqual(model.listDividers(state, scope).map((d) => d.id), ["d2"])

  // A divider whose anchor disappears is reported as unanchored, not lost.
  const orphaned = model.buildRows([{ id: "other", title: "Different", updated: 100 }], model.listDividers(state, scope))
  assert.equal(orphaned.unanchored.length, 1)

  // Corrupt stored state is repaired.
  assert.deepEqual(model.normalizeState({ scopes: { bad: "x" } }), { version: 1, scopes: {} })
  console.log("model tests passed")
}

// GUI plugin harness test
async function runGuiHarness() {
  const file = fileURLToPath(new URL("../gui/init.js", import.meta.url))
  const code = readFileSync(file, "utf8")
  const logs = []
  const toasts = []
  const opened = []
  let menuPicks = []
  let dialogLines = []
  let confirmAnswers = []
  let promptAnswers = []
  let persisted = model.defaultState()
  let version = 0
  const sig = () => {
    const listeners = new Set()
    return {
      Connect(cb) { listeners.add(cb); return { Disconnect() { listeners.delete(cb) } } },
      Fire(...args) { for (const cb of [...listeners]) cb(...args) },
    }
  }

  const sessions = [
    { id: "s1", serverId: "local", directory: "/a", title: "First session", updated: 100 },
    { id: "s2", serverId: "local", directory: "/a", title: "Second session", updated: 200 },
  ]
  let routed = sessions[0]
  const sessionsChanged = sig()
  const routedChanged = sig()
  const storeChanged = sig()

  function createContext() {
    const commands = []
    const slots = []
    const ctx = {
      id: "opencode-sidebar-dividers",
      contract: "1.21",
      CreateSignal() {
        let v = 0
        const s = sig()
        return { ...s, Version: () => v, Fire(...args) { v++; s.Fire(...args) } }
      },
      GetService(name) {
        if (name === "Sessions") {
          return {
            List(options) {
              const list = options && options.server ? sessions.filter((s) => s.serverId === options.server) : sessions
              return list.slice()
            },
            Routed: () => routed,
            Changed: sessionsChanged,
            RoutedChanged: routedChanged,
          }
        }
        if (name === "Store") {
          return {
            Value() {
              return {
                Get: () => persisted,
                Set: (value) => { persisted = JSON.parse(JSON.stringify(value)); version++; storeChanged.Fire(value) },
                Version: () => version,
                Changed: storeChanged,
              }
            },
          }
        }
        if (name === "Menu") {
          return {
            async OpenAsync(spec) {
              opened.push(spec)
              return menuPicks.length ? menuPicks.shift() : null
            },
          }
        }
        if (name === "Dialog") {
          return {
            async PromptAsync(spec) { dialogLines.push(spec); return promptAnswers.length ? promptAnswers.shift() : null },
            async ConfirmAsync(spec) { dialogLines.push(spec); return confirmAnswers.length ? confirmAnswers.shift() : false },
          }
        }
        if (name === "Toast") {
          return {
            Info: (...a) => toasts.push(["info", ...a]),
            Success: (...a) => toasts.push(["success", ...a]),
            Error: (...a) => toasts.push(["error", ...a]),
            Show: (spec) => toasts.push([spec.variant || "default", spec.title, spec.message]),
          }
        }
        if (name === "Tabs") return { Open: (spec) => { opened.push(spec); return "tab_1" } }
        if (name === "System") {
          let next = 0
          return { Now: () => 1000 + version, RandomId: () => `id-${++next}` }
        }
        throw new Error(`missing service ${name}`)
      },
      AddSlot(spec) { slots.push(spec); return { Withdraw() {} } },
      AddCommand(spec) { commands.push(spec); return { Withdraw() {} } },
    }
    return { ctx, commands, slots }
  }

  const ui = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "hex") return (c) => c
        if (prop === "each") return (items, key, ver, build) => items.map((item, i) => build(item, i))
        return (props, ...args) => {
          if (prop === "text") {
            const content = args.length ? args[0] : props
            const style = args.length > 1 ? args[1] : args.length === 1 ? {} : props
            return { type: "text", content, props: style || {} }
          }
          if (prop === "button" || prop === "iconButton" || prop === "divider" || prop === "spacer") {
            return { type: String(prop), props: props || {}, children: [] }
          }
          const children = Array.isArray(args[args.length - 1]) ? args[args.length - 1] : Array.isArray(props) ? props : []
          return { type: String(prop), props: args.length ? props || {} : {}, children }
        }
      },
    },
  )
  const plugin = {
    defineWindow(setup) { return { __setup: setup } },
  }

  const container = {
    module: { exports: {} },
    exports: {},
    require(id) {
      if (id === "@opencode/plugin") return plugin
      if (id === "@opencode/ui") return ui
      if (id === "./model") return model
      throw new Error(`unexpected require ${id}`)
    },
    task: { spawn(fn, ...args) { return fn(...args) } },
    console: { log: (...a) => logs.push(a.join(" ")), warn: console.warn, error: console.error },
  }
  const fn = new vm.Script(`(function (module, exports, require, task, console) {\n${code}\n})`, { filename: file }).runInThisContext()
  fn(container.module, container.exports, container.require, container.task, container.console)

  const { ctx, commands, slots } = createContext()
  container.module.exports.__setup(ctx)
  assert.equal(slots.length, 1)
  assert.equal(slots[0].at, "sidebar.section")
  assert.equal(commands.length, 4)

  const view = {
    Memo(_key, _version, build) { return build() },
    Handler(cb) { return cb },
  }
  function render() {
    return slots[0].render(view, { server: "local", directory: "/a" })
  }
  function find(node, type) {
    if (!node || typeof node !== "object") return []
    const out = node.type === type ? [node] : []
    for (const child of node.children || []) out.push(...find(child, type))
    return out
  }
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

  // Initial render has both sessions and no dividers.
  let tree = render()
  let rows = find(tree, "row")
  const sessionRows = rows.filter((r) => String(r.props.key || "").startsWith("sd-session-"))
  assert.equal(sessionRows.length, 2)
  const gapRows = rows.filter((r) => String(r.props.key || "").startsWith("sd-gap-"))
  assert.deepEqual(
    gapRows.map((r) => r.props.key),
    ["sd-gap-top", "sd-gap-s2::s1", "sd-gap-s1::bottom"],
  )

  // Right-click the newest session -> insert divider before.
  assert.equal(sessionRows[0].props.key, "sd-session-s2")
  menuPicks = ["insert-before"]
  sessionRows[0].props.onContextMenu({ x: 10, y: 20 })
  await flush()
  assert.equal(opened.at(-1).x, 10)
  assert.equal(opened.at(-1).y, 20)
  const stored = persisted.scopes.local
  assert.equal(stored.length, 1)
  assert.equal(stored[0].anchorSessionId, "s2")
  assert.equal(stored[0].position, "before")
  assert.equal(stored[0].label, "")

  // Divider renders between rows; right-click rename it.
  tree = render()
  rows = find(tree, "row")
  const dividerRows = rows.filter((r) => String(r.props.key || "").startsWith("sd-divider-"))
  assert.equal(dividerRows.length, 1)
  assert.equal(dividerRows[0].props.label, "Divider")
  menuPicks = ["rename"]
  promptAnswers = ["  Work in progress  "]
  dividerRows[0].props.onContextMenu({ x: 5, y: 6 })
  await flush()
  await flush()
  assert.equal(persisted.scopes.local[0].label, "Work in progress")

  // Labeled insert via right-click first session -> after.
  tree = render()
  rows = find(tree, "row")
  const sessionRows2 = rows.filter((r) => String(r.props.key || "").startsWith("sd-session-"))
  menuPicks = ["labeled-after"]
  promptAnswers = ["Personal"]
  sessionRows2[0].props.onContextMenu({ x: 1, y: 2 })
  await flush()
  await flush()
  assert.equal(persisted.scopes.local.length, 2)
  assert.equal(persisted.scopes.local[1].position, "after")
  assert.equal(persisted.scopes.local[1].label, "Personal")

  // Command inserts after the routed session.
  routed = sessions[1]
  commands.find((c) => c.id === "insert-after").run()
  await flush()
  assert.equal(persisted.scopes.local.length, 3)

  // Clicking a gap row inserts a divider in that gap (bottom gap anchors after the last session).
  tree = render()
  const currentGaps = find(tree, "row").filter((r) => String(r.props.key || "").startsWith("sd-gap-"))
  assert.equal(currentGaps.length, 3)
  menuPicks = ["insert"]
  currentGaps[2].props.onPress({ x: 7, y: 8 })
  await flush()
  assert.equal(persisted.scopes.local.length, 4)
  assert.equal(persisted.scopes.local[3].anchorSessionId, "s1")
  assert.equal(persisted.scopes.local[3].position, "after")
  // Right-clicking the top gap anchors before the first session.
  tree = render()
  const topGap = find(tree, "row").find((r) => r.props.key === "sd-gap-top")
  menuPicks = ["labeled"]
  promptAnswers = ["Top"]
  topGap.props.onContextMenu({ x: 9, y: 10 })
  await flush()
  await flush()
  assert.equal(persisted.scopes.local.length, 5)
  assert.equal(persisted.scopes.local[4].anchorSessionId, "s2")
  assert.equal(persisted.scopes.local[4].position, "before")
  assert.equal(persisted.scopes.local[4].label, "Top")

  // Left-click opens the session tab.
  tree = render()
  const clickable = find(tree, "row").filter((r) => String(r.props.key || "").startsWith("sd-session-"))
  clickable[1].props.onPress({})
  assert.equal(opened.at(-1).sessionId, "s1")

  // Simulate an app restart: new window/context loads the persisted store and renders the same dividers.
  const second = createContext()
  const beforeVersion = version
  container.module.exports.__setup(second.ctx)
  const tree2 = second.slots[0].render(view, { server: "local", directory: "/a" })
  const rows2 = find(tree2, "row").filter((r) => String(r.props.key || "").startsWith("sd-divider-"))
  assert.equal(rows2.length, 5)
  assert.ok(version >= beforeVersion)

  // Divider context menu remove with confirmation.
  tree = render()
  const drow = find(tree, "row").filter((r) => String(r.props.key || "").startsWith("sd-divider-"))[0]
  menuPicks = ["remove"]
  confirmAnswers = [true]
  drow.props.onContextMenu({ x: 3, y: 4 })
  await flush()
  await flush()
  assert.equal(persisted.scopes.local.length, 4)

  assert.ok(logs.some((line) => line.includes("[sidebar-dividers] loaded")))
  console.log("gui harness tests passed")
}

await runGuiHarness()
