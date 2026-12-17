# Agent Instructions — opencode-sidebar-dividers

- Plugin package lives at this repository root and is loaded globally by absolute path from `/home/ubuntu/.config/opencode/opencode.jsonc` (`plugins` array).
- GUI plugin code (`gui/*.js`, `gui/plugin.toml`) is Psychoscript/CommonJS loaded only by native OpenCode Desktop; OpenCode Web (WASM) v2.6.3 ignores external GUI packages. Do not claim it runs in the browser UI.
- TUI plugin code (`tui.tsx`, `tui/model.ts`) runs in the installed OpenCode CLI TUI and is the supported UI path in this environment.
- Do not modify, delete, archive, or rename user sessions while testing. Use a temporary session only if necessary, and delete only that temporary session afterward.
- Do not change `~/.config/opencode/cli.json` or the herdr plugins when updating this plugin.
- Verification:
  - `node tests/test-gui.mjs`
  - `node tests/test-tui-model.mjs`
  - `/home/ubuntu/.opencode/bin/opencode plugin list`
  - Optional live TUI check via `tmux` and the headless browser via `/home/ubuntu/.local/bin/browser-harness`.
- Update `docs/status.md` and `docs/log.md` for meaningful changes.
