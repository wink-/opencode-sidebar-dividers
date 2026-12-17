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
| GUI | `gui/plugin.toml` + `gui/init.js` (`./gui-experimental` export) | Native OpenCode Desktop Rune plugin host (contract 1.21), from Desktop's own local server or a local plugin folder, never from a remote server | `Store.Value("dividers")` in the app database |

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
  - `ui.frame({ direction: "row", ... }, ...)` with `onContextMenu`, plus `Menu.OpenAsync({ x, y, label, items })` for a right-click menu at pointer coordinates. `onContextMenu` is a `UiFrameProps` field, not a `UiBoxProps` one, so the session, divider and gap rows are frames laid out as rows (`contextRow` in `gui/init.js`).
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
- Native Desktop v2.6.3 loads package GUI plugins from its own local server only. A window attached to a remote server shows the section only when the GUI part is installed on the Desktop machine as a local folder (see [Setup](setup.md)).
- TUI has no host session-list slot and no native context-menu primitive; plugin rows approximate the context menu with a select dialog.

## Test tooling

The GUI half cannot run on this host, so its tests are strict where a mock would be permissive.

| File | Role |
| --- | --- |
| `tests/contract.mjs` | Guard the GUI harness routes every `ui.*` props object, spec object, service member and enum value through. An unknown key, or a `ui.*` constructor the allowlist does not cover, fails the test with the plugin's call site. |
| `tests/contracts/opencode-plugin-contract.v2.6.3.json` | The allowlist: member names and string-literal unions generated from the v2.6.3 `opencode.d.ts`, with its repository, ref and SHA-256. Not edited by hand. |
| `tests/tools/extract-contract.mjs` | Writes the allowlist from a release's declarations. |
| `tests/test-gui.mjs` | GUI model tests and the strict mock host (insert, rename, remove, restart persistence). |
| `tests/test-contract.mjs` | The guard and the extractor, on a miniature declaration file and on the committed allowlist. |
| `tests/test-package.mjs` | Package layout, `exports`, `files`, the GUI folder's contents, and `plugin.toml` against the release's schema rules. |
| `tests/typecheck-gui.mjs` | Optional: type-checks `gui/*.js` against the real declarations with TypeScript. |
| `tools/stage-gui.mjs` | Writes the copy-ready GUI folder and zip under `dist/`. |
