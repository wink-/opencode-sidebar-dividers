const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")
const model = require("./model")

module.exports = plugin.defineWindow((ctx) => {
  const Sessions = ctx.GetService("Sessions")
  const Store = ctx.GetService("Store")
  const Menu = ctx.GetService("Menu")
  const Dialog = ctx.GetService("Dialog")
  const Toast = ctx.GetService("Toast")
  const Tabs = ctx.GetService("Tabs")
  const System = ctx.GetService("System")
  const Servers = ctx.GetService("Servers")

  const dividers = Store.Value("dividers", model.defaultState())
  const refresh = ctx.CreateSignal()

  const rerender = () => refresh.Fire()
  Sessions.Changed.Connect(rerender)
  Sessions.RoutedChanged.Connect(rerender)
  dividers.Changed.Connect(rerender)

  const serverScope = (server) => model.scopeKey(server, "")

  function currentState() {
    return model.normalizeState(dividers.Get())
  }

  function save(next) {
    dividers.Set(next)
    rerender()
  }

  function newID() {
    try {
      return System.RandomId()
    } catch {
      return `div-${Date.now()}-${Math.floor(Math.random() * 1e6)}`
    }
  }

  function sessionsFor(server) {
    try {
      return Sessions.List(server ? { server } : undefined)
    } catch {
      return []
    }
  }

  function menuPoint(event, anchorKey) {
    if (event && typeof event.x === "number" && typeof event.y === "number") {
      return { x: event.x, y: event.y }
    }
    return { anchorKey }
  }

  function addDivider(scope, anchorSessionId, position, label) {
    const now = System.Now()
    const next = model.addDivider(currentState(), scope, {
      id: newID(),
      anchorSessionId,
      position,
      label: typeof label === "string" ? label : "",
      createdAt: now,
    })
    save(next)
  }

  function renameDivider(scope, divider) {
    task.spawn(async () => {
      const value = await Dialog.PromptAsync({
        title: "Rename divider",
        body: divider.label ? `Current label: ${divider.label}` : "Leave empty for an unlabeled divider.",
        initial: divider.label || "",
        placeholder: "Divider label (optional)",
        confirmLabel: "Save",
        cancelLabel: "Cancel",
      })
      if (value === null || value === undefined) return
      save(model.updateDivider(currentState(), scope, divider.id, { label: value }))
      Toast.Success("Divider updated", value.trim() || "Unlabeled divider")
    })
  }

  function removeDivider(scope, divider) {
    task.spawn(async () => {
      const confirmed = await Dialog.ConfirmAsync({
        title: "Remove divider?",
        body: divider.label ? `Remove the divider "${divider.label}"?` : "Remove this unlabeled divider?",
        confirmLabel: "Remove",
        cancelLabel: "Cancel",
        destructive: true,
      })
      if (!confirmed) return
      save(model.removeDivider(currentState(), scope, divider.id))
      Toast.Success("Divider removed")
    })
  }

  function openDividerMenu(scope, divider, event) {
    task.spawn(async () => {
      const picked = await Menu.OpenAsync({
        ...menuPoint(event, `sd-divider-${divider.id}`),
        label: divider.label ? `Divider: ${divider.label}` : "Divider",
        items: [
          { id: "rename", title: "Rename divider…" },
          { kind: "separator" },
          { id: "remove", title: "Remove divider", danger: true },
        ],
      })
      if (picked === "rename") renameDivider(scope, divider)
      else if (picked === "remove") removeDivider(scope, divider)
    })
  }

  function promptLabeledDivider(scope, session, position) {
    task.spawn(async () => {
      const verb = position === "before" ? "before" : "after"
      const value = await Dialog.PromptAsync({
        title: `Insert divider ${verb} session`,
        body: session.title || "Untitled session",
        placeholder: "Divider label (optional)",
        confirmLabel: "Insert",
        cancelLabel: "Cancel",
      })
      if (value === null || value === undefined) return
      addDivider(scope, session.id, position, value)
      Toast.Success("Divider inserted", value.trim() || `Unlabeled divider ${verb} this session`)
    })
  }

  function openSessionMenu(scope, session, event) {
    task.spawn(async () => {
      const picked = await Menu.OpenAsync({
        ...menuPoint(event, `sd-session-${session.id}`),
        label: `Divider actions for ${session.title || "Untitled session"}`,
        items: [
          { id: "insert-before", title: "Insert divider before" },
          { id: "insert-after", title: "Insert divider after" },
          { kind: "separator" },
          { id: "labeled-before", title: "Insert labeled divider before…" },
          { id: "labeled-after", title: "Insert labeled divider after…" },
        ],
      })
      if (!picked) return
      if (picked === "insert-before") {
        addDivider(scope, session.id, "before", "")
        Toast.Success("Divider inserted", "Before " + (session.title || "session"))
      } else if (picked === "insert-after") {
        addDivider(scope, session.id, "after", "")
        Toast.Success("Divider inserted", "After " + (session.title || "session"))
      } else if (picked === "labeled-before") {
        promptLabeledDivider(scope, session, "before")
      } else if (picked === "labeled-after") {
        promptLabeledDivider(scope, session, "after")
      }
    })
  }

  function openGapMenu(scope, gap, event) {
    task.spawn(async () => {
      const anchor = gap.position === "before" ? gap.after : gap.before
      if (!anchor) return
      const picked = await Menu.OpenAsync({
        ...menuPoint(event, `sd-gap-${gap.key}`),
        label: "Insert divider in this gap",
        items: [
          { id: "insert", title: "Insert divider here" },
          { id: "labeled", title: "Insert labeled divider here…" },
        ],
      })
      if (picked === "insert") {
        addDivider(scope, anchor.id, gap.position, "")
        Toast.Success("Divider inserted")
      } else if (picked === "labeled") {
        promptLabeledDivider(scope, anchor, gap.position)
      }
    })
  }

  function openAddMenu(scope, sessions, event) {
    task.spawn(async () => {
      const first = sessions[0]
      const last = sessions[sessions.length - 1]
      /** @type {MenuEntry[]} */
      const items = []
      if (first) items.push({ id: "top", title: "Insert divider at top" })
      if (last) items.push({ id: "end", title: "Insert divider at end" })
      if (first) items.push({ kind: "separator" })
      if (first) items.push({ id: "labeled-top", title: "Insert labeled divider at top…" })
      if (last) items.push({ id: "labeled-end", title: "Insert labeled divider at end…" })
      if (!first) items.push({ id: "unanchored", title: "Insert unanchored divider" })
      const picked = await Menu.OpenAsync({
        ...menuPoint(event, "sd-add-btn"),
        label: "Insert a session divider",
        items,
      })
      if (!picked) return
      if (picked === "top" && first) {
        addDivider(scope, first.id, "before", "")
      } else if (picked === "end" && last) {
        addDivider(scope, last.id, "after", "")
      } else if (picked === "labeled-top" && first) {
        promptLabeledDivider(scope, first, "before")
      } else if (picked === "labeled-end" && last) {
        promptLabeledDivider(scope, last, "after")
      } else if (picked === "unanchored") {
        addDivider(scope, "", "before", "")
      }
      if (picked !== "labeled-top" && picked !== "labeled-end") {
        Toast.Success("Divider inserted")
      }
    })
  }

  function openSession(session) {
    try {
      Tabs.Open({ sessionId: session.id, server: session.serverId, focus: true })
    } catch (error) {
      const err = /** @type {any} */ (error)
      Toast.Info("Could not open session", String(err && err.message ? err.message : err))
    }
  }

  // A row that takes a right-click. `onContextMenu` is declared on `UiFrameProps` only
  // (contract 1.15+), not on `UiBoxProps`: on `ui.row` the host logs a warning and ignores it,
  // so the menu would never open. These rows are therefore frames laid out as a row; without
  // `border` a frame reserves no border room.
  function contextRow(props, children) {
    return ui.frame({ direction: "row", ...props }, children)
  }

  function dividerRow(view, scope, divider) {
    const label = divider.label || ""
    const children = [ui.box({ h: 1, grow: 1, fill: "border-base", opacity: 0.9 })]
    if (label) {
      children.push(
        ui.text(label, {
          size: 11,
          weight: "semibold",
          color: "text-weak",
          truncate: true,
          maxW: 170,
          textAlign: "center",
        }),
      )
      children.push(ui.box({ h: 1, grow: 1, fill: "border-base", opacity: 0.9 }))
    }
    return contextRow(
      {
        key: `sd-divider-${divider.id}`,
        w: "full",
        align: "center",
        gap: 6,
        px: 10,
        py: 5,
        radius: 6,
        hover: "surface-hover",
        role: "listitem",
        label: label ? `Divider ${label}` : "Divider",
        help: "Right-click to rename or remove",
        onContextMenu: view.Handler((event) => openDividerMenu(scope, divider, event)),
      },
      children,
    )
  }

  function sessionRow(view, scope, session, routedId) {
    const selected = routedId === session.id
    return contextRow(
      {
        key: `sd-session-${session.id}`,
        w: "full",
        align: "center",
        gap: 8,
        px: 10,
        py: 5,
        radius: 6,
        hover: "surface-hover",
        press: "surface-press",
        selected,
        role: "button",
        cursor: "pointer",
        label: session.title || "Untitled session",
        help: "Right-click to insert a divider",
        onPress: view.Handler(() => openSession(session)),
        onContextMenu: view.Handler((event) => openSessionMenu(scope, session, event)),
      },
      [
        ui.text(session.title || "Untitled session", {
          size: 13,
          color: selected ? "text-strong" : "text-base",
          weight: selected ? "medium" : "regular",
          truncate: true,
          grow: 1,
        }),
      ],
    )
  }

  function gapRow(view, scope, gap) {
    return contextRow(
      {
        key: `sd-gap-${gap.key}`,
        w: "full",
        h: 10,
        px: 10,
        gap: 6,
        align: "center",
        radius: 6,
        hover: "surface-hover",
        press: "surface-press",
        role: "button",
        cursor: "pointer",
        label: "Insert divider here",
        help: "Click or right-click to insert a divider here",
        onPress: view.Handler((event) => openGapMenu(scope, gap, event)),
        onContextMenu: view.Handler((event) => openGapMenu(scope, gap, event)),
      },
      [
        ui.box({ h: 1, grow: 1, fill: "border-base", opacity: 0.55 }),
        ui.text("+", { size: 11, color: "text-faint", noWrap: true }),
        ui.box({ h: 1, grow: 1, fill: "border-base", opacity: 0.55 }),
      ],
    )
  }

  function renderSection(view, props) {
    const server = props && props.server
    const scope = serverScope(server)
    const sessions = sessionsFor(server)
    const dividersForScope = model.listDividers(currentState(), scope)
    const layout = model.buildDisplayRows(sessions, dividersForScope)
    const routed = Sessions.Routed()
    const routedId = routed ? routed.id : undefined

    const header = ui.row(
      { key: "sd-header", w: "full", align: "center", gap: 6, px: 10, pt: 8, pb: 4 },
      [
        ui.text("SIDEBAR DIVIDERS", {
          size: 10,
          weight: "semibold",
          color: "text-faint",
          tracking: 0.6,
          grow: 1,
        }),
        ui.button({
          key: "sd-add-btn",
          text: "+",
          size: "small",
          variant: "ghost",
          help: "Insert a divider",
          onPress: view.Handler((event) => openAddMenu(scope, layout.sessions, event)),
        }),
      ],
    )

    const body = []
    for (const row of layout.rows) {
      if (row.kind === "gap") {
        body.push(gapRow(view, scope, row))
      } else if (row.kind === "divider") {
        body.push(dividerRow(view, scope, row.divider))
      } else {
        body.push(sessionRow(view, scope, row.session, routedId))
      }
    }

    if (layout.unanchored.length > 0) {
      body.push(
        ui.text("Unanchored", {
          key: "sd-unanchored-label",
          size: 10,
          weight: "semibold",
          color: "text-faint",
          px: 10,
          pt: 6,
          pb: 2,
        }),
      )
      for (const divider of layout.unanchored) body.push(dividerRow(view, scope, divider))
    }

    if (layout.sessions.length === 0 && layout.unanchored.length === 0) {
      body.push(
        ui.text("No sessions on this server yet.", {
          key: "sd-empty",
          size: 12,
          color: "text-weak",
          px: 10,
          py: 6,
        }),
      )
    } else if (layout.sessions.length > 0 && dividersForScope.length === 0) {
      body.push(
        ui.text("Click or right-click any session or + gap to insert a divider.", {
          key: "sd-hint",
          size: 11,
          color: "text-weaker",
          px: 10,
          pt: 3,
          pb: 6,
        }),
      )
    }

    return ui.col({ key: "sd-root", w: "full", gap: 1 }, [
      header,
      ui.col({ key: "sd-list", w: "full", gap: 0, maxH: 420, scrollY: true }, body),
    ])
  }

  ctx.AddSlot({
    id: "sidebar-dividers",
    at: "sidebar.section",
    order: 40,
    render: (view, props) => {
      const server = props && props.server ? props.server : ""
      const version = `${refresh.Version()}:${dividers.Version()}:${server}`
      return view.Memo(`sd-section-${server}`, version, () => renderSection(view, props))
    },
  })

  function insertBeside(session, position, label) {
    const scope = serverScope(session.serverId)
    addDivider(scope, session.id, position, label || "")
    Toast.Success("Divider inserted", `${position === "before" ? "Before" : "After"} ${session.title || "session"}`)
  }

  function insertForRouted(position, label) {
    const routed = Sessions.Routed()
    if (!routed) {
      Toast.Info("Sidebar dividers", "Open a session first to insert a divider beside it.")
      return
    }
    insertBeside(routed, position, label)
  }

  // The host's own session rows (sidebar, tab strip, Home, and header). Contract 1.22 adds a
  // `session.row` menu, so a divider can be inserted from the row it will sit beside. The
  // dividers themselves still render only in this plugin's section: there is no slot between
  // the host's rows.
  function sessionById(sessionId) {
    const direct = Sessions.Get(sessionId)
    if (direct) return direct
    try {
      return Sessions.List({ server: "*" }).find((session) => session.id === sessionId) || null
    } catch {
      return null
    }
  }

  // Only rows the section lists (root sessions) get the items. An id the app does not hold is
  // left to the user.
  function isRootRow(sessionId) {
    const session = sessionById(sessionId)
    return !session || !session.parentId
  }

  function insertBesideRow(sessionId, position, label) {
    const session = sessionById(sessionId)
    // A session the app does not hold yet belongs to the server the window shows.
    insertBeside(session || { id: sessionId, serverId: Servers.Current() || "", title: "" }, position, label)
  }

  function promptLabeledRow(sessionId, position) {
    task.spawn(async () => {
      const session = sessionById(sessionId)
      const value = await Dialog.PromptAsync({
        title: `Insert divider ${position} session`,
        body: (session && session.title) || "Untitled session",
        placeholder: "Divider label (optional)",
        confirmLabel: "Insert",
        cancelLabel: "Cancel",
      })
      if (value === null || value === undefined) return
      insertBesideRow(sessionId, position, value)
    })
  }

  /** @type {[string, string, "before" | "after", boolean][]} */
  const ROW_ITEMS = [
    ["row-insert-before", "Insert divider before", "before", false],
    ["row-insert-after", "Insert divider after", "after", false],
    ["row-insert-labeled-before", "Insert labeled divider before…", "before", true],
    ["row-insert-labeled-after", "Insert labeled divider after…", "after", true],
  ]
  ROW_ITEMS.forEach(([id, title, position, labeled], index) => {
    ctx.AddMenuItem({
      menu: "session.row",
      id,
      title,
      // Ascending order. A high range is meant to keep these after the host's own items.
      order: 900 + index,
      when: isRootRow,
      run: (sessionId) => {
        if (labeled) promptLabeledRow(sessionId, position)
        else insertBesideRow(sessionId, position, "")
      },
    })
  })

  ctx.AddCommand({
    id: "insert-before",
    title: "Sidebar dividers: insert before current session",
    description: "Insert a divider before the session this window is showing",
    keywords: "divider separator session sidebar",
    group: "Session",
    section: "session",
    slash: { name: "divider-before" },
    run: () => insertForRouted("before", ""),
  })

  ctx.AddCommand({
    id: "insert-after",
    title: "Sidebar dividers: insert after current session",
    description: "Insert a divider after the session this window is showing",
    keywords: "divider separator session sidebar",
    group: "Session",
    section: "session",
    slash: { name: "divider-after" },
    run: () => insertForRouted("after", ""),
  })

  ctx.AddCommand({
    id: "insert-labeled-before",
    title: "Sidebar dividers: insert labeled divider before current session",
    description: "Insert a divider with an optional label before the current session",
    keywords: "divider separator label rename session sidebar",
    group: "Session",
    section: "session",
    run: async () => {
      const routed = Sessions.Routed()
      if (!routed) {
        Toast.Info("Sidebar dividers", "Open a session first to insert a divider beside it.")
        return
      }
      const value = await Dialog.PromptAsync({
        title: "Insert divider before session",
        body: routed.title || "Untitled session",
        placeholder: "Divider label (optional)",
        confirmLabel: "Insert",
        cancelLabel: "Cancel",
      })
      if (value === null || value === undefined) return
      insertForRouted("before", value)
    },
  })

  ctx.AddCommand({
    id: "insert-labeled-after",
    title: "Sidebar dividers: insert labeled divider after current session",
    description: "Insert a divider with an optional label after the current session",
    keywords: "divider separator label rename session sidebar",
    group: "Session",
    section: "session",
    run: async () => {
      const routed = Sessions.Routed()
      if (!routed) {
        Toast.Info("Sidebar dividers", "Open a session first to insert a divider beside it.")
        return
      }
      const value = await Dialog.PromptAsync({
        title: "Insert divider after session",
        body: routed.title || "Untitled session",
        placeholder: "Divider label (optional)",
        confirmLabel: "Insert",
        cancelLabel: "Cancel",
      })
      if (value === null || value === undefined) return
      insertForRouted("after", value)
    },
  })

  console.log("[sidebar-dividers] loaded", ctx.id, ctx.contract)
})
