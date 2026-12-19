---
type: Setup
title: Setup
description: Install, configure, and verify the sidebar-dividers plugin on the server, in the TUI, and in Desktop.
tags: [setup, opencode, config]
status: stable
---

# Setup

## Source and installation

| Part | Where it runs | Installed by |
| --- | --- | --- |
| Server + TUI (`tui.tsx`, `tui/model.ts`) | The OpenCode server and its CLI TUI | `github:wink-/opencode-sidebar-dividers` in the server's global `opencode.jsonc` |
| GUI (`gui/`) | Native OpenCode Desktop 2.6.4 or later (contract 1.22), from its own local server or a local plugin folder | The same package in the config of Desktop's own server, or a copy of `gui/` under `<data>/plugins/` |

Source repository: `/home/ubuntu/projects/experiments/opencode-session-dividers` (GitHub `wink-/opencode-sidebar-dividers`; the directory keeps its original name).

The streetcats server's global config `/home/ubuntu/.config/opencode/opencode.jsonc` has:

```jsonc
"plugins": [
  "github:wink-/opencode-sidebar-dividers"
]
```

A bare repository specifier stays on the commit it installed, cached under `~/.cache/opencode/npm/git-opencode-sidebar-dividers-*/`. Edits in the source directory reach the server only after they are pushed to `main` and updated:

```bash
opencode plugin check github:wink-/opencode-sidebar-dividers   # read-only: is a newer commit available?
opencode plugin update github:wink-/opencode-sidebar-dividers  # install it and reload
opencode plugin list
```

`cli.json` and the herdr plugins are unchanged.

## Verify plugin loading

```bash
/home/ubuntu/.opencode/bin/opencode plugin list
# ID                         VERSION  SOURCE
# -                          local    /home/ubuntu/.config/opencode/herdr-opencode
# herdr.opencode             local    /home/ubuntu/.config/opencode/plugins/herdr-agent-state.js
# opencode-sidebar-dividers  <commit>  github:wink-/opencode-sidebar-dividers
```

Server API, which `opencode api` authenticates itself:

```bash
opencode api get '/api/plugin?location[directory]=/home/ubuntu'
# "opencode-sidebar-dividers" has features {"tui": true, "gui": true} and state "active"
opencode api get '/api/plugin/gui?id=opencode-sidebar-dividers&location[directory]=/home/ubuntu'
# data.directory and data.manifest are server-local paths under the plugin cache; data.revision is a hash
```

## Run tests

```bash
cd /home/ubuntu/projects/experiments/opencode-session-dividers
npm test                        # all of the following
node tests/test-contract.mjs    # the contract allowlist and the tool that writes it
node tests/test-package.mjs     # package layout, exports, and plugin.toml
node tests/test-gui.mjs         # GUI model + a strict mock host (menu, dialog, and store flows)
node tests/test-tui-model.mjs   # TUI model
```

The GUI half cannot run on this host, so its tests are strict instead of permissive. `tests/contract.mjs` checks every `ui.*` props object, spec object, service member and enum value against `tests/contracts/opencode-plugin-contract.v2.6.5.json`, an allowlist generated from the release's real declarations. A `ui.*` constructor the allowlist does not cover fails the test.

When the plugin targets a newer OpenCode release, regenerate the allowlist (never edit it by hand) and bump `contract` in `gui/plugin.toml`:

```bash
curl -fsSL -o /tmp/opencode/opencode.d.ts \
  https://raw.githubusercontent.com/anomalyco/opencode/v2.6.5/packages/desktop/plugins/opencode.d.ts
node tests/tools/extract-contract.mjs /tmp/opencode/opencode.d.ts \
  --repository https://github.com/anomalyco/opencode --ref v2.6.5 \
  --path packages/desktop/plugins/opencode.d.ts \
  --out tests/contracts/opencode-plugin-contract.v2.6.5.json
```

### Full check against the real declarations (optional)

Type-checking the GUI scripts with the release's declarations is what found `onContextMenu` on `ui.row` (`TS2769`). It needs a local copy of the declarations and TypeScript; neither is kept in this repository.

```bash
node tests/typecheck-gui.mjs --dts /tmp/opencode/opencode.d.ts --tsc <path to typescript/bin/tsc>
# typecheck passed
```

The manifest can also be validated against the release's JSON schema:

```bash
curl -fsSL -o /tmp/opencode/plugin.schema.json \
  https://raw.githubusercontent.com/anomalyco/opencode/v2.6.5/packages/desktop/plugins/plugin.schema.json
python3 -c 'import json, tomllib, jsonschema; jsonschema.validate(tomllib.load(open("gui/plugin.toml", "rb")), json.load(open("/tmp/opencode/plugin.schema.json")))'
```

## TUI usage

Open a session in the TUI (`/home/ubuntu/.opencode/bin/opencode`). The right sidebar shows **Sidebar Dividers**:

- Click or right-click any `+` gap row (top, between sessions, bottom) to insert a divider anywhere in the sidebar.
- Right-click a session row for before/after insert; right-click a divider for rename/remove.
- Left-click a session row to navigate.
- `Ctrl+P` command palette and `/divider-before`, `/divider-after`, `/divider-rename`, `/divider-remove` slash commands.

Storage file:

```text
~/.local/state/opencode/latest/tui/plugin.opencode-sidebar-dividers.tui.dividers.json
```

Delete that file to clear TUI dividers (does not affect sessions).

## Desktop GUI

Native OpenCode Desktop loads the GUI part in two ways, and neither is a remote server:

- **Package route.** The package is configured in the config of Desktop's **own** server on the Desktop machine (`opencode plugin add github:wink-/opencode-sidebar-dividers` there, or that machine's global `opencode.jsonc`). Desktop asks that server for the plugin and reads the files from the local disk. Only the machine's global config counts.
- **Folder route.** A copy of `gui/` under `<data>/plugins/opencode-sidebar-dividers/`, or `opencode-desktop --plugin-dir <folder>` for one launch. No OpenCode server is needed.

**A window attached to a remote server (such as `opencode.streetcats.tech`) never loads package GUI plugins from it.** Desktop (v2.6.3 and v2.6.4) discovers them from its own local server only and logs, once per remote server: "GUI plugins on remote servers are not supported; only local sidecar GUI plugins run in OpenCode Desktop."

The section can still appear in such a window when the GUI part is installed locally: the `sidebar.section` slot receives the server the window shows, and the plugin lists that server's sessions. This follows from the 2.6.4 source (unchanged since 2.6.3) and has not been verified on a real Desktop.

### Desktop GUI on a remote server (Windows)

1. Download the three files from GitHub into the plugin folder. The repository is public, so nothing needs to be copied from the server. `$rev` is the release tag and the hashes are those of the 0.1.2 release, which targets contract 1.22 and needs OpenCode Desktop 2.6.4 or later.

   ```powershell
   $dir = "$env:APPDATA\rune-opencode\plugins\opencode-sidebar-dividers"
   $rev = "v0.1.2"
   $files = @{
     "plugin.toml" = "7ff88864e3215f252d8912f84bb36bbcb68be8a66e217fdb68cd00a76335cc38"
     "init.js"     = "896f4a09d6305ecf6980ff32d9db0ff7fc285a1999c74b3c0177db6fc15040c4"
     "model.js"    = "386858f81cda918bfc0f31c045a011e282d46db74707a3b699caded7f3be8851"
   }
   New-Item -ItemType Directory -Force $dir | Out-Null
   foreach ($f in $files.Keys) {
     Invoke-WebRequest "https://raw.githubusercontent.com/wink-/opencode-sidebar-dividers/$rev/gui/$f" -OutFile "$dir\$f"
   }
   foreach ($f in $files.Keys) {
     $h = (Get-FileHash "$dir\$f" -Algorithm SHA256).Hash
     if ($h -ne $files[$f]) { throw "$f does not match the released file (SHA-256 $h)" }
     "OK  $f"
   }
   ```

   Expect three `OK` lines; a changed file stops with an error instead of being installed. To update later, replace `$rev` and the three hashes with the new release's. The result is:

   ```text
   %APPDATA%\rune-opencode\plugins\opencode-sidebar-dividers\
   ├── init.js
   ├── model.js
   └── plugin.toml
   ```

   If `dist/opencode-sidebar-dividers-gui.zip` (written by `npm run stage:gui` in the repository, not committed) is already on the Windows machine, this does the same from the folder that holds it:

   ```powershell
   New-Item -ItemType Directory -Force "$env:APPDATA\rune-opencode\plugins" | Out-Null
   Expand-Archive .\opencode-sidebar-dividers-gui.zip -DestinationPath "$env:APPDATA\rune-opencode\plugins" -Force
   ```

   Desktop reads only `plugin.toml`, `*.js`, `locales/*.json` and `icons/*.svg` from that folder.
2. Restart OpenCode Desktop. On the first run it asks you to enable the plugin (it requests no capabilities); choose **Enable**. The prompt returns whenever a file in the folder changes.
3. Verify. **Settings › Extensions › Plugins** lists `opencode-sidebar-dividers` as Installed and enabled. From a terminal, `opencode-desktop --plugin-index` prints every plugin, where it runs from, its state, and what it contributed. The plugin console shows `[sidebar-dividers] loaded`; after a failure it shows the error, and the plugin's row has **Reload**.
4. Use it. The left sidebar gets a **SIDEBAR DIVIDERS** section with `+` gap rows (click or right-click), right-click menus on session rows (insert before/after, labeled) and on divider rows (rename, remove), and the `/divider-before` and `/divider-after` commands. In OpenCode Desktop 2.6.4 or later, right-clicking one of the host's own session rows (sidebar, tab strip, Home, header) also offers **Insert divider before / after** and the labeled variants; the dividers then appear in the section. Dividers are stored in the app's `dividers` store.

To update, replace the three files. Do not add a second copy from another source: a local folder outranks a package with the same id, and two packages with one id leave one refused.

`<data>` is `%APPDATA%\rune-opencode` on Windows and `~/Library/Application Support/rune-opencode` on macOS; Linux follows XDG.

## Known platform limits

- OpenCode Web (the Rune WASM build, v2.6.3 and v2.6.4) does not load external GUI plugins; it fetches only built-in `plugins/*.psbcpack` packs.
- Native OpenCode Desktop does not load package GUI plugins from a remote server; see above.
- OpenCode Desktop older than 2.6.4 loads the plugin with a warning, because it targets contract 1.22, and has no `session.row` menu. How such a host reports those items was not checked.
- On this host the TUI part is the only part that renders against the streetcats server directly.
