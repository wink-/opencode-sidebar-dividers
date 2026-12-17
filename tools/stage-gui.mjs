#!/usr/bin/env node
// Stages the GUI folder for copying to a machine running OpenCode Desktop:
//
//   dist/opencode-sidebar-dividers/          the folder to copy to <data>/plugins/
//   dist/opencode-sidebar-dividers-gui.zip   the same folder, zipped
//
// Usage: node tools/stage-gui.mjs        (or: npm run stage:gui)
//
// Desktop reads only plugin.toml, *.js, locales/*.json and icons/*.svg from a plugin folder, so
// only those are staged. The zip is written here without dependencies: entries are stored, not
// compressed, and sorted with a fixed timestamp, so the same source gives the same bytes and the
// same SHA-256. See docs/setup.md for where the folder goes.

import { createHash } from "node:crypto"
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseToml } from "../tests/manifest.mjs"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const source = join(root, "gui")
const dist = join(root, "dist")
const READ_BY_DESKTOP = /^(plugin\.toml|[^/]+\.js|locales\/[^/]+\.json|icons\/[^/]+\.svg)$/

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}

// --- a minimal ZIP writer: one stored entry per file -----------------------------------------------
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (data) => {
  let c = 0xffffffff
  for (const byte of data) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** @param {Array<{ name: string, data: Buffer }>} entries */
function zip(entries) {
  const chunks = []
  const central = []
  let offset = 0
  // MS-DOS date and time: 1980-01-01 00:00:00, fixed so the output does not depend on the clock.
  const date = 0x21
  const time = 0
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, "utf8")
    if (nameBytes.length > 0xffff) throw new Error(`name too long: ${name}`)
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0) // local file header signature
    local.writeUInt16LE(20, 4) // version needed to extract
    local.writeUInt16LE(0x0800, 6) // flags: UTF-8 names
    local.writeUInt16LE(0, 8) // method: stored
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(date, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBytes.length, 26)
    local.writeUInt16LE(0, 28)
    chunks.push(local, nameBytes, data)

    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0) // central directory file header signature
    entry.writeUInt16LE(20, 4) // version made by
    entry.writeUInt16LE(20, 6) // version needed to extract
    entry.writeUInt16LE(0x0800, 8)
    entry.writeUInt16LE(0, 10)
    entry.writeUInt16LE(time, 12)
    entry.writeUInt16LE(date, 14)
    entry.writeUInt32LE(crc, 16)
    entry.writeUInt32LE(data.length, 20)
    entry.writeUInt32LE(data.length, 24)
    entry.writeUInt16LE(nameBytes.length, 28)
    entry.writeUInt32LE(offset, 42) // relative offset of local header
    central.push(entry, nameBytes)
    offset += local.length + nameBytes.length + data.length
  }
  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0) // end of central directory signature
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...chunks, directory, end])
}

// --- stage ----------------------------------------------------------------------------------------
const manifest = parseToml(readFileSync(join(source, "plugin.toml"), "utf8"))
const id = manifest.id
if (!/^[a-z][a-z0-9-]{0,63}$/.test(id)) throw new Error(`plugin.toml: invalid id ${JSON.stringify(id)}`)

const files = walk(source)
  .map((path) => ({ path: relative(source, path).split("\\").join("/"), data: readFileSync(path) }))
  .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
for (const { path } of files) {
  if (!READ_BY_DESKTOP.test(path)) throw new Error(`gui/${path}: Desktop does not read this file; remove it or keep it out of gui/`)
}
if (!files.some((file) => file.path === "plugin.toml")) throw new Error("gui/plugin.toml is missing")

const folder = join(dist, id)
rmSync(folder, { recursive: true, force: true })
for (const { path, data } of files) {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), data)
}
const archive = join(dist, `${id}-gui.zip`)
const bytes = zip(files.map(({ path, data }) => ({ name: `${id}/${path}`, data })))
writeFileSync(archive, bytes)

console.log(`${id}@${manifest.version} (contract ${manifest.contract})`)
for (const { path, data } of files) console.log(`  ${id}/${path}  ${data.length} bytes`)
console.log(`folder  ${folder}`)
console.log(`zip     ${archive}  ${bytes.length} bytes`)
console.log(`sha256  ${createHash("sha256").update(bytes).digest("hex")}`)
