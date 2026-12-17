# OpenCode Sidebar Dividers

Local OpenCode V2 plugin that inserts, labels, renames, and removes persistent divider rows in the sidebar/session list.

The plugin ships two parts:

- **TUI (`tui.tsx`)** — works in the installed OpenCode CLI TUI v2.6.3. Renders a "Sidebar Dividers" section in `sidebar.content` with the current location's sessions and dividers, supports right-click on those rows (OpenTUI `button === 2`), and exposes palette/slash commands.
- **GUI (`gui/`)** — Rune GUI plugin (contract 1.21) for OpenCode Desktop: `sidebar.section` slot, pointer-anchored right-click context menu (`Menu.OpenAsync`), dialogs, and `Store.Value` persistence.

## Important limitations

- **OpenCode Web (Rune WASM) v2.6.3 does not load external `./gui-experimental` plugins.** In v2.6.3 the wasm build's sidecar GUI discovery is a no-op and the web app only fetches built-in `plugins/*.psbcpack` packs. The GUI part therefore loads in native OpenCode Desktop (the app that reads `/api/plugin/gui`), not in the browser UI served on `127.0.0.1:3010`.
- **No host session-list row context-menu API exists.** The GUI plugin API has no menu name for sidebar session rows, so the GUI part renders a plugin-owned session list in `sidebar.section`. Right-click works on that list's session rows/gaps and divider rows, not on the host's own session rows.
- **TUI has no host session-list slot or native menu primitive.** The TUI part renders a plugin-owned session list in `sidebar.content`; right-click opens a `dialog.select` action chooser. Keyboard commands in `Ctrl+P` and `/divider-*` slash commands provide the same actions.
- GUI and TUI storage are separate and are not synchronized with each other.

## Use (TUI — works in this environment)

Restart the TUI after installing/reloading. In a session view, the right sidebar shows **Sidebar Dividers**:

- Click or right-click any `+` gap row (before first session, between sessions, after last session) to insert a divider anywhere in the sidebar; labeled insertion is available in the same chooser.
- Right-click a session row: Insert divider before/after (or labeled variants).
- Right-click a divider row: Rename or Remove.
- Left-click a session row: open that session.
- Command palette (`Ctrl+P`) and slash commands:
  - `Sidebar dividers: insert before current session` / `/divider-before`
  - `Sidebar dividers: insert after current session` / `/divider-after`
  - `Sidebar dividers: insert labeled divider before/after current session`
  - `Sidebar dividers: rename a divider` / `/divider-rename`
  - `Sidebar dividers: remove a divider` / `/divider-remove`

Dividers persist to:

```text
~/.local/state/opencode/latest/tui/plugin.opencode-sidebar-dividers.tui.dividers.json
```

## Use (OpenCode Desktop / Rune native)

On a machine running the native OpenCode Desktop app with this server/config, the GUI part adds a **SIDEBAR DIVIDERS** section in the left sidebar with the same session list, visible `+` gap rows at the top, between every session, and at the bottom, right-click/click menus at the pointer, labeled/unlabeled dividers, and rename/remove dialogs. Persistence uses the app's `Store` (`dividers` store, outside session data).

## Install from GitHub (including Windows Desktop)

Repository: `https://github.com/wink-/opencode-sidebar-dividers`

On the machine that runs OpenCode Desktop (Windows/macOS/Linux), either:

```bash
opencode plugin add github:wink-/opencode-sidebar-dividers
```

or add the GitHub package specifier to the global `opencode.jsonc` (`%USERPROFILE%\.config\opencode\opencode.jsonc` on Windows):

```jsonc
{
  "plugins": ["github:wink-/opencode-sidebar-dividers"]
}
```

Restart OpenCode Desktop, then check **Settings > Extensions > Plugins** for `opencode-sidebar-dividers` and enable/reload it. Desktop loads GUI plugins from its local own server/config, not from a remote server.

## Files and config

- Plugin package (GitHub `opencode-sidebar-dividers`): `/home/ubuntu/projects/experiments/opencode-session-dividers` (local directory keeps its original name)
- Global config: `/home/ubuntu/.config/opencode/opencode.jsonc` — added:

  ```jsonc
  "plugins": [
    "/home/ubuntu/projects/experiments/opencode-session-dividers"
  ]
  ```

- No changes to `cli.json` or the existing herdr plugins. `opencode plugin list` shows `opencode-sidebar-dividers` alongside `herdr.opencode`.

## Tests

```bash
node tests/test-gui.mjs
node tests/test-tui-model.mjs
/home/ubuntu/.opencode/bin/opencode plugin list
```

See [docs/index.md](docs/index.md) for setup, architecture, status, notes, and log.
