/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui"
import { createMemo, For, Show } from "solid-js"
import * as model from "./tui/model"

const PLUGIN_ID = "opencode-sidebar-dividers"
const STORE_KEY = "dividers"

function isRightClick(event: { button?: number }) {
  return event && event.button === 2
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

export default Plugin.define({
  id: `${PLUGIN_ID}.tui`,
  setup(context) {
    const theme = context.theme
    let scope = "local"
    try {
      scope = context.location?.directory || context.data.location.default?.()?.directory || "local"
    } catch {}
    const [state, updateState] = context.storage.store(STORE_KEY, { initial: model.defaultState() })

    async function mutate(change: (current: unknown) => model.DividerState) {
      try {
        await updateState((draft) => {
          const next = change(model.normalizeState(JSON.parse(JSON.stringify(draft))))
          draft.version = next.version
          draft.scopes = next.scopes
        })
      } catch (error) {
        context.ui.toast.show({
          title: "Sidebar dividers",
          message: `Could not save dividers: ${errorText(error)}`,
          variant: "error",
        })
      }
    }

    function toast(message: string, variant: "info" | "success" | "error" = "info") {
      context.ui.toast.show({ title: "Sidebar dividers", message, variant })
    }

    function newID() {
      return `div-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    }

    function sessionTitle(sessionID: string) {
      const session = context.data.session.get(sessionID)
      return session?.title || "Untitled session"
    }

    async function insertDivider(sessionID: string, position: model.DividerPosition, label = "") {
      await mutate((current) =>
        model.addDivider(current, scope, {
          id: newID(),
          anchorSessionId: sessionID,
          position,
          label,
          createdAt: Date.now(),
        }),
      )
      const where = position === "before" ? "before" : "after"
      toast(`${label.trim() ? `"${label.trim()}" ` : "Divider "}inserted ${where} ${sessionTitle(sessionID)}`, "success")
    }

    async function promptAndInsert(sessionID: string, position: model.DividerPosition) {
      const where = position === "before" ? "before" : "after"
      const value = await context.ui.dialog.prompt({
        title: `Insert divider ${where} session`,
        description: sessionTitle(sessionID),
        placeholder: "Divider label (optional)",
      })
      if (value === undefined) return
      await insertDivider(sessionID, position, value)
    }

    async function renameDivider(divider: model.Divider) {
      const value = await context.ui.dialog.prompt({
        title: "Rename divider",
        description: divider.label ? `Current label: ${divider.label}` : "Leave empty for an unlabeled divider",
        value: divider.label || "",
        placeholder: "Divider label (optional)",
      })
      if (value === undefined) return
      await mutate((current) => model.updateDivider(current, scope, divider.id, { label: value }))
      toast(value.trim() || "Unlabeled divider", "success")
    }

    async function removeDivider(divider: model.Divider) {
      const confirmed = await context.ui.dialog.confirm({
        title: "Remove divider?",
        message: divider.label ? `Remove the divider "${divider.label}"?` : "Remove this unlabeled divider?",
        label: { confirm: "Remove", cancel: "Cancel" },
      })
      if (!confirmed) return
      await mutate((current) => model.removeDivider(current, scope, divider.id))
      toast("Divider removed", "success")
    }

    async function sessionActions(session: model.TuiSession) {
      const action = await context.ui.dialog.select({
        title: `Divider around "${session.title || "Untitled session"}"`,
        placeholder: "Choose an action",
        options: [
          { title: "Insert divider before", value: "before" },
          { title: "Insert divider after", value: "after" },
          { title: "Insert labeled divider before…", value: "labeled-before" },
          { title: "Insert labeled divider after…", value: "labeled-after" },
        ],
      })
      if (!action) return
      if (action === "before") await insertDivider(session.id, "before")
      else if (action === "after") await insertDivider(session.id, "after")
      else if (action === "labeled-before") await promptAndInsert(session.id, "before")
      else if (action === "labeled-after") await promptAndInsert(session.id, "after")
    }

    async function dividerActions(divider: model.Divider, open = true) {
      if (!open) return false
      const action = await context.ui.dialog.select({
        title: divider.label ? `Divider "${divider.label}"` : "Unlabeled divider",
        placeholder: "Choose an action",
        options: [
          { title: "Rename divider…", value: "rename" },
          { title: "Remove divider", value: "remove" },
        ],
      })
      if (action === "rename") await renameDivider(divider)
      else if (action === "remove") await removeDivider(divider)
      return true
    }

    async function addActions(sessions: model.TuiSession[]) {
      const first = sessions[0]
      const last = sessions[sessions.length - 1]
      const options: Array<{ title: string; value: string; description?: string }> = []
      if (first) options.push({ title: "Insert divider at top", value: "top", description: first.title || first.id })
      if (last) options.push({ title: "Insert divider at end", value: "end", description: last.title || last.id })
      if (first) options.push({ title: "Insert labeled divider at top…", value: "labeled-top" })
      if (last) options.push({ title: "Insert labeled divider at end…", value: "labeled-end" })
      if (!first) options.push({ title: "Insert unanchored divider", value: "unanchored" })
      const action = await context.ui.dialog.select({ title: "Insert a session divider", placeholder: "Choose where", options })
      if (!action) return
      if (action === "top" && first) await insertDivider(first.id, "before")
      else if (action === "end" && last) await insertDivider(last.id, "after")
      else if (action === "labeled-top" && first) await promptAndInsert(first.id, "before")
      else if (action === "labeled-end" && last) await promptAndInsert(last.id, "after")
      else if (action === "unanchored") {
        await mutate((current) =>
          model.addDivider(current, scope, {
            id: newID(),
            anchorSessionId: "",
            position: "before",
            label: "",
            createdAt: Date.now(),
          }),
        )
        toast("Unanchored divider inserted", "success")
      }
    }

    async function gapActions(gap: {
      anchorSessionId: string
      position: model.DividerPosition
      before: model.TuiSession | null
      after: model.TuiSession | null
    }) {
      const where = gap.after
        ? `Before "${gap.after.title || "Untitled session"}"`
        : gap.before
          ? `After "${gap.before.title || "Untitled session"}"`
          : "In this gap"
      const action = await context.ui.dialog.select({
        title: "Insert a divider here",
        description: where,
        placeholder: "Choose an action",
        options: [
          { title: "Insert divider here", value: "insert" },
          { title: "Insert labeled divider here…", value: "labeled" },
        ],
      })
      if (action === "insert") await insertDivider(gap.anchorSessionId, gap.position)
      else if (action === "labeled") await promptAndInsert(gap.anchorSessionId, gap.position)
    }

    function currentSessionID() {
      const route = context.ui.router.current()
      return route.type === "session" ? route.sessionID : undefined
    }

    async function currentDividerAction(kind: "before" | "after" | "labeled-before" | "labeled-after") {
      const sessionID = currentSessionID()
      if (!sessionID) {
        toast("Open a session first", "info")
        return
      }
      if (kind === "before" || kind === "after") await insertDivider(sessionID, kind)
      else await promptAndInsert(sessionID, kind === "labeled-before" ? "before" : "after")
    }

    async function pickDivider(title: string): Promise<model.Divider | undefined> {
      const dividers = model.listDividers(JSON.parse(JSON.stringify(state)), scope)
      if (dividers.length === 0) {
        toast("No dividers to choose from", "info")
        return
      }
      const sessions = context.data.session.list()
      const byId = new Map(sessions.map((session) => [session.id, session.title || "Untitled session"]))
      const value = await context.ui.dialog.select({
        title,
        placeholder: "Choose a divider",
        options: dividers.map((divider) => ({
          title: divider.label || "(unlabeled divider)",
          value: divider.id,
          description: `${divider.position === "before" ? "Before" : "After"} ${byId.get(divider.anchorSessionId) || "an unavailable session"}`,
        })),
      })
      if (!value) return
      return dividers.find((divider) => divider.id === value)
    }

    context.keymap.layer(() => ({
      mode: "global",
      priority: 10,
      commands: [
        {
          id: `${PLUGIN_ID}.insert-before`,
          title: "Sidebar dividers: insert before current session",
          description: "Insert a divider before the open session",
          group: "Session",
          palette: true,
          slash: { name: "divider-before" },
          run: () => currentDividerAction("before"),
        },
        {
          id: `${PLUGIN_ID}.insert-after`,
          title: "Sidebar dividers: insert after current session",
          description: "Insert a divider after the open session",
          group: "Session",
          palette: true,
          slash: { name: "divider-after" },
          run: () => currentDividerAction("after"),
        },
        {
          id: `${PLUGIN_ID}.insert-labeled-before`,
          title: "Sidebar dividers: insert labeled divider before current session",
          description: "Insert a labeled divider before the open session",
          group: "Session",
          palette: true,
          run: () => currentDividerAction("labeled-before"),
        },
        {
          id: `${PLUGIN_ID}.insert-labeled-after`,
          title: "Sidebar dividers: insert labeled divider after current session",
          description: "Insert a labeled divider after the open session",
          group: "Session",
          palette: true,
          run: () => currentDividerAction("labeled-after"),
        },
        {
          id: `${PLUGIN_ID}.rename`,
          title: "Sidebar dividers: rename a divider",
          description: "Pick a divider and change its label",
          group: "Session",
          palette: true,
          slash: { name: "divider-rename" },
          run: async () => {
            const divider = await pickDivider("Rename a divider")
            if (divider) await renameDivider(divider)
          },
        },
        {
          id: `${PLUGIN_ID}.remove`,
          title: "Sidebar dividers: remove a divider",
          description: "Pick a divider and remove it",
          group: "Session",
          palette: true,
          slash: { name: "divider-remove" },
          run: async () => {
            const divider = await pickDivider("Remove a divider")
            if (divider) await removeDivider(divider)
          },
        },
      ],
    }))

    function DividerSidebar(props: { sessionID: string }) {
      const sessions = createMemo(() => model.sortSessions(context.data.session.list()))
      const dividers = createMemo(() => model.listDividers(JSON.parse(JSON.stringify(state)), scope))
      const layout = createMemo(() => model.buildDisplayRows(sessions(), dividers()))
      const activeID = () => {
        const route = context.ui.router.current()
        return route.type === "session" ? route.sessionID : props.sessionID
      }

      return (
        <box flexDirection="column" marginTop={1} gap={0}>
          <box flexDirection="row" gap={1}>
            <text fg={theme.text.base}>
              <b>Sidebar Dividers</b>
            </text>
          </box>
          <Show
            when={layout().rows.length > 0}
            fallback={
              <box flexDirection="column">
                <text fg={theme.text.muted}>No sessions yet.</text>
                <box flexDirection="row" onMouseDown={() => void addActions([])}>
                  <text fg={theme.text.faint}>+ Add divider</text>
                </box>
              </box>
            }
          >
            <For each={layout().rows}>
              {(row) => {
                if (row.kind === "gap") {
                  return (
                    <box
                      flexDirection="row"
                      onMouseDown={(event) => {
                        if (isRightClick(event) || event.button === 0) void gapActions(row)
                      }}
                    >
                      <text fg={theme.text.faint}>  +</text>
                    </box>
                  )
                }
                if (row.kind === "divider") {
                  const divider = row.divider
                  return (
                    <box
                      flexDirection="row"
                      onMouseDown={(event) => {
                        if (isRightClick(event) || event.button === 0) void dividerActions(divider)
                      }}
                    >
                      <text fg={theme.text.muted}>
                        {divider.label ? `── ${divider.label} ──` : "──────────"}
                      </text>
                    </box>
                  )
                }
                const session = row.session
                return (
                  <box
                    flexDirection="row"
                    onMouseDown={(event) => {
                      if (isRightClick(event)) {
                        void sessionActions(session)
                      } else if (event.button === 0) {
                        context.ui.router.navigate({ type: "session", sessionID: session.id })
                      }
                    }}
                  >
                    <text fg={session.id === activeID() ? theme.text.base : theme.text.muted}>
                      {session.id === activeID() ? "▸ " : "  "}
                      {session.title || "Untitled session"}
                    </text>
                  </box>
                )
              }}
            </For>
          </Show>
          <Show when={layout().unanchored.length > 0}>
            <text fg={theme.text.faint}>Unanchored</text>
            <For each={layout().unanchored}>
              {(divider) => (
                <box
                  flexDirection="row"
                  onMouseDown={(event) => {
                    if (isRightClick(event) || event.button === 0) void dividerActions(divider)
                  }}
                >
                  <text fg={theme.text.muted}>
                    {divider.label ? `── ${divider.label} ──` : "──────────"}
                  </text>
                </box>
              )}
            </For>
          </Show>
          <text fg={theme.text.faint}>Click or right-click + gaps or rows</text>
        </box>
      )
    }

    context.ui.slot({
      append: "sidebar.content",
      render: (props) => <DividerSidebar sessionID={props.sessionID} />,
    })

    console.log("[sidebar-dividers] TUI loaded")
  },
})
