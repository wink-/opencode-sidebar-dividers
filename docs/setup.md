---
type: Setup
title: Setup
description: Install, configure, and verify the local session-dividers plugin.
tags: [setup, opencode, config]
status: stable
---

# Setup

## Installed layout

Repository: `/home/ubuntu/projects/experiments/opencode-session-dividers`

Global OpenCode config `/home/ubuntu/.config/opencode/opencode.jsonc` has:

```jsonc
"plugins": [
  "/home/ubuntu/projects/experiments/opencode-session-dividers"
]
```

`cli.json` and existing herdr plugins were left unchanged.

## Verify plugin loading

```bash
/home/ubuntu/.opencode/bin/opencode plugin list
# ID                         VERSION  SOURCE
# -                          local    /home/ubuntu/.config/opencode/herdr-opencode
# herdr.opencode             local    /home/ubuntu/.config/opencode/plugins/herdr-agent-state.js
# opencode-session-dividers  local    /home/ubuntu/projects/experiments/opencode-session-dividers
```

Server API check:

```bash
PW=$(python3 -c 'import json;print(json.load(open("/home/ubuntu/.config/opencode/service.json"))["password"])')
curl -s -u "opencode:$PW" \
  "http://127.0.0.1:3010/api/plugin?location%5Bdirectory%5D=/home/ubuntu/projects/experiments/opencode-session-dividers"
# opencode-session-dividers has features {"tui": true, "gui": true}, state active
```

## Run tests

```bash
cd /home/ubuntu/projects/experiments/opencode-session-dividers
node tests/test-gui.mjs       # GUI model + mocked Rune host menu/dialog/store flow
node tests/test-tui-model.mjs # TUI model
```

## TUI usage

Open a session in the TUI (`/home/ubuntu/.opencode/bin/opencode`). The right sidebar shows **Session Dividers**:

- Right-click a session row for before/after insert; right-click a divider for rename/remove.
- Left-click a session row to navigate.
- `+ Add divider` inserts at top/end.
- `Ctrl+P` command palette and `/divider-before`, `/divider-after`, `/divider-rename`, `/divider-remove` slash commands.

Storage file:

```text
~/.local/state/opencode/latest/tui/plugin.opencode-session-dividers.tui.dividers.json
```

Delete that file to clear TUI dividers (does not affect sessions).

## Desktop GUI usage

In native OpenCode Desktop, install from GitHub on the machine running Desktop:

```bash
opencode plugin add github:wink-/opencode-session-dividers
```

or configure it in that machine's global `opencode.jsonc`:

```jsonc
{
  "plugins": ["github:wink-/opencode-session-dividers"]
}
```

Restart Desktop and check **Settings > Extensions > Plugins**, then enable/reload `opencode-session-dividers`. The left sidebar gets a **SESSION DIVIDERS** section. Right-click session rows/gaps or divider rows for the menu. Persistence uses the app's `dividers` Store; clearing it is done through the app's plugin store removal (or removing the plugin entry).

## Known platform limit

The browser UI served by `opencode serve` (Rune WASM, v2.6.3) does not load external GUI plugins; only built-in `plugins/*.psbcpack` packs are fetched. Use the TUI part in this environment.
