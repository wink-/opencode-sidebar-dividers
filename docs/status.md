---
type: Status
title: Status
description: Current implementation state and verification results.
tags: [status]
status: stable
---

# Status

## Current phase

Implemented and installed (2026-12-17). Both parts are active in the server plugin inventory (`features: {tui: true, gui: true}`, state `active`).

## Completed

- Researched OpenCode v2.6.3 GUI plugin contract 1.21, TUI plugin API, npm SDK types/schema, and plugin-host source.
- Confirmed OpenCode Web (WASM) v2.6.3 ignores external GUI plugins; native Desktop is required for `./gui-experimental`.
- Implemented GUI part: `sidebar.section` session list/dividers, right-click context menu via `Menu.OpenAsync`, labeled insert/rename/remove dialogs, commands, `Store.Value` persistence.
- Implemented TUI part: `sidebar.content` section, right-click action chooser, commands/slash, durable `context.storage.store` persistence.
- Installed via global `opencode.jsonc` plugins array; `opencode plugin list` shows all three local entries (herdr preserved).
- Tests:
  - `node tests/test-gui.mjs` — model + mocked GUI host (right-click insert, labeled insert, rename, remove, open session, simulated restart persistence) pass.
  - `node tests/test-tui-model.mjs` — pass.
  - Live TUI via tmux: plugin loaded (`plugins=16`), sidebar renders sessions/dividers, palette commands inserted before/after/labeled, rename updated file, remove updated file, TUI restart retained divider, then test artifacts cleaned up.
  - GUI manifest validated against `@opencode/plugin@2.6.3` schema; server `/api/plugin/gui` returns valid descriptor.
  - User's existing 7 root sessions were left untouched; temporary test session deleted.
- Published package to GitHub (`wink-/opencode-sidebar-dividers`) for install via `opencode plugin add github:wink-/opencode-sidebar-dividers`.
- Renamed plugin/package to `opencode-sidebar-dividers` and added explicit `+` gap rows at top/between/bottom of the sidebar in both GUI and TUI, with gap tests.

## Not verifiable here

- Native OpenCode Desktop UI rendering of the GUI part (Desktop binary not installed on this host).
- TUI mouse right-click delivery via synthetic tmux input (implemented with documented OpenTUI `onMouseDown` + `MouseButton.RIGHT === 2`; palette/keyboard behavior verified).
- Browser UI cannot load external GUI plugin in v2.6.3.

## Next options

- If Desktop is installed/used, verify the `sidebar.section` visuals and `Menu.OpenAsync` coordinate menus there.
- Optional: share one storage backend (server plugin RPC) between GUI and TUI if cross-client sync is wanted.
