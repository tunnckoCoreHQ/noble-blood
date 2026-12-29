// Downloads into the cache, and reads what is there.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const modules = join(here, "../../.cache/vectors/node_modules");
// Every checkout and CI use this folder. The name of a file is its checksum, so two versions never mix,
// and a file that did not change under a new URL is there already.
const cache = join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "noble-blood/vectors");

// The checksum of each URL, in the form that npm uses. `--update` adds the ones that are missing.
export const pinsPath = join(here, "pins.json");
const pins = JSON.parse(readFileSync(pinsPath, "utf8"));
const update = process.argv.includes("--update");

// What this process read: the pin of each URL, and the URLs that were not in the cache.
export const used = { pins: {}, downloaded: [] };

const checksum = (bytes) => `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
const pathOf = (pin) => join(cache, Buffer.from(pin.replace("sha512-", ""), "base64").toString("hex"));

// The path of a file in the cache. It is downloaded only when it is not there with the right checksum.
export async function download(url) {
  const pin = pins[url];
  if (!pin && !update) {
    throw new Error(`${url} has no checksum in pins.json, and \`--update\` adds it`);
  }
  if (pin && existsSync(pathOf(pin)) && checksum(readFileSync(pathOf(pin))) === pin) {
    used.pins[url] = pin;
    return pathOf(pin);
  }

  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) {
    throw new Error(`${url} gave the status ${response.status}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const got = checksum(bytes);
  if (pin && got !== pin) {
    throw new Error(`${url} has the checksum ${got}, and pins.json has ${pin}`);
  }

  // Another checkout can write the same file at this moment.
  const path = pathOf(got);
  mkdirSync(cache, { recursive: true });
  writeFileSync(`${path}.${process.pid}.part`, bytes);
  renameSync(`${path}.${process.pid}.part`, path);
  used.pins[url] = got;
  used.downloaded.push(url);
  return path;
}

export async function readText(url) {
  return readFileSync(await download(url), "utf8");
}

export async function readJson(url) {
  return JSON.parse(await readText(url));
}

// One file of a ZIP archive.
export function unzip(archive, name) {
  return execFileSync("unzip", ["-p", archive, name], { encoding: "utf8", maxBuffer: 2 ** 28 });
}

// The noble libraries, unpacked as npm would do it, because noble-curves imports noble-hashes.
const nobleVersions = { hashes: "2.5.1", curves: "2.5.2", ciphers: "2.5.0", "post-quantum": "0.8.1" };

export const nobleVersion = (name) => nobleVersions[name];

export async function installNoble() {
  rmSync(modules, { recursive: true, force: true });
  for (const [name, version] of Object.entries(nobleVersions)) {
    const archive = await download(`https://registry.npmjs.org/@noble/${name}/-/${name}-${version}.tgz`);
    const folder = join(modules, "@noble", name);
    mkdirSync(folder, { recursive: true });
    execFileSync("tar", ["-xzf", archive, "-C", folder, "--strip-components=1"]);
  }
}

export const noble = (path) => import(join(modules, "@noble", path));
