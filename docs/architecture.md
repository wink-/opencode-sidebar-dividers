---
type: Architecture
title: Architecture
description: Runtime parts, data model, storage, and extension points for the sidebar-dividers plugin.
tags: [architecture, opencode, rune, tui]
status: stable
---

# Architecture

## Package parts

| Part | Entry | Host | Persistence |
| --- | --- | --- | --- |
| TUI | `tui.tsx` (`./tui` export) | Installed OpenCode CLI TUI v2.6.3 | `context.storage.store("dividers")` → `~/.local/state/opencode/latest/tui/plugin.opencode-sidebar-dividers.tui.dividers.json` |
| GUI | `gui/plugin.toml` + `gui/init.js` (`./gui-experimental` export) | Native OpenCode Desktop Rune plugin host (contract 1.21) | `Store.Value("dividers")` in the app database |

`gui/model.js` and `tui/model.ts` hold the same pure model in the module format each host needs. Tests exercise both. The two halves do not share storage.

## Data model

```ts
type Divider = {
  id: string
  label: string                 // empty = unlabeled
  anchorSessionId: string       // session id, or "" for unanchored
  position: "before" | "after"
  createdAt: number
}

type DividerState = {
  version: 1
  scopes: Record<string, Divider[]> // GUI: server key; TUI: location directory
}
```

Sessions are sorted newest-updated first. Root sessions only (`!parentId` / `!parentID`). Dividers are placed immediately before/after their anchor session; dividers whose anchor disappears are shown under **Unanchored** rather than dropped. `buildDisplayRows` interpolates explicit gap rows at the top, between every session block, and at the bottom, so any sidebar gap can be targeted. Session data is never modified.

## Extension points used

- **GUI**
  - `ctx.AddSlot({ at: "sidebar.section" })` — custom sidebar section with a plugin-rendered session list and dividers.
  - `ui.row(..., { onContextMenu })` + `Menu.OpenAsync({ x, y, items })` — literal right-click context menu at pointer coordinates.
  - `Dialog.PromptAsync` / `Dialog.ConfirmAsync` — labeled insert, rename, remove confirmation.
  - `Store.Value` / `StoreValue.Changed` / `Sessions.Changed` / `Sessions.RoutedChanged` — persistence and reactive redraw.
  - `AddCommand` — palette/keybind/slash actions for the routed session.
- **TUI**
  - `context.ui.slot({ append: "sidebar.content" })` — plugin-rendered session list + dividers in the right sidebar.
  - OpenTUI `onMouseDown` (`event.button === 2`) on plugin rows → `context.ui.dialog.select` action chooser.
  - `context.keymap.layer` palette and slash commands.
  - `context.storage.store` durable JSON store.

## Unsupported / closest-approach boundaries

- The GUI API has no menu name or slot for host sidebar session rows, so right-click is on the plugin-rendered sidebar section, not host rows.
- OpenCode Web v2.6.3 (WASM) only loads built-in `plugins/*.psbcpack`; external GUI plugins load only in native Desktop.
- TUI has no host session-list slot and no native context-menu primitive; plugin rows approximate the context menu with a select dialog.
