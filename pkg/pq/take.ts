// Writes `taken.blood`: the arithmetic of ML-KEM and the combiner of X-Wing from blood-pq. The page
// lat.md/adr/0004-a-copy-of-blood-pq.md says why it is a copy. Git checks what it fetches against the
// commit, and nothing of blood-pq runs. Run it from the root of the repo:
//
//   bun pkg/pq/take.ts          writes the file again
//   bun pkg/pq/take.ts check    fails when the file is not what the script writes
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const repo = "https://github.com/thevilledev/blood-pq"
const commit = "8054e659f5f6f955a65acf3f5885ef78c89e1c58"
const target = "pkg/pq/taken.blood"

// These files have nothing but private code. The other two also have an API, with errors and functions
// that ask the system for randomness, so only the named definitions come from them.
const whole = ["field", "ntt", "sampling", "encoding", "kpke"].map((name) => `mlkem/src/${name}.blood`)
const parts = {
  "mlkem/src/mlkem.blood": ["DecapsKeyLayout", "decaps_key_layout", "keygen_internal", "encaps_internal", "decaps_internal"],
  "xwing/src/xwing.blood": ["LABEL", "X25519_BASE", "combine"],
}

// The first of the two changes to the code. Blood checks each sum, difference, and product for an overflow with a
// branch, and these are all the functions that calculate with secret numbers. Clang removes only some of the
// checks, and other ones in each build. No number comes near the limit, so the attribute changes no result.
const unchecked = ["fq_add", "fq_sub", "fq_mul", "compress", "decompress", "sample_poly_cbd"]

// The other change: every wipe is the one of `noble_blood.core`, because its barrier does not depend on the
// version of Blood. Before 0.0.27, LLVM 18 to 20 drop the call of a function that only does the native one, such as
// `wipe_vec`.
const ownWipes = (text: string) => text.replaceAll("std.mem.volatile_zero_slice(", "noble_blood.core.wipe(")

const dir = mkdtempSync(join(tmpdir(), "blood-pq-"))
const git = (...args: string[]) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" })
const sources = new Map<string, string>()
try {
  git("init", "--quiet")
  git("fetch", "--quiet", "--depth", "1", repo, commit)
  for (const path of [...whole, ...Object.keys(parts), "LICENSE"]) {
    sources.set(path, git("show", `${commit}:${path}`))
  }
} finally {
  rmSync(dir, { recursive: true })
}

const body = (path: string) => sources.get(path)!.replace(/^[\s\S]*?^namespace \w+\n+/m, "").trimEnd()

// A definition is its comments and attributes, then all lines up to the one that closes it.
const definition = (path: string, name: string) => {
  const pattern = new RegExp(`^(?:(?:///|@).*\\n)*priv (?:fn|const|struct) ${name}\\b(?:.*[^{[(\\n]$|[\\s\\S]*?^[}\\]]$)`, "m")
  const found = body(path).match(pattern)
  if (!found) throw new Error(`${path} has no ${name}`)
  return found[0]
}

const uncheck = (text: string) => unchecked.reduce((code, name) => {
  const pieces = code.split(`\npriv fn ${name}(`)
  if (pieces.length !== 2) throw new Error(`there is not one function ${name}`)
  return pieces.join(`\n@overflow(wrap)\npriv fn ${name}(`)
}, text)

const license = sources.get("LICENSE")!.trimEnd().split("\n").map((line) => `/// ${line}`.trimEnd()).join("\n")
const header = `/// The arithmetic of ML-KEM and the combiner of X-Wing, UNAUDITED, copied by \`take.ts\`, which only adds
/// \`@overflow(wrap)\` to ${unchecked.length} functions and calls \`noble_blood.core.wipe\`. Do not edit it.
///
/// From ${repo} at the commit ${commit}.
///
${license}
namespace noble_blood.pq
`
const sections = [
  ...whole.map((path) => [path, body(path)]),
  ...Object.entries(parts).map(([path, names]) => [path, names.map((name) => definition(path, name)).join("\n\n")]),
]
const out = ownWipes(uncheck(`${header}\n${sections.map(([path, text]) => `// From ${path}\n\n${text}`).join("\n\n")}\n`))

if (process.argv[2] === "check") {
  if (readFileSync(target, "utf8") !== out) throw new Error(`${target} is not what take.ts writes`)
  console.log(`${target} is what ${commit} has, with @overflow(wrap) on ${unchecked.join(", ")}, and our wipe`)
} else {
  writeFileSync(target, out)
}
