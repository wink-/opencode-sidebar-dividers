---
type: Notes
title: Notes
description: API findings, platform limits, and gotchas.
tags: [notes, opencode, rune, tui]
status: stable
---

# Notes

## Platform/API findings (OpenCode 2.6.3)

- GUI contract is 1.21 (see `@opencode/plugin@2.6.3/gui-experimental/plugin.schema.json` and `opencode.d.ts`).
- GUI contributions include `AddSlot` with `sidebar.section`, `sidebar.header`, `sidebar.footer`, `session.header`, `session.location.menu`, etc., and `AddMenuItem` menu names only: `session.panel`, `server.add`, `server.row`, `session.message`. **There is no menu hook for host sidebar/session-list rows.**
- `ui.*` boxes support `onContextMenu` with `{ x, y }` window coordinates since 1.15; `Menu.OpenAsync({ x, y, items })` opens a real pointer-positioned menu. This is used on plugin-rendered rows/gaps.
- OpenCode Web is the Rune WASM build. In `packages/desktop/apps/desktop/src/plugin_host/runtime/sidecar.rs` the sidecar GUI module is a stub on `wasm32`; browser network inspection confirmed only `/plugins/<builtin>.psbcpack` files are fetched. External GUI packages from `opencode.jsonc` appear in `/api/plugin` with `features.gui`, but the web app never loads them.
- `opencode plugin list` resolves a local directory's ID from `package.json` `name` when there is no server part. The GUI manifest ID was aligned to `opencode-sidebar-dividers` to avoid two IDs.
- TUI `context.storage.store(key)` writes to `<state>/<channel>/tui/plugin.<plugin-id>.<key>.json` (state dir `~/.local/state/opencode`, channel `latest` here). It prefixes the plugin id automatically.
- TUI `sidebar.content` receives `{ sessionID }`; it is in the session sidebar, not the home session list. The TUI data cache returned only the current location's root sessions.
- TUI default config has `mouse: true`; OpenTUI `MouseEvent.button === 2` is right-click (the host itself uses `MouseButton.RIGHT` checks).

## Rune Factory review

Cloned read-only `https://github.com/wink-/rune-factory` (HEAD `9c7da23`) and read `.agents/skills/rune-builder` references. It covers native Rust Rune apps, `rf` CLI, Rune Extras components, and verification, not OpenCode's JS GUI plugin host. No reusable context-menu hook for OpenCode plugin slots was found. Left repo untouched.

## Gotchas

- GUI and TUI use separate stores (app Store DB vs TUI JSON file).
- If a divider's anchor session is deleted/missing, it renders under **Unanchored** instead of disappearing.
- Rendering order is by session `updated` descending, root sessions only.
- Do not test with user sessions; create/delete only a temporary session if needed.
