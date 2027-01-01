// Runs every published test vector and the comparison with the noble libraries. Each one runs with AWS-LC and with
// the pure-Blood code. `tools/vectors.sh` starts it.
//
//   run.mjs <program>            all, with the checks of the counts and of the tables in the documents
//   run.mjs <program> --update   the same, and writes `expected.json` and `pins.json`
//   run.mjs <program> <job>      one source or one comparison, as JSON. The first form starts these.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { comparisons } from "./compare.mjs";
import { installNoble, pinsPath, used } from "./fetch.mjs";
import { sources } from "./sources.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const expectedPath = join(here, "expected.json");
const jobs = { ...sources, ...comparisons };
// What the program takes as its argument.
const implementations = ["AWS-LC", "pure-Blood"];

function judgeVector(vector, results, implementation) {
  if (vector.onlyAwsLc && implementation !== "AWS-LC") {
    return vector.calls.every((_, i) => results[i] === "!Error.Unsupported");
  }
  if (vector.judge && !vector.judge(results)) {
    return false;
  }
  return vector.calls.every(([, want], i) => (typeof want === "function" ? want(results[i]) : want === results[i]));
}

// One line of the result for each line of the input.
function callProgram(program, implementation, input) {
  return new Promise((done, fail) => {
    const child = execFile(program, [implementation], { encoding: "utf8", maxBuffer: 2 ** 30 }, (error, stdout, stderr) => {
      const results = stdout.split("\n");
      if (error || results.length !== input.split("\n").length + 1) {
        fail(new Error(`the program with ${implementation} ended after ${results.length - 1} calls: ${error?.message ?? ""} ${stderr}`));
      } else {
        done(results);
      }
    });
    child.stdin.on("error", () => {}); // The status of the program says more.
    child.stdin.end(input);
  });
}

async function runJob(program, name) {
  const counts = {};
  const failures = [];
  const vectors = [];
  const seen = new Set();
  const count = (algorithm) => (counts[algorithm] ??= { passed: 0, failed: 0, leftOut: {} });
  const leaveOut = (algorithm, reason) => {
    const { leftOut } = count(algorithm);
    leftOut[reason] = (leftOut[reason] ?? 0) + 1;
  };

  for await (const vector of jobs[name].vectors()) {
    if (vector.leftOut) {
      leaveOut(vector.algorithm, vector.leftOut);
      continue;
    }
    const id = createHash("sha256").update(vector.calls.map(([call]) => call).join("\n")).digest("base64");
    if (seen.has(id)) {
      leaveOut(vector.algorithm, "the same input as another vector");
      continue;
    }
    seen.add(id);
    vectors.push(vector);
  }

  const input = vectors.flatMap(({ calls }) => calls.map(([call]) => call)).join("\n");
  const results = await Promise.all(implementations.map((implementation) => callProgram(program, implementation, input)));

  // A vector passes only when every implementation gives the right result. For RSA, pure Blood has to say that it has none.
  let at = 0;
  for (const vector of vectors) {
    const wrong = implementations.filter((implementation, i) => {
      const own = results[i].slice(at, at + vector.calls.length);
      if (judgeVector(vector, own, implementation)) {
        return false;
      }
      failures.push(vector.calls.map(([call, want], j) => `${implementation}: ${call.slice(0, 300)}\n  wants ${want}\n  gives ${own[j]}`.slice(0, 900)).join("\n"));
      return true;
    });
    at += vector.calls.length;
    if (wrong.length === 0) {
      count(vector.algorithm).passed++;
    } else {
      count(vector.algorithm).failed++;
    }
  }
  return { counts, failures: failures.slice(0, 3), used };
}

async function runAll(program, options) {
  // The comparisons take the longest, so they start first.
  const queue = Object.keys({ ...comparisons, ...sources });
  const results = {};
  const start = promisify(execFile);
  const work = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      const started = performance.now();
      const { stdout } = await start(process.execPath, [fileURLToPath(import.meta.url), program, name, ...options], { maxBuffer: 2 ** 26 }).catch((error) => {
        console.error(`error: ${name} did not run: ${error.stderr}`);
        process.exit(1);
      });
      results[name] = JSON.parse(stdout);
      console.log(`${name}: ${((performance.now() - started) / 1000).toFixed(1)} s`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), 6) }, work));
  return results;
}

const number = (value) => value.toLocaleString("en-US");
const sum = (values) => values.reduce((total, value) => total + value, 0);

function printCounts(counts) {
  for (const [title, algorithms] of Object.entries(counts)) {
    console.log(`\n${title}`);
    for (const [algorithm, { passed, failed, leftOut }] of Object.entries(algorithms)) {
      console.log(`  ${algorithm.padEnd(22)} ${number(passed).padStart(7)} passed ${number(failed).padStart(5)} failed ${number(sum(Object.values(leftOut))).padStart(6)} left out`);
      for (const [reason, times] of Object.entries(leftOut)) {
        console.log(`  ${"".padEnd(22)} ${number(times).padStart(7)} left out: ${reason}`);
      }
    }
  }
}

// `SHA-256` and `SHA-512` are in one family, so a row of a table stays short.
const families = [
  [/^HMAC-/, "HMAC"], [/^HKDF-/, "HKDF"], [/^PBKDF2-/, "PBKDF2"], [/^Argon2/, "Argon2"], [/^SHA-/, "SHA-2"], [/^SHA3-/, "SHA-3"], [/^AES-/, "AES-GCM"], [/^ML-KEM-/, "ML-KEM"],
  [/^ML-DSA-/, "ML-DSA"], [/^SLH-DSA-/, "SLH-DSA"], [/^ECDSA/, "ECDSA"], [/^ECDH/, "ECDH"], [/^RSA-/, "RSA"],
];
const familyOf = (algorithm) => families.find(([pattern]) => pattern.test(algorithm))?.[1] ?? algorithm;

// The rows that the README and the page docs/guide/vectors.md must have.
function tableRows(counts, group) {
  const rows = { readme: [], docs: [] };
  for (const { title, link } of Object.values(group)) {
    const entries = Object.entries(counts[title]);
    const names = [...new Set(entries.filter(([, { passed }]) => passed > 0).map(([algorithm]) => familyOf(algorithm)))];
    const row = `| ${link} | ${names.join(", ")} | ${number(sum(entries.map(([, { passed }]) => passed)))} |`;
    if (!rows.readme.includes(row)) {
      rows.readme.push(row);
    }

    const reasons = {};
    for (const [, { leftOut }] of entries) {
      for (const [reason, times] of Object.entries(leftOut)) {
        reasons[reason] = (reasons[reason] ?? 0) + times;
      }
    }
    for (const [reason, times] of Object.entries(reasons)) {
      rows.docs.push(`| ${title} | ${number(times)} | ${reason[0].toUpperCase()}${reason.slice(1)} |`);
    }
  }
  return rows;
}

function checkDocuments(counts) {
  const parts = [tableRows(counts, sources), tableRows(counts, comparisons)];
  const wanted = {
    "README.md": parts.flatMap(({ readme }) => readme),
    "docs/guide/vectors.md": parts.flatMap(({ docs }) => docs),
  };
  let missing = 0;
  for (const [path, rows] of Object.entries(wanted)) {
    const file = join(here, "../..", path);
    const text = existsSync(file) ? readFileSync(file, "utf8") : "";
    const absent = rows.filter((row) => !text.includes(`${row}\n`));
    if (absent.length > 0) {
      console.error(`\nerror: ${path} does not have these rows:\n${absent.join("\n")}`);
      missing += absent.length;
    }
  }
  return missing === 0;
}

function checkCounts(counts) {
  const expected = existsSync(expectedPath) ? JSON.parse(readFileSync(expectedPath, "utf8")) : {};
  let same = true;
  for (const title of new Set([...Object.keys(expected), ...Object.keys(counts)])) {
    for (const algorithm of new Set([...Object.keys(expected[title] ?? {}), ...Object.keys(counts[title] ?? {})])) {
      const [want, got] = [expected[title]?.[algorithm], counts[title]?.[algorithm]].map((value) => JSON.stringify(value));
      if (want !== got) {
        console.error(`\nerror: ${title}, ${algorithm}: expected.json has ${want}, and the run gave ${got}`);
        same = false;
      }
    }
  }
  return same;
}

const [program, option] = process.argv.slice(2);
if (jobs[option]) {
  console.log(JSON.stringify(await runJob(program, option)));
  process.exit();
}

await installNoble();
const results = await runAll(program, option ? [option] : []);

// The noble libraries are the files that this process read itself.
const files = [used, ...Object.values(results).map((result) => result.used)];
const pins = Object.assign({}, ...files.map((file) => file.pins));
const downloaded = new Set(files.flatMap((file) => file.downloaded));
console.log(`\n${Object.keys(pins).length} files, ${downloaded.size} downloaded`);
for (const url of downloaded) {
  console.log(`  ${url}`);
}

const counts = {};
for (const [name, { title }] of Object.entries(jobs)) {
  counts[title] ??= {};
  for (const [algorithm, { passed, failed, leftOut }] of Object.entries(results[name].counts)) {
    // Only a comparison is in parts, and it leaves out nothing.
    const before = counts[title][algorithm] ?? { passed: 0, failed: 0 };
    counts[title][algorithm] = { passed: before.passed + passed, failed: before.failed + failed, leftOut };
  }
}
printCounts(counts);

const failures = Object.values(results).flatMap((result) => result.failures);
if (failures.length > 0) {
  console.error(`\nerror: vectors failed, such as:\n${failures.join("\n\n")}`);
  process.exit(1);
}
if (option === "--update") {
  writeFileSync(expectedPath, `${JSON.stringify(counts, undefined, 2)}\n`);
  const sorted = Object.fromEntries(Object.entries(pins).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(pinsPath, `${JSON.stringify(sorted, undefined, 2)}\n`);
}
const checks = [checkCounts(counts), checkDocuments(counts)];
if (checks.includes(false)) {
  process.exit(1);
}
console.log("\nok: every vector passed, and every count is the expected one");
