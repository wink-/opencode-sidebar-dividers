---
type: Status
title: Status
description: Current implementation state and verification results.
tags: [status]
status: stable
---

# Status

## Current phase

Version 0.1.1, contract 1.21 (OpenCode 2.6.3). The TUI part works against the streetcats server. The GUI part is fixed and contract-checked, but has not yet been seen on a real Desktop.

## Completed

- Researched OpenCode v2.6.3 GUI plugin contract 1.21, TUI plugin API, npm SDK types/schema, and plugin-host source.
- Implemented the GUI part: `sidebar.section` session list/dividers, right-click context menus via `Menu.OpenAsync`, labeled insert/rename/remove dialogs, commands, `Store.Value` persistence.
- Implemented the TUI part: `sidebar.content` section, right-click action chooser, commands/slash, durable `context.storage.store` persistence.
- Verified the TUI part live through tmux with one temporary session (sidebar rendered; palette commands inserted unlabeled and labeled dividers; rename and remove persisted; a TUI restart restored the dividers), before the install moved to the GitHub package. The temporary session, its tab entry, and the test storage file were removed; the existing root sessions were left untouched.
- Published to GitHub (`wink-/opencode-sidebar-dividers`) and installed on the streetcats server as `github:wink-/opencode-sidebar-dividers`. `opencode plugin list` shows it alongside the two herdr entries; `cli.json` and the herdr plugins are unchanged.
- 0.1.1 fix: the GUI session, divider and gap rows are `ui.frame({ direction: "row" })`. `onContextMenu` is not a `UiBoxProps` field, so on `ui.row` the right-click menus could never open in Desktop.
- The tests are contract-strict. `tests/contract.mjs` checks every `ui.*` props object, spec object, service member and enum value against an allowlist generated from the v2.6.3 declarations (`tests/contracts/opencode-plugin-contract.v2.6.3.json`). `tests/test-package.mjs` checks the package layout and `plugin.toml`; `tests/test-contract.mjs` tests the guard and its extractor. `npm test` runs the four test files.
- Determined how Desktop loads GUI plugins, from the v2.6.3 source and this server's nginx access log: package GUI plugins come from Desktop's own local server only, and a window on a remote server never fetches them. See [Notes](notes.md).
- `tools/stage-gui.mjs` (`npm run stage:gui`) writes a copy-ready GUI folder and zip under `dist/`.
- Released 0.1.1: `main` at `da5e874`, with `fix/gui-context-menu` fast-forwarded into it. The streetcats server was moved to it with `opencode plugin update github:wink-/opencode-sidebar-dividers`.

## Verified (2026-12-17)

- `npm test`: the contract, package, GUI model and harness, and TUI model tests pass. Against the previous `gui/init.js`, the GUI harness fails with `gui/init.js: UiBoxProps has no "onContextMenu"`.
- `node tests/typecheck-gui.mjs` against the v2.6.3 `opencode.d.ts` with TypeScript 5.7.3: 0 errors. The previous `gui/init.js` reports 6 errors, three of them `TS2769` at the `ui.row({ onContextMenu })` calls.
- `gui/plugin.toml` validates against the v2.6.3 `plugin.schema.json`. The same validator rejects an unknown key, an invalid id, and an invalid store scope.
- The staged zip `dist/opencode-sidebar-dividers-gui.zip` has three entries identical to `gui/` and rebuilds byte for byte.

## Verified (2026-12-18)

- Streetcats server, after `opencode plugin update github:wink-/opencode-sidebar-dividers`: `opencode plugin list` shows `opencode-sidebar-dividers da5e874 github:wink-/opencode-sidebar-dividers`. The update did not change `opencode.jsonc`.
- The installed package's six files are identical to `main` at `da5e874`, the server loaded the new GUI manifest without warnings, `/api/plugin` reports the plugin `active`, and `/api/plugin/gui` returns a descriptor in the new install directory.

## Not verifiable here

- Native OpenCode Desktop rendering: the Desktop binary is not installed on this host. Not yet seen on a real Desktop: the `sidebar.section` visuals, whether the `ui.frame({ direction: "row" })` rows look like `ui.row` rows, the `Menu.OpenAsync` menus, the enable prompt, and whether a locally installed GUI part lists a remote server's sessions.
- TUI mouse right-click delivery via synthetic tmux input (implemented with documented OpenTUI `onMouseDown` + `MouseButton.RIGHT === 2`; palette and keyboard behavior verified).
- The browser UI cannot load external GUI plugins in v2.6.3.

## Next options

- On a Windows Desktop, copy `gui/` to `%APPDATA%\rune-opencode\plugins\opencode-sidebar-dividers\` ([Setup](setup.md#desktop-gui-on-a-remote-server-windows)), then check `opencode-desktop --plugin-index`, the plugin console, and the section's look and menus.
- Optional: a keyboard path to the divider menu (`UiFrameProps` has `keys`, `onKey`, and `focusable`).
- Optional: share one storage backend (server plugin RPC) between GUI and TUI if cross-client sync is wanted.
