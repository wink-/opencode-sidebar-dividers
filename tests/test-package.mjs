import assert from "node:assert/strict"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { basename, dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { loadContract } from "./contract.mjs"
import { parseToml } from "./manifest.mjs"
import { usedConstructors } from "./tools/extract-contract.mjs"

// Checks what the server and Desktop rely on in the package layout:
// - the `./gui-experimental` export must resolve to a file named `plugin.toml`,
// - Desktop reads only `plugin.toml`, `*.js`, `locales/*.json` and `icons/*.svg` from that folder,
// - `plugin.toml` must be a valid manifest that targets the contract the tests verify.
// Sources: https://opencode.ai/docs/build/plugins/gui/ and the `plugin.toml` table of the plugin
// API reference it links, both for the release named in tests/contracts.

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const read = (rel) => readFileSync(join(root, rel), "utf8")
const contract = loadContract()
const pkg = JSON.parse(read("package.json"))
const manifest = parseToml(read("gui/plugin.toml"))

// `plugin.toml` keys, in the order of the reference's table. The patterns and enumerations are
// those of the release's plugin.schema.json (packages/desktop/plugins/plugin.schema.json).
const MANIFEST_KEYS = [
  "id", "name", "version", "contract", "description", "entry", "app", "os", "channels",
  "capabilities", "authors", "homepage", "license", "stores", "settings_search",
]
const ID = /^[a-z][a-z0-9-]{0,63}$/
const SEMVER = /^\d+\.\d+\.\d+([-+][0-9A-Za-z.-]+)?$/
const SCRIPT = /^[A-Za-z0-9_./-]+\.js$/
const list = (value, what) => {
  assert.ok(Array.isArray(value), `${what} must be an array`)
  return value
}
const members = (value, what, allowed) => {
  for (const item of list(value, what)) {
    assert.ok(typeof item === "string", `${what} must list strings`)
    assert.ok(allowed.includes(item), `${what}: ${JSON.stringify(item)} is not one of ${allowed.join(", ")}`)
  }
}

// --- plugin.toml -----------------------------------------------------------------------------------
for (const key of Object.keys(manifest)) assert.ok(MANIFEST_KEYS.includes(key), `plugin.toml: unknown key "${key}"`)
for (const key of ["id", "name", "version", "contract"]) {
  assert.equal(typeof manifest[key], "string", `plugin.toml: "${key}" is required`)
  assert.ok(manifest[key].length > 0, `plugin.toml: "${key}" must not be empty`)
}
assert.match(manifest.id, ID, "plugin.toml: id is a lowercase letter, then lowercase letters, digits and hyphens, 64 characters at most")
assert.match(manifest.version, SEMVER, "plugin.toml: version is semver")
assert.match(manifest.contract, /^\d+\.\d+$/, "plugin.toml: contract is MAJOR.MINOR")
// The allowlist is what the tests verify against: the manifest may not target anything else.
assert.equal(manifest.contract, contract.version, "plugin.toml targets a contract the tests do not verify; re-run tests/tools/extract-contract.mjs")
for (const key of ["entry", "app"]) {
  if (manifest[key] === undefined) continue
  assert.match(manifest[key], SCRIPT, `plugin.toml: "${key}" must name a script`)
  statSync(join(root, "gui", manifest[key]))
}
if (manifest.capabilities !== undefined) members(manifest.capabilities, "plugin.toml: capabilities", contract.enums.Capability.strings)
if (manifest.os !== undefined) members(manifest.os, "plugin.toml: os", contract.enums.Platform.strings)
if (manifest.channels !== undefined) members(manifest.channels, "plugin.toml: channels", contract.enums.Channel.strings)
for (const [index, store] of (manifest.stores || []).entries()) {
  const what = `plugin.toml: stores[${index}]`
  for (const key of Object.keys(store)) assert.ok(["name", "scope"].includes(key), `${what}: unknown key "${key}"`)
  assert.equal(typeof store.name, "string", `${what}: "name" is required`)
  assert.ok(store.name.length > 0, `${what}: "name" must not be empty`)
  if (store.scope !== undefined) assert.ok(contract.enums.StoreScope.strings.includes(store.scope), `${what}: scope ${JSON.stringify(store.scope)}`)
}
for (const [index, entry] of (manifest.settings_search || []).entries()) {
  const what = `plugin.toml: settings_search[${index}]`
  for (const key of Object.keys(entry)) assert.ok(["id", "page", "title", "description", "keywords"].includes(key), `${what}: unknown key "${key}"`)
  for (const key of ["id", "page", "title"]) assert.equal(typeof entry[key], "string", `${what}: "${key}" is required`)
}
// Every store the window half reads must be declared, so the list documents what the plugin keeps.
const storeNames = [...read("gui/init.js").matchAll(/Store\.Value\(\s*"([^"]+)"/g)].map((m) => m[1])
for (const name of storeNames) {
  assert.ok((manifest.stores || []).some((store) => store.name === name), `plugin.toml: gui/init.js reads the undeclared store "${name}"`)
}

// --- package.json ----------------------------------------------------------------------------------
assert.equal(pkg.name, manifest.id, "package.json name and plugin.toml id must match, or the server and Desktop list two ids")
assert.equal(pkg.version, manifest.version, "package.json version and plugin.toml version must match")
const guiExport = pkg.exports && pkg.exports["./gui-experimental"]
assert.equal(typeof guiExport, "string", 'package.json: exports["./gui-experimental"] is required')
assert.equal(basename(guiExport), "plugin.toml", 'exports["./gui-experimental"] must resolve to a file named plugin.toml; Desktop ignores any other target')
assert.ok(statSync(join(root, guiExport)).isFile(), `package.json: ${guiExport} does not exist`)
assert.equal(typeof (pkg.exports && pkg.exports["./tui"]), "string", 'package.json: exports["./tui"] is required')
assert.ok(statSync(join(root, pkg.exports["./tui"])).isFile(), `package.json: ${pkg.exports["./tui"]} does not exist`)
list(pkg.files, "package.json: files")
const rel = (path) => path.replace(/^\.\//, "")
const published = (file) => pkg.files.some((dir) => file === dir || file.startsWith(`${dir}/`))
assert.ok(published(rel(guiExport)), "package.json: files must include the GUI folder, or the published package has no GUI part")
assert.ok(published(rel(pkg.exports["./tui"])), "package.json: files must include the TUI entry")

// --- the GUI folder --------------------------------------------------------------------------------
const files = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name)
  return statSync(path).isDirectory() ? files(path) : [relative(join(root, "gui"), path).split(/[\\/]/).join("/")]
})
const READ_BY_DESKTOP = /^(plugin\.toml|[^/]+\.js|locales\/[^/]+\.json|icons\/[^/]+\.svg)$/
for (const file of files(join(root, "gui"))) {
  assert.match(file, READ_BY_DESKTOP, `gui/${file}: Desktop reads only plugin.toml, *.js, locales/*.json and icons/*.svg`)
}
assert.ok(files(join(root, "gui")).includes(manifest.entry || "init.js"), "plugin.toml: the window half's script is missing")

// --- the allowlist covers every constructor the window half uses ------------------------------------
for (const name of usedConstructors(join(root, "gui"))) {
  assert.ok(contract.has(name), `tests/contracts does not cover ui.${name}(); re-run tests/tools/extract-contract.mjs`)
}

console.log(`package tests passed (plugin.toml ${manifest.id}@${manifest.version}, contract ${manifest.contract})`)
