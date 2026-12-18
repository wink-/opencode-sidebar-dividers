---
type: Notes
title: Notes
description: API findings, platform limits, and gotchas.
tags: [notes, opencode, rune, tui]
status: stable
---

# Notes

## Platform/API findings (OpenCode 2.6.3)

- GUI contract is 1.21. `packages/desktop/plugins/opencode.d.ts` and `plugin.schema.json` at tag `v2.6.3` are both generated from `crates/opencode-plugin-spec/contract.json`. A host runs a plugin with the same major version; a plugin that targets a newer minor version still loads, with one warning, and the newer APIs do not exist there.
- GUI contributions include `AddSlot` with `sidebar.section`, `sidebar.header`, `sidebar.footer`, `session.header`, `session.location.menu`, etc., and `AddMenuItem` menu names only: `session.panel`, `server.add`, `server.row`, `session.message`. **There is no menu hook for host sidebar/session-list rows.**
- **`onContextMenu` is declared on `UiFrameProps` (since 1.15), `UiListboxProps`, `UiOptionProps` and `UiFileTreeProps` only, not on `UiBoxProps`.** On `ui.row`, `ui.col` or `ui.box` it is an unknown key: Desktop logs one warning per key and ignores it, so a handler there never runs. `ui.frame` takes every `UiBoxProps` field and does declare `onContextMenu`; `direction: "row"` lays it out as a row, and without `border` it reserves no border room. An earlier note here said that `ui.*` boxes support it. That was wrong, and the permissive test mock hid it until the scripts were type-checked against the real declarations (TypeScript 5.7.3: `TS2769 No overload matches this call` at each `ui.row({ onContextMenu })`).
- `Menu.OpenAsync({ x, y, label, items })` opens a menu at window coordinates, and `UiEvent` carries `x` and `y`. A `MenuEntry` takes `kind: "item" | "group" | "separator"` and `danger`.
- The `sidebar.section` slot receives the `{ server, directory }` of the window's **active** server (`plugin_host/ui/slots.rs`: `context_slots` reads `active_context`), and `Sessions.List({ server })` reads any connected server. A GUI half that is loaded locally should therefore render for, and list the sessions of, a remote server. Not verified on a real Desktop.
- OpenCode Web is the Rune WASM build. In `packages/desktop/apps/desktop/src/plugin_host/runtime/sidecar.rs` the sidecar GUI module is a stub on `wasm32`; browser network inspection confirmed only `/plugins/<builtin>.psbcpack` files are fetched. External GUI packages from `opencode.jsonc` appear in `/api/plugin` with `features.gui`, but the web app never loads them.
- **Native Desktop loads package GUI plugins from its own local server only.** The same `sidecar.rs` is "strictly native-only and local-sidecar-only": discovery asks the app's own server for `GET /api/plugin?location[directory]=<home>` and `GET /api/plugin/gui?id=…`, then reads the folder from the local disk. For a remote server, `note_remote_gui_server` logs once per server (`rune.plugins.refused.remoteUnsupported`): "GUI plugins on remote servers are not supported; only local sidecar GUI plugins run in OpenCode Desktop." The docs agree: "The app loads plugins from the server it runs", and Settings › Extensions > Plugins lists them "when the app's own server is selected". The nginx access log on the streetcats server confirms it: the Desktop client fetched `/api/plugin` repeatedly and `/api/plugin/gui` never.
- Package discovery is scoped to the home directory (`require_home_dir()`), so only the Desktop machine's **global** `opencode.json(c)` counts for the package route.
- Local folder tiers are scanned from disk with no server involved (`plugin_host/runtime/sources.rs`: `folders()`): `opencode-desktop --plugin-dir <folder>` (Dev, runs without asking), `<config>/plugins-override/<id>/` (Override, replaces the built-in with the same id) and `<data>/plugins/<id>/` (User, shown as "Installed"; the first run asks; it can't take a built-in's id). `<data>` and `<config>` are `%APPDATA%\rune-opencode` on Windows and `~/Library/Application Support/rune-opencode` on macOS; Linux follows XDG.
- Trust is keyed to the files' SHA-256 (`plugin_host/runtime/trust.rs`): a changed file asks again. A local folder with the same id outranks a package (`runtime/sidecar/reconcile.rs`), and two packages with one id leave one refused as `pkg-conflict-…` (`runtime/sidecar/fetch.rs`).
- `GET /api/plugin/gui` requires `id` and takes `location[directory]`; without `id` the server answers 400 (`Missing key at ["id"]`). The descriptor holds only server-local paths (`directory`, `manifest`) and a `revision` hash.
- OpenCode's own log records failed responses only. nginx's access log (`/var/log/nginx/access.log`) shows what a client actually requested.
- `opencode plugin list` resolves a local directory's ID from `package.json` `name` when there is no server part. The GUI manifest ID was aligned to `opencode-sidebar-dividers` to avoid two IDs.
- A bare repository specifier (`github:owner/repo`) stays on the commit it installed. `opencode plugin check <target>` reports a newer commit and `opencode plugin update <target>` installs it; the target is the configured specifier, such as `github:wink-/opencode-sidebar-dividers`. The update leaves `opencode.jsonc` as it is and installs into a new directory under the cache; the previous one stays behind, no longer referenced.
- `opencode plugin check <target>` answered `Plugin is not configured: <target>` until a full `opencode plugin check` had run once, and has answered correctly since (the CLI raises that message whenever its selection comes back empty). Not investigated further; run the untargeted check first.
- TUI `context.storage.store(key)` writes to `<state>/<channel>/tui/plugin.<plugin-id>.<key>.json` (state dir `~/.local/state/opencode`, channel `latest` here). It prefixes the plugin id automatically.
- TUI `sidebar.content` receives `{ sessionID }`; it is in the session sidebar, not the home session list. The TUI data cache returned only the current location's root sessions.
- TUI default config has `mouse: true`; OpenTUI `MouseEvent.button === 2` is right-click (the host itself uses `MouseButton.RIGHT` checks).

## Rune Factory review

Cloned read-only `https://github.com/wink-/rune-factory` (HEAD `9c7da23`) and read `.agents/skills/rune-builder` references. It covers native Rust Rune apps, `rf` CLI, Rune Extras components, and verification, not OpenCode's JS GUI plugin host. No reusable context-menu hook for OpenCode plugin slots was found. Left repo untouched.

## Gotchas

- GUI and TUI use separate stores (app Store DB vs TUI JSON file).
- In the GUI half, renaming and removing a divider exist only in the divider row's right-click menu. There is no keyboard or touch path to it; `UiFrameProps` has `keys`, `onKey` and `focusable` if one is added.
- If a divider's anchor session is deleted/missing, it renders under **Unanchored** instead of disappearing.
- Rendering order is by session `updated` descending, root sessions only.
- Do not test with user sessions; create/delete only a temporary session if needed.
