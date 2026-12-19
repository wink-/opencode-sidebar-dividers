import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import vm from "node:vm"
import { loadContract } from "./contract.mjs"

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
  const beforeOrphan = model.listDividers(state, scope)
  const orphaned = model.buildRows([{ id: "other", title: "Different", updated: 100 }], model.listDividers(state, scope))
  assert.equal(orphaned.unanchored.length, 1)
  assert.deepEqual(model.listDividers(state, scope), beforeOrphan)
  // A hidden/unhidden session follows the same path: the divider state is retained and re-anchors.
  const restored = model.buildRows(sessions, model.listDividers(state, scope))
  assert.equal(restored.unanchored.length, 0)
  assert.ok(restored.rows.some((row) => row.kind === "divider" && row.divider.id === "d2"))

  // Legacy divider state survives normalization unchanged in meaning.
  const legacy = model.normalizeState({
    version: 0,
    scopes: { local: [{ id: "legacy", anchorSessionId: "s1", position: "before", label: " Legacy ", createdAt: 1, extra: "ignored" }] },
  })
  assert.equal(legacy.version, 1)
  assert.deepEqual(model.listDividers(legacy, "local").map((d) => [d.id, d.label]), [["legacy", " Legacy "]])

  // Corrupt stored state is repaired.
  assert.deepEqual(model.normalizeState({ scopes: { bad: "x" } }), { version: 1, scopes: {} })
  console.log("model tests passed")
}

// GUI plugin harness test
//
// The mock host is strict. Every `ui.*` props object, spec object, service member and enum value
// goes through tests/contract.mjs, which accepts only what the targeted OpenCode release declares.
// A permissive mock is how `onContextMenu` on `ui.row` passed here while Desktop ignored it.
async function runGuiHarness() {
  const file = fileURLToPath(new URL("../gui/init.js", import.meta.url))
  const code = readFileSync(file, "utf8")
  const contract = loadContract()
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
    // A child session. The section lists root sessions only, so a divider beside it could never show.
    { id: "s3", serverId: "local", directory: "/a", title: "Child session", updated: 300, parentId: "s1" },
  ]
  let routed = sessions[0]
  const sessionsChanged = sig()
  const routedChanged = sig()
  const storeChanged = sig()

  // Names the plugin's call site in a contract violation, such as `gui/init.js:251`.
  function site() {
    const frame = new Error().stack.split("\n").find((line) => line.includes("/gui/init.js:"))
    const at = frame && /init\.js:(\d+:\d+)/.exec(frame)
    return at ? `gui/init.js:${at[1]}` : "gui/init.js"
  }
  // Host menus the plugin adds items to, and the allowlist kind that validates each.
  const MENU_ITEM_SPECS = { "session.row": "menuItemSessionRow" }

  function createContext() {
    const commands = []
    const slots = []
    const menuItems = []
    const services = (name) => {
      if (name === "Sessions") {
        return {
          Get(sessionId, server) {
            const list = server ? sessions.filter((s) => s.serverId === server) : sessions
            return list.find((s) => s.id === sessionId) || null
          },
          List(options) {
            if (options) contract.spec("sessionList", options, site())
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
            contract.spec("menuOpen", spec, site())
            for (const item of spec.items || []) contract.spec("menuEntry", item, site())
            opened.push(spec)
            return menuPicks.length ? menuPicks.shift() : null
          },
        }
      }
      if (name === "Dialog") {
        return {
          async PromptAsync(spec) { contract.spec("dialogPrompt", spec, site()); dialogLines.push(spec); return promptAnswers.length ? promptAnswers.shift() : null },
          async ConfirmAsync(spec) { contract.spec("dialogConfirm", spec, site()); dialogLines.push(spec); return confirmAnswers.length ? confirmAnswers.shift() : false },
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
      if (name === "Tabs") return { Open: (spec) => { contract.spec("tabOpen", spec, site()); opened.push(spec); return "tab_1" } }
      if (name === "Servers") return { Current: () => "local" }
      if (name === "System") {
        let next = 0
        return { Now: () => 1000 + version, RandomId: () => `id-${++next}` }
      }
      throw new Error(`missing service ${name}`)
    }
    const base = {
      id: "opencode-sidebar-dividers",
      contract: "1.22",
      CreateSignal() {
        let v = 0
        const s = sig()
        return { ...s, Version: () => v, Fire(...args) { v++; s.Fire(...args) } }
      },
      GetService(name) {
        return contract.service(name, services(name), site())
      },
      AddSlot(spec) {
        contract.spec("slot", spec, site())
        slots.push(spec)
        return { Withdraw() {} }
      },
      AddCommand(spec) {
        contract.spec("command", spec, site())
        if (spec.slash) contract.spec("slash", spec.slash, site())
        commands.push(spec)
        return { Withdraw() {} }
      },
      AddMenuItem(spec) {
        // Each host menu has its own spec interface; one the allowlist does not know fails closed.
        contract.spec(MENU_ITEM_SPECS[spec.menu], spec, site())
        menuItems.push(spec)
        return { Withdraw() {} }
      },
    }
    return { ctx: contract.context(base, "gui/init.js"), commands, slots, menuItems }
  }

  const ui = new Proxy(
    {},
    {
      get(_target, name) {
        if (typeof name !== "string") return undefined
        if (name === "hex") return (color) => color
        if (name === "each") return (items, key, version, build) => items.map((item, i) => build(item, i))
        return (first, ...args) => {
          const where = site()
          // `ui.text(content, props, ...args)` takes its props second; every other node first.
          if (name === "text") {
            const props = args.length ? args[0] : {}
            contract.ui("text", props, where)
            return { type: "text", content: first, props: props || {}, args: args.slice(1) }
          }
          const props = first && typeof first === "object" && !Array.isArray(first) ? first : {}
          contract.ui(name, props, where)
          const children = Array.isArray(args[args.length - 1]) ? args[args.length - 1] : Array.isArray(first) ? first : []
          return { type: name, props, children }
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

  const { ctx, commands, slots, menuItems } = createContext()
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
  // The session, divider and gap rows, by key prefix. Each is a frame laid out as a row.
  function rows(tree, prefix) {
    const found = find(tree, "frame").filter((node) => String(node.props.key || "").startsWith(prefix))
    assert.ok(found.length > 0, `no ${prefix} rows rendered`)
    for (const node of find(tree, "frame")) {
      assert.equal(node.props.direction, "row", `${node.props.key}: a frame stacks as a column unless its direction is "row"`)
    }
    return found
  }
  // `ui.row` takes no `onContextMenu`, so nothing rendered as a plain row may rely on it.
  function assertRowsHaveNoContextMenu(tree) {
    for (const node of find(tree, "row")) {
      assert.equal(node.props.onContextMenu, undefined, `${node.props.key}: Desktop ignores onContextMenu on ui.row`)
    }
  }
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

  // Regression. The contract declares `onContextMenu` on `UiFrameProps` (since 1.15), not on
  // `UiBoxProps`. The first version of this plugin put it on `ui.row`, where the host logs a
  // warning and drops it, so no right-click menu could ever open.
  assert.throws(() => ui.row({ key: "x", onContextMenu() {} }, []), /UiBoxProps has no "onContextMenu"/)
  assert.throws(() => ui.row({ key: "x", direction: "row" }, []), /UiBoxProps has no "direction"/)
  assert.doesNotThrow(() => ui.frame({ direction: "row", key: "x", onContextMenu() {} }, []))
  assert.throws(() => ui.frame({ direction: "sideways" }, []), /ui\.frame\.direction must be one of "col", "row", "box", not "sideways"/)
  assert.throws(() => ui.row({ key: "x", onPress() {}, rol: "button" }, []), /UiBoxProps has no "rol"/)

  // Initial render has both sessions, three gaps and no dividers.
  let tree = render()
  let sessionRows = rows(tree, "sd-session-")
  assert.deepEqual(sessionRows.map((r) => r.props.key), ["sd-session-s2", "sd-session-s1"])
  assert.deepEqual(
    rows(tree, "sd-gap-").map((r) => r.props.key),
    ["sd-gap-top", "sd-gap-s2::s1", "sd-gap-s1::bottom"],
  )
  assert.equal(find(tree, "frame").filter((node) => String(node.props.key || "").startsWith("sd-divider-")).length, 0)
  for (const row of sessionRows) {
    assert.equal(typeof row.props.onPress, "function", `${row.props.key} opens the session`)
    assert.equal(typeof row.props.onContextMenu, "function", `${row.props.key} takes a right-click`)
  }
  for (const gap of rows(tree, "sd-gap-")) {
    assert.equal(typeof gap.props.onPress, "function", `${gap.props.key} takes a click`)
    assert.equal(typeof gap.props.onContextMenu, "function", `${gap.props.key} takes a right-click`)
  }
  assertRowsHaveNoContextMenu(tree)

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
  let dividerRows = rows(tree, "sd-divider-")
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
  const sessionRows2 = rows(tree, "sd-session-")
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
  const currentGaps = rows(tree, "sd-gap-")
  assert.equal(currentGaps.length, 3)
  menuPicks = ["insert"]
  currentGaps[2].props.onPress({ x: 7, y: 8 })
  await flush()
  assert.equal(persisted.scopes.local.length, 4)
  assert.equal(persisted.scopes.local[3].anchorSessionId, "s1")
  assert.equal(persisted.scopes.local[3].position, "after")
  // Right-clicking the top gap anchors before the first session.
  tree = render()
  const topGap = rows(tree, "sd-gap-").find((r) => r.props.key === "sd-gap-top")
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
  rows(tree, "sd-session-")[1].props.onPress({})
  assert.equal(opened.at(-1).sessionId, "s1")

  // Simulate an app restart: new window/context loads the persisted store and renders the same dividers.
  const second = createContext()
  const beforeVersion = version
  container.module.exports.__setup(second.ctx)
  const tree2 = second.slots[0].render(view, { server: "local", directory: "/a" })
  assert.equal(rows(tree2, "sd-divider-").length, 5)
  assertRowsHaveNoContextMenu(tree2)
  assert.ok(version >= beforeVersion)

  // Divider context menu remove with confirmation.
  tree = render()
  dividerRows = rows(tree, "sd-divider-")
  menuPicks = ["remove"]
  confirmAnswers = [true]
  dividerRows[0].props.onContextMenu({ x: 3, y: 4 })
  await flush()
  await flush()
  assert.equal(persisted.scopes.local.length, 4)

  // The host's own session rows (sidebar, tab strip, Home, header). The contract's `session.row`
  // menu lets a divider be inserted from the row it will sit beside.
  const rowItems = menuItems.filter((item) => item.menu === "session.row")
  assert.deepEqual(
    rowItems.map((item) => [item.id, item.order]),
    [
      ["row-insert-before", 900],
      ["row-insert-after", 901],
      ["row-insert-labeled-before", 902],
      ["row-insert-labeled-after", 903],
    ],
  )
  const rowItem = (id) => rowItems.find((item) => item.id === id)
  // Offered on the rows the section lists, not on child sessions. An id the app does not hold
  // is left to the user.
  for (const item of rowItems) {
    assert.equal(item.when("s1"), true, `${item.id}: root session`)
    assert.equal(item.when("s3"), false, `${item.id}: child session`)
    assert.equal(item.when("not-loaded"), true, `${item.id}: unknown session`)
  }
  let before = persisted.scopes.local.length
  rowItem("row-insert-after").run("s2")
  await flush()
  assert.deepEqual(
    [persisted.scopes.local.length, persisted.scopes.local.at(-1).anchorSessionId, persisted.scopes.local.at(-1).position, persisted.scopes.local.at(-1).label],
    [before + 1, "s2", "after", ""],
  )
  // The labeled variants prompt first, and a cancelled prompt inserts nothing.
  before = persisted.scopes.local.length
  promptAnswers = [null]
  rowItem("row-insert-labeled-before").run("s1")
  await flush()
  await flush()
  assert.equal(persisted.scopes.local.length, before)
  promptAnswers = ["From the row"]
  rowItem("row-insert-labeled-before").run("s1")
  await flush()
  await flush()
  assert.deepEqual(
    [persisted.scopes.local.at(-1).anchorSessionId, persisted.scopes.local.at(-1).position, persisted.scopes.local.at(-1).label],
    ["s1", "before", "From the row"],
  )
  // A session the app does not hold yet still gets its divider, in the scope of the window's
  // server. Until the app lists it, the divider shows as unanchored rather than being lost.
  rowItem("row-insert-before").run("not-loaded")
  await flush()
  assert.deepEqual([persisted.scopes.local.at(-1).anchorSessionId, persisted.scopes.local.at(-1).position], ["not-loaded", "before"])
  tree = render()
  assert.ok(find(tree, "text").some((node) => node.content === "Unanchored"))

  assert.ok(logs.some((line) => line.includes("[sidebar-dividers] loaded")))
  console.log(`gui harness tests passed (${contract.label})`)
}

await runGuiHarness()
