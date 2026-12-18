import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { loadContract } from "./contract.mjs"
import { extract, parseDeclarations, usedConstructors } from "./tools/extract-contract.mjs"

// Tests the two tools the GUI harness depends on: the allowlist guard (tests/contract.mjs) and
// the extractor that writes the allowlist from OpenCode Desktop's plugin declarations.

// --- the extractor, on a miniature declaration file with the same shapes --------------------------
const FIXTURE = `// OpenCode plugin contract 9.9: TypeScript ambient declarations for Psychoscript JS plugins.
// Generated. Do not edit.

/** Slots, declared before the interface that uses them. */
type SlotName = "sidebar.section" | "home.main";
/** A union that wraps onto a second line. */
type FontWeight =
  | "regular"
  | number;
/** An alias with a type parameter and a default. */
type Pair<T = Record<string, number>> = "a" | "b";

interface UiBoxProps {
    /** Identity among siblings across renders. */
    key?: string;
    role?: Role;
    /** Runs on a press. */
    onPress?: UiHandler;
}

interface UiFrameProps {
    key?: string;
    role?: Role;
    direction?: UiDirection;
    /**
     * Runs on secondary click (right-click) with window coordinates \`{ x, y }\`.
     * @since 1.15
     */
    onContextMenu?: UiHandler;
}

// Aliases may follow their use.
type Role = "none" | "button";
type UiDirection = "col" | "row" | "box";
// The enumerations a plugin.toml may use.
type StoreScope = "global" | "session";
type Capability = "network" | "process";
type Platform = "windows" | "macos";
type Channel = "local" | "dev";

interface UiTextProps {
    key?: string;
    weight?: FontWeight;
    pair?: Pair;
}

interface UiLibrary {
    box(props: UiBoxProps, children?: (UiNode | string | number | null | undefined | false)[]): UiNode;
    row(props: UiBoxProps, children?: (UiNode | string | number | null | undefined | false)[]): UiNode;
    row(style: UiBoxProps, props?: UiBoxProps, children?: (UiNode | string | number | null | undefined | false)[]): UiNode;
    frame(props: UiFrameProps, children?: (UiNode | string | number | null | undefined | false)[]): UiNode;
    text(content: string | number, props?: UiTextProps, ...args: (string | number)[]): UiNode;
    hex(color: string): HexColor;
}

interface SessionsService {
    /** Known sessions, optionally filtered by server. */
    List(options?: SessionListOptions): Session[];
}

interface SessionListOptions {
    server?: string;
}

interface MenuItemSpecBase {
    /** Its id within the plugin. */
    id: string;
    /** Its label. */
    title: string;
    /** Ascending order. */
    order?: number;
}

interface LabeledSpec {
    label?: string;
}

// Members are inherited from both bases, in order, before the interface's own.
interface SessionRowMenuItemSpec extends MenuItemSpecBase, LabeledSpec {
    menu: "session.row";
    when?: (sessionId: string) => boolean | null | undefined;
    run: (sessionId: string) => void;
}

// A type parameter with a constraint: a member typed with it is checked against the constraint.
interface SlotSpec<K extends SlotName = SlotName> {
    id: string;
    at: K;
}

// A type parameter with a default, as the context interfaces have since contract 1.22.
interface WindowContext<TOptions = Record<string, unknown>> {
    id: string;
    GetService(name: "Sessions"): SessionsService;
    AddSlot(spec: SlotSpec): Contribution;
    AddMenuItem(spec: SessionRowMenuItemSpec): Contribution;
}
`
{
  const options = { minimum: ["box", "row"], ui: ["frame", "text"], specs: { slot: "SlotSpec", menuItemSessionRow: "SessionRowMenuItemSpec" } }
  const out = extract(FIXTURE, options)
  assert.equal(out.contract, "9.9")
  assert.equal(out.context, "WindowContext")
  // Each constructor maps to the props interfaces its overloads take; `hex` takes none.
  assert.deepEqual(out.ui, {
    box: ["UiBoxProps"],
    row: ["UiBoxProps"],
    frame: ["UiFrameProps"],
    text: ["UiTextProps"],
  })
  assert.deepEqual(out.services, { Sessions: "SessionsService" })
  const frame = out.interfaces.UiFrameProps
  // A member documented across several comment lines is read, and overloads collapse to one name.
  assert.deepEqual(frame.members, ["key", "role", "direction", "onContextMenu"])
  assert.deepEqual(frame.literals.direction, { strings: ["col", "row", "box"], number: false })
  assert.deepEqual(out.interfaces.UiBoxProps.literals.role, { strings: ["none", "button"], number: false })
  assert.deepEqual(out.interfaces.UiTextProps.literals.weight, { strings: ["regular"], number: true })
  // The alias with a type parameter and a default is read and followed.
  assert.deepEqual(out.interfaces.UiTextProps.literals.pair, { strings: ["a", "b"], number: false })
  // A type parameter with a default does not hide the interface; its bases' members come first.
  assert.deepEqual(out.interfaces.WindowContext.members, ["id", "GetService", "AddSlot", "AddMenuItem"])
  assert.deepEqual(out.interfaces.SessionRowMenuItemSpec.members, ["id", "title", "order", "label", "menu", "when", "run"])
  assert.deepEqual(out.interfaces.SessionRowMenuItemSpec.literals.order, { strings: [], number: true })
  assert.deepEqual(out.interfaces.SessionRowMenuItemSpec.literals.menu, { strings: ["session.row"], number: false })
  assert.deepEqual(out.interfaces.SlotSpec.literals.at, { strings: ["sidebar.section", "home.main"], number: false })
  assert.deepEqual(out.manifest.enums, {
    StoreScope: { strings: ["global", "session"], number: false },
    Capability: { strings: ["network", "process"], number: false },
    Platform: { strings: ["windows", "macos"], number: false },
    Channel: { strings: ["local", "dev"], number: false },
  })
  // The manifest enumerations must come from the declarations.
  assert.throws(() => extract(FIXTURE.replace(/^type StoreScope = .*\n/m, ""), options), /has no type StoreScope/)
  assert.throws(() => extract(FIXTURE, { minimum: ["listbox"], ui: [], specs: {} }), /UiLibrary has no listbox\(\)/)
  assert.throws(() => parseDeclarations("// not the header\ninterface UiBoxProps {\n}\n"), /missing the contract header line/)
  // An interface a spec needs must exist; the declarations of an older release lack this one.
  assert.throws(() => extract(FIXTURE.replace("SessionRowMenuItemSpec", "OtherMenuItemSpec"), options), /has no interface SessionRowMenuItemSpec/)
}
{
  // The constructors the GUI scripts call are found from their sources.
  const dir = mkdtempSync(join(tmpdir(), "sidebar-dividers-contract-"))
  try {
    writeFileSync(join(dir, "a.js"), "const a = ui.box({}, []); const b = ui.frame({ direction: \"row\" }, [])\n")
    writeFileSync(join(dir, "b.js"), "module.exports = ui.text(\"x\", { size: 11 })\n")
    assert.deepEqual(usedConstructors(dir), ["box", "frame", "text"])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// --- the guard, against the committed allowlist -------------------------------------------------------
const contract = loadContract()
assert.match(contract.version, /^\d+\.\d+$/)
const props = { direction: "row", key: "sd-gap-top", onContextMenu() {} }
// A valid props object is returned unchanged, so the guard can sit inline in the mock.
assert.equal(contract.ui("frame", props, "test"), props)
const throws = (re, run) => assert.throws(run, (error) => re.test(error.message))
throws(/gui\/init\.js:251: UiBoxProps has no "onContextMenu"/, () => contract.ui("row", { onContextMenu() {} }, "gui/init.js:251"))
throws(/UiBoxProps has no "direction"/, () => contract.ui("row", { direction: "row" }, "gui/init.js"))
throws(/ui\.frame\.direction must be one of "col", "row", "box", not "sideways"/, () => contract.ui("frame", { direction: "sideways" }, "gui/init.js"))
throws(/ui\.text\.weight must be one of "regular", "medium", "semibold", "bold" or a number, not "heavy"/, () => contract.ui("text", { weight: "heavy" }, "gui/init.js"))
assert.equal(contract.ui("text", { weight: 500, size: 11 }, "gui/init.js").weight, 500)
throws(/does not cover ui\.listbox\(\)/, () => contract.ui("listbox", {}, "gui/init.js"))
throws(/WindowContext has no "Nope"/, () => contract.context({}, "gui/init.js").Nope)
assert.equal(typeof contract.context({ AddSlot() {}, AddMenuItem() {} }, "gui/init.js").AddMenuItem, "function")
throws(/ctx\.GetService has no "Nope" service/, () => contract.service("Nope", {}, "gui/init.js"))
throws(/the Sessions service has no "Remove"/, () => contract.service("Sessions", {}, "gui/init.js").Remove)
throws(/slot\.at must be one of "window.bottom"/, () => contract.spec("slot", { id: "x", at: "sidebar.sections" }, "gui/init.js"))
throws(/SlotSpec has no "when"/, () => contract.spec("slot", { id: "x", at: "sidebar.section", when: true }, "gui/init.js"))
throws(/menuEntry\.kind must be one of "item", "group", "separator", not "divider"/, () => contract.spec("menuEntry", { kind: "divider" }, "gui/init.js"))
throws(/MenuOpenSpec has no "anchor"/, () => contract.spec("menuOpen", { anchor: "x" }, "gui/init.js"))
throws(/the allowlist does not cover the "nope" spec/, () => contract.spec("nope", {}, "gui/init.js"))
// The `session.row` menu item (contract 1.22).
const item = { menu: "session.row", id: "row-insert-before", title: "Insert divider before", order: 900, when() {}, run() {} }
assert.equal(contract.spec("menuItemSessionRow", item, "gui/init.js"), item)
throws(/menuItemSessionRow\.menu must be one of "session\.row", not "session\.panel"/, () => contract.spec("menuItemSessionRow", { ...item, menu: "session.panel" }, "gui/init.js"))
throws(/menuItemSessionRow\.order must be a number, not "900"/, () => contract.spec("menuItemSessionRow", { ...item, order: "900" }, "gui/init.js"))
throws(/SessionRowMenuItemSpec has no "label"/, () => contract.spec("menuItemSessionRow", { ...item, label: "x" }, "gui/init.js"))
// The services the row menu relies on.
assert.equal(typeof contract.service("Sessions", { Get() {} }, "gui/init.js").Get, "function")
assert.equal(typeof contract.service("Servers", { Current() {} }, "gui/init.js").Current, "function")
assert.deepEqual(contract.enums.StoreScope.strings, ["global", "session"])
assert.ok(contract.enums.Capability.strings.includes("network"))
assert.equal(contract.has("frame"), true)
assert.equal(contract.has("listbox"), false)
console.log(`contract tests passed (${contract.label})`)
