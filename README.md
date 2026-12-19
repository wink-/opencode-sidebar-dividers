# OpenCode Sidebar Dividers

Local OpenCode V2 plugin that inserts, labels, renames, and removes persistent divider rows in the sidebar/session list.

The plugin ships two parts:

- **TUI (`tui.tsx`)** — works in the installed OpenCode CLI TUI v2.6.3. Renders a "Sidebar Dividers" section in `sidebar.content` with the current location's sessions and dividers, supports right-click on those rows (OpenTUI `button === 2`), and exposes palette/slash commands.
- **GUI (`gui/`)** — Rune GUI plugin (contract 1.22) for OpenCode Desktop 2.6.4 or later: `sidebar.section` slot, insert items in the host's session row menu, pointer-anchored right-click menus (`Menu.OpenAsync`), dialogs, and `Store.Value` persistence.

## Important limitations

- **OpenCode Web (Rune WASM) v2.6.3 does not load external `./gui-experimental` plugins.** In v2.6.3 the wasm build's sidecar GUI discovery is a no-op and the web app only fetches built-in `plugins/*.psbcpack` packs. The GUI part loads only in native OpenCode Desktop.
- **Native Desktop loads package GUI plugins from its own local server only.** A window attached to a remote server (such as `opencode.streetcats.tech`) never asks that server for the GUI part; Desktop logs "GUI plugins on remote servers are not supported; only local sidecar GUI plugins run in OpenCode Desktop." and shows nothing. Installing the plugin on the remote server is enough for the TUI only. To get the section in a window on a remote server, copy the `gui/` folder to the Desktop machine: see [Use (OpenCode Desktop)](#use-opencode-desktop--rune-native).
- **Dividers cannot be drawn between the host's own rows.** The GUI plugin API has no slot there, so the GUI part renders a plugin-owned session list in `sidebar.section`, with right-click menus on its own session, `+` gap and divider rows. Since contract 1.22 it also adds **Insert divider before / after** (and labeled variants) to the right-click menu of the host's own session rows, in the sidebar, the tab strip, Home, and the header.
- **TUI has no host session-list slot or native menu primitive.** The TUI part renders a plugin-owned session list in `sidebar.content`; right-click opens a `dialog.select` action chooser. Keyboard commands in `Ctrl+P` and `/divider-*` slash commands provide the same actions.
- GUI and TUI storage are separate and are not synchronized with each other.

## How dividers relate to the OpenCode 2.6.4 sidebar

**Decision: complement, not supersede.** OpenCode 2.6.4's native sidebar owns sections, grouping,
folding, pins, and Hide. This plugin does not replace or modify those primitives: it contributes a
separate `sidebar.section` with its own session list and divider rows, plus *Insert divider before /
after* items in the host's `session.row` menu (contract 1.22). The host still has no slot between its
own session rows, so the dividers themselves render in the plugin section, not between native rows.

- **Sections, folding, pins, and Hide stay native.** The plugin does not write the host's section or
  group state and does not draw over native headers, folded count badges, or the pinned area. Native
  groups→sections migration therefore leaves divider state untouched: dividers are keyed by session id
  in the plugin's own store (GUI `Store.Value("dividers")`, TUI storage), not by section or group id.
- **Hide/unhide:** if the host omits a hidden session from `Sessions.List`, its dividers become
  *unanchored* and are listed under **Unanchored** instead of being deleted; when the session returns
  they re-anchor. The exact Hide / "Hide all" behavior is not verified on a real Desktop.
- **Tabs vs Sidebar and Manual/Recent sorts:** the plugin renders its own recent-first session list,
  independent of the host's sort and project grouping. `sidebar.section` has no surface when the
  sidebar is hidden (Tabs mode); the `session.row` menu items may still be offered on tab/header rows.
  Visual alignment with native sections in every mode is not verified.

**Not verified headlessly (no Desktop binary here):** the visual pass in Tabs and Sidebar modes,
Manual and Recent sorts, project grouping on/off, shared sections with folding and pins, Hide/unhide
and "Hide all", and a pre-2.6.4 profile whose manual groups convert to sections. Manual steps are in
[docs/status.md](docs/status.md#not-verifiable-here). OpenCode Web (WASM) does not load external GUI
packages in 2.6.4, so a Firefox/Safari Web render pass does not apply to this plugin; only native
Desktop renders it.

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

The GUI part adds a **SIDEBAR DIVIDERS** section in the left sidebar: the same session list, `+` gap rows at the top, between every session, and at the bottom, click and right-click menus, labeled and unlabeled dividers, and rename/remove dialogs. Right-clicking one of the host's own session rows (sidebar, tab strip, Home, header) also offers **Insert divider before / after** and the labeled variants; the dividers themselves still appear in this section. Persistence uses the app's `Store` (`dividers` store, outside session data). The GUI part targets contract 1.22, so it needs OpenCode Desktop 2.6.4 or later.

Desktop loads package GUI plugins from its own local server only, so for a window on a remote server use the **local folder route**: copy this repository's `gui/` folder to the Desktop machine as `<data>/plugins/opencode-sidebar-dividers/`, holding `plugin.toml`, `init.js` and `model.js`.

| Desktop machine | `<data>` | Folder to create |
| --- | --- | --- |
| Windows | `%APPDATA%\rune-opencode` | `%APPDATA%\rune-opencode\plugins\opencode-sidebar-dividers\` |
| macOS | `~/Library/Application Support/rune-opencode` | `~/Library/Application Support/rune-opencode/plugins/opencode-sidebar-dividers/` |
| Linux | the XDG data directory (its name was not verified here) | `<data>/plugins/opencode-sidebar-dividers/` |

Then restart Desktop and choose **Enable** when it asks on the first run. `opencode-desktop --plugin-dir <folder>` runs a folder for one launch without asking, and `opencode-desktop --plugin-index` prints every plugin, where it runs from, its state, and what it contributed.

The section lists the sessions of the server the window shows, so a locally installed GUI part should also cover a remote server's sessions. That follows from the 2.6.4 source (unchanged since 2.6.3) and is not yet verified on a real Desktop. Step-by-step Windows instructions: [docs/setup.md](docs/setup.md#desktop-gui-on-a-remote-server-windows).

## Install from GitHub

Repository: `https://github.com/wink-/opencode-sidebar-dividers`

On the machine that runs the OpenCode server (for the TUI part), or on the machine where OpenCode Desktop's **own** server runs (for the GUI part in windows on that server), either:

```bash
opencode plugin add github:wink-/opencode-sidebar-dividers
```

or add the GitHub package specifier to that machine's global `opencode.jsonc` (`%USERPROFILE%\.config\opencode\opencode.jsonc` on Windows):

```jsonc
{
  "plugins": ["github:wink-/opencode-sidebar-dividers"]
}
```

A bare repository specifier stays on the commit it installed. After a fix lands on `main`, move to it with `opencode plugin update github:wink-/opencode-sidebar-dividers` and confirm with `opencode plugin list`. For the GUI part in Desktop, select the app's own server and check **Settings > Extensions > Plugins** for `opencode-sidebar-dividers`, then enable it.

## Files and config

- Source repository (GitHub `wink-/opencode-sidebar-dividers`): `/home/ubuntu/projects/experiments/opencode-session-dividers` (the local directory keeps its original name).
- The streetcats server installs the package from GitHub. Its global config `/home/ubuntu/.config/opencode/opencode.jsonc` has:

  ```jsonc
  "plugins": [
    "github:wink-/opencode-sidebar-dividers"
  ]
  ```

  The package is cached under `~/.cache/opencode/npm/git-opencode-sidebar-dividers-*/`, so edits in the source directory do not reach the server until they are pushed and updated.
- No changes to `cli.json` or the existing herdr plugins. `opencode plugin list` shows `opencode-sidebar-dividers` alongside `herdr.opencode`.

## Tests

```bash
npm test                                   # all four test files
node tests/test-gui.mjs                    # GUI model + a strict mock host
node tests/test-contract.mjs               # the contract allowlist and the tool that writes it
node tests/test-package.mjs                # package layout and plugin.toml
node tests/test-tui-model.mjs              # TUI model
/home/ubuntu/.opencode/bin/opencode plugin list
```

The GUI harness checks every `ui.*` props object, spec object, service member and enum value against `tests/contracts/opencode-plugin-contract.v2.6.4.json`, which is generated from the release's real `opencode.d.ts`. For the full check, type-check against that file with `node tests/typecheck-gui.mjs --dts <opencode.d.ts>`. `npm run stage:gui` writes a copy-ready GUI folder and zip under `dist/`. See [docs/index.md](docs/index.md) for setup, architecture, status, notes, and log.

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on pull requests and pushes to `main` with
`contents: read` permission. It uses Node 24 (the TUI model test imports `tui/model.ts` directly and relies
on Node's type stripping), runs `npm test`, downloads the real OpenCode 2.6.4
`packages/desktop/plugins/opencode.d.ts` from the `v2.6.4` tag, installs TypeScript temporarily, and runs
`npm run typecheck:gui -- --dts <downloaded file> --tsc node_modules/typescript/bin/tsc`. The declarations
are not committed; the contract allowlist is not regenerated or loosened. The first PR #3 run passed
([run 50436515566](https://github.com/wink-/opencode-sidebar-dividers/actions/runs/50436515566), 7 s).
