// Downloads into the cache, and reads what is there.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
export const cache = join(root, ".cache/vectors");

// The path of a file in the cache. `hash` is its checksum, such as `sha256-<hex>`. A URL without one
// has to name a commit, which cannot change.
export async function download(url, hash) {
  if (!hash && !/\/[0-9a-f]{40}\//.test(url)) {
    throw new Error(`${url} has no checksum and no commit`);
  }
  const path = join(cache, "files", new URL(url).host, new URL(url).pathname);
  if (!existsSync(path)) {
    const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
    if (!response.ok) {
      throw new Error(`${url} gave the status ${response.status}`);
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(`${path}.part`, Buffer.from(await response.arrayBuffer()));
    renameSync(`${path}.part`, path);
  }

  if (hash) {
    const [algorithm, want] = hash.split(/-(.*)/);
    const got = createHash(algorithm).update(readFileSync(path)).digest(want.endsWith("=") ? "base64" : "hex");
    if (got !== want) {
      rmSync(path);
      throw new Error(`${url} has the checksum ${algorithm}-${got}, and the repo expects ${hash}`);
    }
  }
  return path;
}

export async function readText(url, hash) {
  return readFileSync(await download(url, hash), "utf8");
}

export async function readJson(url) {
  return JSON.parse(await readText(url));
}

// One file of a ZIP archive.
export function unzip(archive, name) {
  return execFileSync("unzip", ["-p", archive, name], { encoding: "utf8", maxBuffer: 2 ** 28 });
}

// The noble libraries, unpacked as npm would do it, because noble-curves imports noble-hashes.
const nobleVersions = {
  hashes: ["2.5.1", "sha512-mhnBGOEFngMqupzVZ3fN0kiDrb5SMM9mXnG3FE4FlUSR+wRlaUr1P5GGvTc7aaiZfW5ZtDwPMILuy7IyNpIE4g=="],
  curves: ["2.5.2", "sha512-3bU/EFdhd0MOqZOtnbY3LleUMT4ZFoGJxSWo8vZkmDnsxcQ3iUPHJ0F9PV6nQHo3RAaAG9VGy/OJYQUCk93meQ=="],
  ciphers: ["2.5.0", "sha512-8GB6VZwFrAex77/Mu3UBHhoTKxod8lc0yXxoGyhhyp9uXDLBVE4LoIQCJyOcQInmU7s7GcT0jqa3Vm7aTu7Xww=="],
  "post-quantum": ["0.8.1", "sha512-Z0xcFaLfURnLVOv5cr2a++ISaHxYd8a61lJAYjwMYfEWZvhC6tdaacSK5mIuLTnDEjVNq63CHJv9Y4Xm4rDdvg=="],
};

export const nobleVersion = (name) => nobleVersions[name][0];

export async function installNoble() {
  rmSync(join(cache, "node_modules"), { recursive: true, force: true });
  for (const [name, [version, hash]] of Object.entries(nobleVersions)) {
    const archive = await download(`https://registry.npmjs.org/@noble/${name}/-/${name}-${version}.tgz`, hash);
    const folder = join(cache, "node_modules/@noble", name);
    mkdirSync(folder, { recursive: true });
    execFileSync("tar", ["-xzf", archive, "-C", folder, "--strip-components=1"]);
  }
}

export const noble = (path) => import(join(cache, "node_modules/@noble", path));
