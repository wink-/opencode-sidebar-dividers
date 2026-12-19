# Log

## 2026-12-19

- Refreshed the contract allowlist at OpenCode 2.6.5: `tests/contracts/opencode-plugin-contract.v2.6.5.json`
  is regenerated with the repository's own extractor from the `v2.6.5` declarations and replaces the 2.6.4 file.
  2.6.5 still declares GUI contract 1.22 and its declarations differ from 2.6.4 by one doc-comment line, so all six
  allowlists are identical, only the recorded ref and SHA-256 change, and `contract` in `gui/plugin.toml` stays
  1.22. CI now downloads the v2.6.5 declarations for the GUI typecheck. Details in the status document.
- Added `.github/workflows/ci.yml` (Node 24, `npm test`, real v2.6.4 `opencode.d.ts` download, temporary
  TypeScript 5.7.3, GUI typecheck) with `contents: read` permission. The first PR #3 run passed:
  https://github.com/wink-/opencode-sidebar-dividers/actions/runs/50436515566 (7 s). The declarations are
  not committed; the contract allowlist is unchanged.
- Verified the plugin against OpenCode 2.6.4 / GUI contract 1.22 for issue #1: `npm test` passes
  all four suites against the committed 1.22 allowlist, and
  `node tests/typecheck-gui.mjs --dts <v2.6.4 opencode.d.ts>` reports 0 errors. The contract guard and
  generated allowlist were not edited or loosened.
- Documented the complement-vs-supersede decision in the README: native 2.6.4 sections, grouping,
  folding, pins, and Hide stay authoritative; the plugin adds a separate `sidebar.section` and
  `session.row` insert items, with dividers keyed by session id in its own store. The pre-2.6.4
  manual-groups→sections migration therefore leaves divider state untouched.
- Added model coverage for hidden/unhidden anchor behavior (unanchored state retained and re-anchored)
  and for legacy divider state surviving normalization. Recorded the Desktop visual matrix as not
  verified headlessly, with manual steps in `docs/status.md`.
- Did not update the streetcats server's installed plugin, change live sessions/config, or modify
  anomalyco upstream.

## 2026-12-18

- Released 0.1.1 (`da5e874` on `main`, fast-forwarded from `fix/gui-context-menu`) and moved the streetcats server to it with `opencode plugin update github:wink-/opencode-sidebar-dividers`; `opencode plugin list` shows `da5e874`.
- The Windows step assumed `dist/opencode-sidebar-dividers-gui.zip` was already on the Desktop machine, and `Expand-Archive` failed there. Replaced it with a download of the three GUI files from the public GitHub repository, pinned to `da5e874` and checked by SHA-256; the URLs were verified to serve the released bytes.
- OpenCode 2.6.4 was released (GUI plugin contract 1.22). Checked it against the plugin: the scripts type-check against the 1.22 declarations, the manifest is valid against the new schema, `UiBoxProps` still has no `onContextMenu`, and Desktop still loads package GUI plugins from its own local server only.
- Added *Insert divider before / after* and the labeled variants to the host's own session rows through the new `session.row` menu, and retargeted the GUI part to contract 1.22 (OpenCode Desktop 2.6.4 or later) as 0.1.2.
- Updated `tests/tools/extract-contract.mjs` for the 1.22 declaration shapes: type parameters with defaults, `extends`, and a member typed with a constrained type parameter. The last one had silently dropped the guard's `SlotSpec.at` check on the new allowlist until the contract test caught it. Regenerated the allowlist from the v2.6.4 declarations.
- Tagged 0.1.2 as `v0.1.2`. The Windows install step now pins the download to that tag and checks the new hashes.
- Moved the streetcats server to 0.1.2 (`c281771`) with `opencode plugin update github:wink-/opencode-sidebar-dividers`; `opencode plugin list` shows `c281771`. Commits after `v0.1.2` on `main` are documentation only.

## 2026-12-17

- Initialized repository on branch `feature/session-dividers`.
- Researched OpenCode v2.6.3 plugin docs, `@opencode/plugin@2.6.3` types/schema, and desktop/web plugin-host source.
- Verified via source and headless browser that OpenCode Web v2.6.3 loads only built-in `<plugin>.psbcpack` GUI plugins and ignores external `./gui-experimental` packages.
- Implemented GUI Rune part (`gui/plugin.toml`, `gui/init.js`, `gui/model.js`) for native Desktop: `sidebar.section`, pointer right-click `Menu.OpenAsync`, dialogs, Store persistence, commands.
- Implemented TUI part (`tui.tsx`, `tui/model.ts`) for installed CLI: `sidebar.content` session/dividers list, right-click action dialog, palette/slash commands, durable TUI storage.
- Added `"plugins": ["/home/ubuntu/projects/experiments/opencode-session-dividers"]` to `/home/ubuntu/.config/opencode/opencode.jsonc`; left `cli.json` and herdr plugins untouched.
- Verified `opencode plugin list` and `/api/plugin` show `opencode-sidebar-dividers` active (`tui` + `gui`) alongside herdr; `/api/plugin/gui` returns the manifest descriptor; manifest validates against the contract 1.21 schema.
- Added and ran model/GUI-harness tests (`tests/test-gui.mjs`, `tests/test-tui-model.mjs`).
- Tested live TUI in tmux with a temporary session: sidebar rendered, palette commands inserted unlabeled/labeled dividers before/after, rename and remove persisted to the TUI JSON file, restart restored dividers. Cleaned up temporary session, tab entry, and test storage file.
- Wrote README and docs.
- Added GitHub install instructions and verified installation from `github:wink-/opencode-sidebar-dividers`.
- Renamed plugin/repo to `opencode-sidebar-dividers`; added explicit clickable/right-clickable `+` gap rows anywhere in the sidebar (top, between sessions, bottom) for GUI and TUI and expanded model/harness tests.
- Investigated why the section does not appear in the user's native Desktop, which is attached to the remote streetcats server. The nginx access log, the v2.6.3 Desktop source and the docs agree: Desktop loads package GUI plugins from its own local server only and never fetches `/api/plugin/gui` from a remote server.
- Type-checked `gui/*.js` against the v2.6.3 declarations and found `onContextMenu` on `ui.row`, where it is an unknown key that Desktop ignores. Fixed by rendering the session, divider and gap rows as `ui.frame({ direction: "row" })`; bumped the plugin to 0.1.1.
- Made the GUI harness contract-strict: `tests/contract.mjs` with an allowlist generated from the real declarations by `tests/tools/extract-contract.mjs`. Added `tests/test-contract.mjs`, `tests/test-package.mjs`, the optional `tests/typecheck-gui.mjs`, and `tools/stage-gui.mjs`; `npm test` runs the suite.
- Corrected the docs: GitHub installation and updating, the remote-server Desktop limitation, the local folder route with Windows steps, and the `onContextMenu` finding.
