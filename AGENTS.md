# Agent Instructions — opencode-sidebar-dividers

- Plugin package lives at this repository root. The streetcats server installs it from GitHub as `github:wink-/opencode-sidebar-dividers` (global `~/.config/opencode/opencode.jsonc`, `plugins` array). A bare repository specifier stays on the commit it installed: after pushing to `main`, run `opencode plugin update github:wink-/opencode-sidebar-dividers` on the server and confirm with `opencode plugin list`. Run `opencode plugin check` without a target first.
- GUI plugin code (`gui/*.js`, `gui/plugin.toml`) is Psychoscript/CommonJS that runs only in native OpenCode Desktop, and only from Desktop's own local server or a local plugin folder (`<data>/plugins/<id>/`, `opencode-desktop --plugin-dir`). A Desktop window attached to a remote server (such as opencode.streetcats.tech) never loads package GUI plugins from that server, and OpenCode Web (WASM) ignores external GUI packages. Do not claim the section renders in either.
- The GUI part targets contract 1.22 (OpenCode Desktop 2.6.4 or later) because it uses the `session.row` menu. Do not raise `contract` in `gui/plugin.toml` without regenerating the allowlist and re-verifying.
- TUI plugin code (`tui.tsx`, `tui/model.ts`) runs in the installed OpenCode CLI TUI and stays active when the TUI is connected to a remote server.
- The GUI half cannot be run on this host (no Desktop binary), so its tests are strict. `tests/contract.mjs` rejects any `ui.*` prop, spec key, service member or enum value that the targeted OpenCode release does not declare, using `tests/contracts/opencode-plugin-contract.v2.6.4.json`. Never loosen the guard or edit that file by hand to make a test pass; regenerate it with `tests/tools/extract-contract.mjs`. For the full check, type-check against the release's real declarations: `node tests/typecheck-gui.mjs --dts <opencode.d.ts>`.
- Do not modify, delete, archive, or rename user sessions while testing. Use a temporary session only if necessary, and delete only that temporary session afterward.
- Do not change `~/.config/opencode/cli.json` or the herdr plugins when updating this plugin.
- Verification:
  - `npm test` (runs `tests/test-contract.mjs`, `tests/test-package.mjs`, `tests/test-gui.mjs`, `tests/test-tui-model.mjs`)
  - `node tests/typecheck-gui.mjs --dts <the release's packages/desktop/plugins/opencode.d.ts>` when the declarations are available
  - `/home/ubuntu/.opencode/bin/opencode plugin list`
  - Optional live TUI check via `tmux` and the headless browser via `/home/ubuntu/.local/bin/browser-harness`.
- `npm run stage:gui` writes the copy-ready GUI folder and zip under `dist/` (not committed). The Windows install step in `docs/setup.md` downloads the three files from GitHub pinned to a release tag and checks their SHA-256: when the GUI files change, update `$rev`, the hashes, and the tag there.
- Update `docs/status.md` and `docs/log.md` for meaningful changes.
