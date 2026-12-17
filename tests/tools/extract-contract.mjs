#!/usr/bin/env node
// Extracts a compact contract allowlist from OpenCode Desktop's generated plugin
// declarations (packages/desktop/plugins/opencode.d.ts) for tests/contract.mjs.
//
//   node tests/tools/extract-contract.mjs <opencode.d.ts> [--repository <url>] [--ref <ref>]
//                                        [--path <path in repository>] [--out <file>]
//
// Only member names and string-literal unions are copied, so the tests can reject the props,
// spec keys, service members and enum values that Desktop would otherwise silently ignore.
// It covers the `ui.*` constructors the GUI scripts call, and the guard fails closed when a
// script calls one that is not covered. Refresh it whenever the plugin targets a newer release:
//
//   curl -fsSL -o /tmp/opencode/opencode.d.ts \
//     https://raw.githubusercontent.com/anomalyco/opencode/v2.6.3/packages/desktop/plugins/opencode.d.ts
//   node tests/tools/extract-contract.mjs /tmp/opencode/opencode.d.ts \
//     --repository https://github.com/anomalyco/opencode --ref v2.6.3 \
//     --path packages/desktop/plugins/opencode.d.ts \
//     --out tests/contracts/opencode-plugin-contract.v2.6.3.json

import { createHash } from "node:crypto"
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const DEFAULT_OUT = resolve(here, "../contracts/opencode-plugin-contract.v2.6.3.json")
const GUI_DIR = resolve(here, "../../gui")

// Always covered, so the guard can test `ui.row` against `ui.frame` on its own.
const UI_MINIMUM = ["box", "row", "col", "frame", "text", "button"]
const CONTEXT = "WindowContext"
const LIBRARY = "UiLibrary"
// Spec kinds: what the harness validates, and the interface each one is checked against.
const SPECS = {
  slot: "SlotSpec",
  command: "CommandSpec",
  slash: "CommandSlash",
  menuOpen: "MenuOpenSpec",
  menuEntry: "MenuEntry",
  dialogPrompt: "DialogPromptSpec",
  dialogConfirm: "DialogConfirmSpec",
  tabOpen: "TabOpenSpec",
  sessionList: "SessionListOptions",
}

// `plugin.toml` values: the enumerations a manifest may use, from the same declarations.
const MANIFEST_ENUMS = ["StoreScope", "Capability", "Platform", "Channel"]

function parseArgs(argv) {
  const out = { repository: undefined, ref: undefined, path: undefined, out: DEFAULT_OUT, file: undefined }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--repository") out.repository = argv[++i]
    else if (a === "--ref") out.ref = argv[++i]
    else if (a === "--path") out.path = argv[++i]
    else if (a === "--out") out.out = resolve(argv[++i])
    else if (a === "--help" || a === "-h") out.help = true
    else if (!a.startsWith("-") && out.file === undefined) out.file = a
    else throw new Error(`unexpected argument ${a}`)
  }
  if (out.help || !out.file) {
    console.error("usage: node tests/tools/extract-contract.mjs <opencode.d.ts> [--repository <url>] [--ref <ref>] [--path <path>] [--out <file>]")
    process.exit(out.help ? 0 : 2)
  }
  return out
}

/** Reads declarations: `interface X { ... }` members (name -> [declarations]) and `type X = ...` aliases. */
export function parseDeclarations(text) {
  const lines = text.split("\n")
  const header = /^\/\/ OpenCode plugin contract (\d+\.\d+):/.exec(lines[0] || "")
  if (!header) throw new Error("not an OpenCode plugin declaration file (missing the contract header line)")
  const interfaces = new Map()
  const aliases = new Map()
  const ifaceStart = /^(?:export )?(?:declare )?interface (\w+)(?:<[^>]*>)?\s*\{\s*$/
  const typeStart = /^(?:export )?(?:declare )?type (\w+)(?:<[^>]*>)? =\s*(.*)$/
  const memberStart = /^ {4}(?:readonly )?([A-Za-z_$][\w$]*)\s*(\??)([:([<])/
  let i = 0
  // A declaration ends at the first line that closes with `;` (signatures may wrap).
  // `first` is the part of line `start - 1` after the declaration's start; leaves `i` on the
  // declaration's last line so the caller's loop moves on to the next unread line.
  const until = (first, start) => {
    let text = first
    let end = start - 1
    while (!/;\s*$/.test(text) && start < lines.length) {
      text += "\n" + lines[start]
      end = start
      start++
    }
    i = end
    return text.replace(/;\s*$/, "")
  }
  for (; i < lines.length; i++) {
    const t = typeStart.exec(lines[i])
    if (t) {
      aliases.set(t[1], until(t[2], i + 1))
      continue
    }
    const f = ifaceStart.exec(lines[i])
    if (!f) continue
    const members = new Map()
    for (i++; i < lines.length && !/^}/.test(lines[i]); i++) {
      const m = memberStart.exec(lines[i])
      if (!m) continue
      const rest = until(lines[i].slice(m[0].length), i + 1)
      // A method has one declaration per overload.
      const decls = members.get(m[1]) || []
      decls.push(`${m[2]}${m[3]}${rest}`.replace(/\s+/g, " "))
      members.set(m[1], decls)
    }
    interfaces.set(f[1], members)
  }
  return { contract: header[1], interfaces, aliases }
}

/** The values of a union of string literals and `number`, following one named alias; otherwise null. */
function literals(type, aliases) {
  let t = (type || "").trim()
  if (!t) return null
  if (/^\w+$/.test(t) && aliases.has(t)) t = aliases.get(t)
  const parts = t.replace(/\s+/g, "").split("|").filter(Boolean)
  if (parts.some((p) => p !== "number" && !/^"[^"]*"$/.test(p))) return null
  return { strings: parts.filter((p) => p !== "number").map((p) => p.slice(1, -1)), number: parts.includes("number") }
}

/** Props: `?: Type` or `: Type`. Methods start with `(` and have no checked value type. */
function propertyType(decl) {
  const m = /^\??:\s*(.*)$/.exec(decl || "")
  return m ? m[1] : null
}

/** The `ui.*` constructors the GUI scripts call. */
export function usedConstructors(dir = GUI_DIR) {
  const used = new Set()
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".js")).sort()) {
    for (const m of readFileSync(resolve(dir, file), "utf8").matchAll(/\bui\.([A-Za-z_]\w*)\s*\(/g)) used.add(m[1])
  }
  return [...used].sort()
}

export function extract(text, { ui: used = [], minimum = UI_MINIMUM, specs = SPECS } = {}) {
  const { contract, interfaces, aliases } = parseDeclarations(text)
  const need = (name) => {
    if (!interfaces.has(name)) throw new Error(`declaration file has no interface ${name}`)
    return interfaces.get(name)
  }
  const ui = {}
  for (const name of new Set([...minimum, ...used])) {
    const decls = need(LIBRARY).get(name)
    if (!decls) throw new Error(`UiLibrary has no ${name}()`)
    // Each declaration is `(params): ReturnType`; the parameter list ends at the last `)`.
    const params = decls.map((d) => (/^\((.*)\)(?::|$)/.exec(d) || [])[1] || "")
    ui[name] = [...new Set(params.flatMap((p) => [...p.matchAll(/\b(Ui\w+Props)\b/g)].map((m) => m[1])))]
    if (!ui[name].length) throw new Error(`UiLibrary.${name}() takes no props object`)
  }

  const services = {}
  for (const decl of need(CONTEXT).get("GetService") || []) {
    const m = /^\(name: "(\w+)"\): (\w+)$/.exec(decl)
    if (m) services[m[1]] = m[2]
  }
  if (!Object.keys(services).length) throw new Error("WindowContext.GetService declares no service")

  const names = new Set([CONTEXT, ...Object.values(ui).flat(), ...Object.values(services), ...Object.values(specs)])
  const out = {}
  for (const name of [...names].sort()) {
    const members = need(name)
    const values = {}
    for (const [member, decls] of members) {
      const l = literals(propertyType(decls[0]), aliases)
      if (l) values[member] = l
    }
    out[name] = { members: [...members.keys()], literals: values }
  }
  const manifest = { enums: {} }
  for (const name of MANIFEST_ENUMS) {
    const l = literals(name, aliases)
    if (!l) throw new Error(`declaration file has no type ${name} = "..." union`)
    manifest.enums[name] = l
  }
  return { contract, context: CONTEXT, ui, services, specs, interfaces: out, manifest }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const bytes = readFileSync(args.file)
  const { contract, context, ui, services, specs, interfaces, manifest } = extract(bytes.toString("utf8"), { ui: usedConstructors() })
  const source = { sha256: createHash("sha256").update(bytes).digest("hex") }
  // Recorded only when given: the tests must not carry provenance nobody verified.
  if (args.repository) source.repository = args.repository
  if (args.ref) source.ref = args.ref
  if (args.path) source.path = args.path
  const json = `${JSON.stringify({ contract, source, context, ui, services, specs, interfaces, manifest }, null, 2)}\n`
  mkdirSync(dirname(args.out), { recursive: true })
  writeFileSync(args.out, json)
  console.log(`wrote ${args.out} (contract ${contract}, ${Object.keys(ui).length} constructors, ${Object.keys(interfaces).length} interfaces)`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
