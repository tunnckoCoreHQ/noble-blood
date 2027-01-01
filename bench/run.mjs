// Measures noble-blood with AWS-LC and in pure Blood, and the noble libraries. `bench/run.sh` starts it, and the page
// docs/guide/speed.md says how it measures.
//
//   run.mjs <folder with the programs> [<file for the results as JSON>]
import { execFileSync, spawn } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { download, installNoble, nobleVersion } from "../tools/vectors/fetch.mjs";

const [programs, output] = process.argv.slice(2);
const core = process.env.BENCH_CORE ?? "4";
const rounds = Number(process.env.BENCH_ROUNDS ?? 7);

// Each case runs in a process of its own. Node needs the longer warm-up, because it compiles the code while it runs.
const warmUp = { native: 50, node: 700 };
const time = 200;

const lengths = [64, 1024, 16384, 1048576];
const bulk = ["SHA-256", "SHA3-256", "AES-256-GCM", "ChaCha20-Poly1305"].flatMap((name) => lengths.map((length) => [name, `${length}`]));
const signers = ["Ed25519", "ECDSA-P-256", "ECDSA-P-384", "ECDSA-secp256k1", "Schnorr"].flatMap((name) =>
  ["sign", ...(name.startsWith("ECDSA-P") ? ["sign_randomized"] : []), "verify"].map((what) => [name, what]),
);
// BENCH_ONLY names the rows to repeat, such as "SHA-256 64,X25519 agree".
const only = process.env.BENCH_ONLY?.split(",");
const cases = [
  ...bulk,
  ["HMAC-SHA-256", "32"],
  ...["Argon2id", "scrypt", "PBKDF2-SHA-256"].map((name) => [name, "hash"]),
  ...signers,
  ["Recovery", "recover"],
  ["RSA-2048", "sign"],
  ["RSA-2048", "verify"],
  ["X25519", "agree"],
  ...["ML-KEM-768", "X-Wing"].flatMap((name) => [[name, "encapsulate"], [name, "decapsulate"]]),
  ...["ML-DSA-65", "SLH-DSA-SHA2-128f"].flatMap((name) => [[name, "sign"], [name, "verify"]]),
].filter((of) => !only || only.includes(of.join(" ")));

// All messages of this set together need a representative number of tries, so the mean is the time of an average signature.
const messagesUrl = "https://raw.githubusercontent.com/C2SP/CCTV/b88c4b206254ac543df240097e0f1fcc6a664821/ML-DSA/benchmark/ML-DSA-65.json";
const messagesPin = "sha512-l7gE2rwgYKF7ZWt7qzYPFPeV3eoiDewMv500QRZRz/RtCzvadoIXzWopHtnAbdJcJF3P6Jvheq6qioyrsCjOGQ==";

const calls = fileURLToPath(new URL("calls.mjs", import.meta.url));
const nativeProgram = join(programs, "bench_calls");
const runners = {
  "AWS-LC": (of) => [nativeProgram, "AWS-LC", ...of, warmUp.native, time],
  "pure Blood": (of) => [nativeProgram, "pure-Blood", ...of, warmUp.native, time],
  "noble (JavaScript)": (of) => [process.execPath, calls, ...of, warmUp.node, time],
};
const names = Object.keys(runners);

// Pure Blood and the noble libraries have no RSA.
const runs = ([algorithm], name) => algorithm !== "RSA-2048" || name === "AWS-LC";

const onCore = (command, options) => execFileSync("taskset", ["-c", core, ...command.map(String)], { encoding: "utf8", stdio: ["pipe", "pipe", "inherit"], ...options });
const sorted = (values) => [...values].sort((a, b) => a - b);
const median = (values) => {
  const all = sorted(values);
  const middle = all.length >> 1;
  return all.length % 2 ? all[middle] : (all[middle - 1] + all[middle]) / 2;
};
// Half of the distance between the slowest and the fastest round, in percent of the median.
const spread = (values) => (100 * (Math.max(...values) - Math.min(...values))) / 2 / median(values);
const summary = (values) => ({ median: median(values), spread: spread(values), rounds: values });

await installNoble();
const messages = JSON.parse(readFileSync(await download(messagesUrl, messagesPin), "utf8")).join("\n");

// A new key for each run of this script. Every round signs with the same one.
const rsaKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "der" }).toString("hex");
const inputOf = ([algorithm]) => (algorithm === "RSA-2048" ? `${messages.split("\n")[0]}\n${rsaKey}` : messages);

// How busy the other cores are, in percent. Their work takes heat and memory from the core that measures.
function otherCores() {
  const times = cpus().filter((_, i) => i !== Number(core)).map(({ times }) => times);
  const total = times.reduce((sum, { user, nice, sys, idle, irq }) => sum + user + nice + sys + idle + irq, 0);
  return { total, idle: times.reduce((sum, { idle }) => sum + idle, 0) };
}
const busySince = (start) => {
  const end = otherCores();
  return 100 * (1 - (end.idle - start.idle) / (end.total - start.total));
};
const loads = [];

// The rounds go around all cases and all three, so a change of the clock of the processor meets each of them.
const nanoseconds = cases.map(() => names.map(() => []));
const results = cases.map(() => new Set());
for (let round = 1; round <= rounds; round++) {
  const start = otherCores();
  cases.forEach((of, i) => {
    names.forEach((_, turn) => {
      const place = (turn + round) % names.length;
      if (!runs(of, names[place])) {
        return;
      }
      const [elapsed, count, digest] = onCore(runners[names[place]](of), { input: inputOf(of) }).split(" ");
      nanoseconds[i][place].push(Number(elapsed) / Number(count));
      results[i].add(digest);
    });
    if (results[i].size !== 1) {
      throw new Error(`${of.join(" ")} does not give the same result everywhere`);
    }
  });
  loads.push(busySince(start));
  console.error(`round ${round} of ${rounds}, the other cores were ${loads.at(-1).toFixed(0)}% busy`);
}

// The small program. Its peak memory is read while it waits for the end of its input, after its work.
function peakMemory(path) {
  return new Promise((done, fail) => {
    const child = spawn("taskset", ["-c", core, path], { stdio: ["pipe", "pipe", "inherit"] });
    child.on("error", fail);
    child.stdout.once("data", (text) => {
      const status = readFileSync(`/proc/${child.pid}/status`, "utf8");
      child.once("exit", () => (`${text}` === "true" ? done(Number(status.match(/VmHWM:\s+(\d+) kB/)[1])) : fail(new Error(`${path} gave ${text}`))));
      child.stdin.end();
    });
  });
}

// Bash starts the program many times, so the time has the start of a process, the work, and its end. The program `true`,
// which does nothing, shows how much of it is Bash and the kernel.
const starts = 200;
const loop = `TIMEFORMAT=%R; { time for i in {1..${starts}}; do "$1" < /dev/null > /dev/null; done; } 2>&1`;
const timeToRun = (path) => (1000 * Number(onCore(["bash", "-c", loop, "bash", path]))) / starts;
const nothing = execFileSync("bash", ["-c", "type -P true"], { encoding: "utf8" }).trim();

const small = {};
for (const [name, program] of [["AWS-LC", "small_awslc"], ["pure Blood", "small_pure"]]) {
  const path = join(programs, program);
  const [memory, run] = [[], []];
  for (let round = 0; round < rounds; round++) {
    memory.push(await peakMemory(path));
    run.push(timeToRun(path));
  }
  small[name] = { bytes: statSync(path).size, memoryKb: summary(memory), runMs: summary(run) };
}

const nothingMs = summary(Array.from({ length: rounds }, () => timeToRun(nothing)));

const processor = readFileSync("/proc/cpuinfo", "utf8").match(/model name\s*: (.*)/)[1];
const setup = { processor, core, rounds, otherCoresBusy: loads, node: process.version, noble: Object.fromEntries(["hashes", "curves", "ciphers", "post-quantum"].map((name) => [name, nobleVersion(name)])) };
const measured = cases.map(([algorithm, what], i) => ({ algorithm, what, nanoseconds: Object.fromEntries(names.flatMap((name, j) => (runs(cases[i], name) ? [[name, summary(nanoseconds[i][j])]] : []))) }));

const digits = (value) => (value >= 100 ? Math.round(value).toLocaleString("en-US") : value.toPrecision(3));
const cell = ({ what }, times) => {
  if (!times) {
    return "none";
  }
  const { median: ns, spread: percent } = times;
  const bytes = Number(what);
  const value = bytes >= 64 ? `${digits((bytes / ns) * 1000)} MB/s` : `${digits(1e9 / ns)}/s`;
  return `${value} ±${percent < 10 ? percent.toFixed(1) : Math.round(percent)}%`;
};
console.log(`${processor}, core ${core}, Node ${process.version}, the median of ${rounds} rounds, with the other cores ${median(loads).toFixed(0)}% busy\n`);
console.log(`| Algorithm | Call | ${names.join(" | ")} |\n| --- | --- | ${names.map(() => "---:").join(" | ")} |`);
for (const row of measured) {
  const what = Number(row.what) ? `${Number(row.what).toLocaleString("en-US")} bytes` : row.what;
  console.log(`| ${row.algorithm} | ${what} | ${names.map((name) => cell(row, row.nanoseconds[name])).join(" | ")} |`);
}
console.log("\n| Small program | Size | Start, work, and end | Peak memory |\n| --- | ---: | ---: | ---: |");
for (const [name, { bytes, memoryKb, runMs }] of Object.entries(small)) {
  console.log(`| ${name} | ${bytes.toLocaleString("en-US")} bytes | ${runMs.median.toFixed(2)} ms ±${runMs.spread.toFixed(1)}% | ${(memoryKb.median / 1024).toFixed(1)} MB |`);
}
console.log(`| \`true\`, which does nothing | | ${nothingMs.median.toFixed(2)} ms ±${nothingMs.spread.toFixed(1)}% | |`);
if (output) {
  writeFileSync(output, `${JSON.stringify({ setup, measured, small, nothingMs }, null, 2)}\n`);
}
