---
type: Status
title: Status
description: Current implementation state and verification results.
tags: [status]
status: stable
---

# Status

## Current phase

Version 0.1.2, contract 1.22 (OpenCode 2.6.4). The TUI part works against the streetcats server. The GUI part is contract-checked but has not yet been seen on a real Desktop, and it is not yet installed on the user's Desktop.

## Completed

- Researched the OpenCode GUI plugin contract (1.21 for 2.6.3, 1.22 for 2.6.4), the TUI plugin API, the npm SDK types/schema, and the plugin-host source.
- Implemented the GUI part: `sidebar.section` session list/dividers, right-click context menus via `Menu.OpenAsync`, labeled insert/rename/remove dialogs, commands, `Store.Value` persistence.
- Implemented the TUI part: `sidebar.content` section, right-click action chooser, commands/slash, durable `context.storage.store` persistence.
- Verified the TUI part live through tmux with one temporary session (sidebar rendered; palette commands inserted unlabeled and labeled dividers; rename and remove persisted; a TUI restart restored the dividers), before the install moved to the GitHub package. The temporary session, its tab entry, and the test storage file were removed; the existing root sessions were left untouched.
- Published to GitHub (`wink-/opencode-sidebar-dividers`) and installed on the streetcats server as `github:wink-/opencode-sidebar-dividers`. `opencode plugin list` shows it alongside the two herdr entries; `cli.json` and the herdr plugins are unchanged.
- 0.1.1 fix: the GUI session, divider and gap rows are `ui.frame({ direction: "row" })`. `onContextMenu` is not a `UiBoxProps` field, so on `ui.row` the right-click menus could never open in Desktop.
- 0.1.2: the GUI part adds *Insert divider before / after* and the labeled variants to the host's own session rows through the `session.row` menu (contract 1.22, so OpenCode Desktop 2.6.4 or later). The items are hidden on child sessions. The dividers still render in the plugin's own section.
- The tests are contract-strict. `tests/contract.mjs` checks every `ui.*` props object, spec object, service member and enum value against an allowlist generated from the v2.6.4 declarations (`tests/contracts/opencode-plugin-contract.v2.6.4.json`). `tests/test-package.mjs` checks the package layout and `plugin.toml`; `tests/test-contract.mjs` tests the guard and its extractor. `npm test` runs the four test files.
- Determined how Desktop loads GUI plugins, from the v2.6.3 source, this server's nginx access log, and a re-check of the 2.6.4 source: package GUI plugins come from Desktop's own local server only, and a window on a remote server never fetches them. See [Notes](notes.md).
- `tools/stage-gui.mjs` (`npm run stage:gui`) writes a copy-ready GUI folder and zip under `dist/`.
- Released 0.1.1 (`da5e874` on `main`) and tagged 0.1.2 as `v0.1.2` (`c281771`). The Windows install step downloads the three GUI files from GitHub pinned to the tag and checks their SHA-256.
- The streetcats server was moved to 0.1.2 with `opencode plugin update github:wink-/opencode-sidebar-dividers`.

## Verified (2026-12-17)

- `npm test` against the 1.21 allowlist: the contract, package, GUI model and harness, and TUI model tests pass. Against the `gui/init.js` before 0.1.1, the GUI harness fails with `gui/init.js: UiBoxProps has no "onContextMenu"`.
- `node tests/typecheck-gui.mjs` against the v2.6.3 `opencode.d.ts` with TypeScript 5.7.3: 0 errors. That older `gui/init.js` reports 6 errors, three of them `TS2769` at the `ui.row({ onContextMenu })` calls.

## Verified (2026-12-18)

- 0.1.2 against OpenCode 2.6.4: `npm test` passes against the 1.22 allowlist; `typecheck-gui.mjs` against the v2.6.4 `opencode.d.ts` reports 0 errors; `gui/plugin.toml` (contract 1.22) validates against the v2.6.4 `plugin.schema.json`.
- The `session.row` items in the harness: insert after and before, a labeled insert, a cancelled prompt that inserts nothing, and a session the app does not hold. A mutant that offers the items on child sessions fails the test.
- The extractor, after its changes for the 1.22 declaration shapes, reproduces the committed 2.6.3 allowlist byte for byte.
- Streetcats server with 0.1.1, after `opencode plugin update github:wink-/opencode-sidebar-dividers`: `opencode plugin list` showed `da5e874`, the installed files were identical to `main` at that commit, the server loaded the GUI manifest without warnings, and the update did not change `opencode.jsonc`.
- Streetcats server (2.6.3) with 0.1.2: `opencode plugin list` shows `c281771`, the six installed files are identical to `main` at the `v0.1.2` commit, `/api/plugin` reports the plugin `active` with the TUI and GUI features, `/api/plugin/gui` returns a descriptor, and the server logged no warning for the plugin. So the 2.6.3 server accepts a manifest that targets contract 1.22.
- The tag-pinned download URLs of the install step (`…/v0.1.2/gui/<file>`) serve the three files with the documented SHA-256 values (verified from the server, unauthenticated).
- The staged zip for 0.1.2 has three entries identical to `gui/` (SHA-256 `92f37b578e9ec913a32b7c8cfd56f361c4a39c07678da2843d3ee1b34a084187`).

## Verified (2026-12-19)

- GitHub Actions CI (PR #3, run
  https://github.com/wink-/opencode-sidebar-dividers/actions/runs/50436515566): Node 24, `npm test` passed,
  the real v2.6.4 `opencode.d.ts` was downloaded from the release tag, TypeScript 5.7.3 was installed
  temporarily, and `npm run typecheck:gui` passed; the job completed successfully in 7 s. Workflow:
  [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), permissions `contents: read`.
- Against the real OpenCode **2.6.5** plugin declarations (contract 1.22, as in 2.6.4): the allowlist regenerated
  with `tests/tools/extract-contract.mjs`, `tests/contracts/opencode-plugin-contract.v2.6.5.json`, replaces the
  2.6.4 file and is identical to it in all six allowlists (context 13, ui 6, services 43, specs 10, interfaces 58,
  manifest 1); only the recorded ref and SHA-256 differ, and that SHA-256 is the one of the v2.6.5 declarations.
  Before the regeneration, the same extractor reproduced the committed 2.6.4 file byte for byte. The v2.6.5
  `opencode.d.ts` differs from the v2.6.4 one by one doc-comment line, and `plugin.schema.json` is byte-identical.
  `npm test` passes all four suites against the regenerated file, `node tests/typecheck-gui.mjs --dts <v2.6.5
  opencode.d.ts>` with TypeScript 5.7.3 reports **0 errors**, and `gui/plugin.toml` (contract 1.22) validates
  against the v2.6.5 `plugin.schema.json`. `contract` in `gui/plugin.toml` is unchanged.
- Against the real OpenCode **2.6.4** plugin declarations (`packages/desktop/plugins/opencode.d.ts`, contract 1.22):
  `npm test` passes all four suites (contract, package, GUI harness, TUI model), and
  `node tests/typecheck-gui.mjs --dts <v2.6.4 opencode.d.ts>` reports **0 errors**. The committed
  allowlist and `gui/plugin.toml` both target contract 1.22; no contract guard was loosened.
- The model keeps a divider whose anchor session is absent as **unanchored** (state retained), and a
  restored session re-anchors it. This is the data-model half of the Hide/unhide checklist; the host's
  actual Hide / "Hide all" presentation is not verified.
- Divider state is independent of native section/group state: it is keyed by session id in the plugin
  store, so the automatic pre-2.6.4 manual-groups→sections migration does not rewrite it. The visual
  result of that migration on Desktop is not verified.

## Not verifiable here

- Native OpenCode Desktop rendering: the Desktop binary is not installed on this host. Not yet seen on a real Desktop: the `sidebar.section` visuals, whether the `ui.frame({ direction: "row" })` rows look like `ui.row` rows, the `Menu.OpenAsync` menus, the enable prompt, and whether a locally installed GUI part lists a remote server's sessions.
- The `session.row` items on a real Desktop: whether they appear, where the `order` 900 to 903 range places them, and what `run(sessionId)` receives.
- The 2.6.4 sidebar matrix: Tabs vs Sidebar, Manual vs Recent, project grouping on/off, shared sections with folding and pins, Hide/unhide and "Hide all", and a pre-2.6.4 profile whose manual groups convert to sections. Manual steps:
  1. On Desktop 2.6.4 or later, install the GUI folder locally as in [Setup](setup.md#desktop-gui-on-a-remote-server-windows), restart, and enable the plugin.
  2. Switch Tabs ↔ Sidebar and Manual ↔ Recent; toggle project grouping. Confirm the **SIDEBAR DIVIDERS** section and divider rows render without overlapping native section headers, folded badges, or the pinned area.
  3. Hide a session with a divider, unhide it, and run **Hide all** on Recent. Confirm the divider is retained (shown under **Unanchored** while its session is absent) and re-anchors when the session returns.
  4. Start with a pre-2.6.4 profile containing manual groups; let Desktop convert them to sections and confirm existing dividers survive and still anchor to their sessions.
- OpenCode Web (WASM) does not load external GUI packages in v2.6.3 or v2.6.4; a Firefox/Safari Web render pass does not apply to this plugin.
- TUI mouse right-click delivery via synthetic tmux input (implemented with documented OpenTUI `onMouseDown` + `MouseButton.RIGHT === 2`; palette and keyboard behavior verified).

## Next options

- On a Windows Desktop (2.6.4 or later), run the download step in [Setup](setup.md#desktop-gui-on-a-remote-server-windows), restart Desktop, enable the plugin, then check `opencode-desktop --plugin-index`, the plugin console, the section, and the host session rows' right-click menu.
- Optional: a keyboard path to the divider menu (`UiFrameProps` has `keys`, `onKey`, and `focusable`).
- Optional: share one storage backend (server plugin RPC) between GUI and TUI if cross-client sync is wanted.
