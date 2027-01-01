// Writes the tables of docs/guide/speed.md from the medians. The names of the columns and the form of a factor, such as
// "38x", are also what site/speed-tables.ts looks for.
const groups = [
  ["Hashes", ["SHA-256", "SHA3-256", "HMAC-SHA-256"]],
  ["Ciphers", ["AES-256-GCM", "ChaCha20-Poly1305"]],
  ["Signatures", ["Ed25519", "ECDSA-P-256", "ECDSA-P-384", "ECDSA-secp256k1", "Schnorr", "Recovery", "RSA-2048"]],
  ["Key exchange", ["X25519"]],
  ["Post-quantum", ["ML-KEM-768", "X-Wing", "ML-DSA-65", "SLH-DSA-SHA2-128f"]],
  ["Passwords", ["Argon2id", "scrypt", "PBKDF2-SHA-256"]],
];

export const javaScript = "noble (JavaScript)";

const digits = (value) => (value >= 100 ? Math.round(value).toLocaleString("en-US") : value.toPrecision(3));
const percent = (value) => `${value < 10 ? value.toFixed(1) : Math.round(value)}%`;

// Rounded down, so the table never promises more than the measurement.
function factor(nanoseconds, name) {
  if (!nanoseconds[name] || !nanoseconds[javaScript]) {
    return "";
  }
  const times = nanoseconds[javaScript].median / nanoseconds[name].median;
  return `**${times >= 10 ? Math.floor(times) : (Math.floor(times * 10) / 10).toFixed(1)}x**`;
}

// A case that is a number is the length of its input in bytes, and its group counts in MB/s.
function speed({ what, nanoseconds }, name) {
  if (!nanoseconds[name]) {
    return "none";
  }
  const { median } = nanoseconds[name];
  return digits(Number(what) ? (Number(what) / median) * 1000 : 1e9 / median);
}

const sizes = { 1024: "1 KB", 16384: "16 KB", 1048576: "1 MB" };
const label = ({ algorithm, what }) => `${algorithm}, ${Number(what) ? (sizes[what] ?? `${what} B`) : what}`;

function groupTable([title, algorithms], measured) {
  const rows = measured.filter(({ algorithm }) => algorithms.includes(algorithm));
  if (!rows.length) {
    return [];
  }

  const unit = Number(rows[0].what) ? "MB/s" : "calls/s";
  const cells = (row) => [label(row), factor(row.nanoseconds, "AWS-LC"), speed(row, "AWS-LC"), factor(row.nanoseconds, "pure Blood"), speed(row, "pure Blood"), speed(row, javaScript)];
  const lines = [["Call", "AWS-LC", unit, "pure Blood", unit, `JavaScript, ${unit}`], ["---", ...Array(5).fill("---:")], ...rows.map(cells)];
  return [`### ${title}\n\n${lines.map((line) => `| ${line.join(" | ")} |`).join("\n")}`];
}

function largestSpread(measured, names) {
  const spreads = measured.flatMap(({ nanoseconds }) => names.flatMap((name) => nanoseconds[name]?.spread ?? []));
  return spreads.length ? percent(Math.max(...spreads)) : "none";
}

export function speedTables(measured, rounds) {
  const ours = largestSpread(measured, ["AWS-LC", "pure Blood"]);
  const theirs = largestSpread(measured, [javaScript]);
  const spread = `The ${rounds} rounds differed by at most ${ours} for noble-blood and ${theirs} for JavaScript, counted as half of the distance between the slowest and the fastest round.`;
  return [...groups.flatMap((group) => groupTable(group, measured)), spread].join("\n\n");
}

export function smallTable(small, nothingMs, rounds) {
  const programs = Object.entries(small);
  const rows = programs.map(([name, { bytes, memoryKb, runMs }]) => `| ${name} | ${bytes.toLocaleString("en-US")} | ${runMs.median.toFixed(2)} | ${(memoryKb.median / 1024).toFixed(1)} |`);
  const most = Math.max(nothingMs.spread, ...programs.map(([, { runMs }]) => runMs.spread));
  return [
    "| Small program | Size, bytes | Time, ms | Memory, MB |\n| --- | ---: | ---: | ---: |",
    ...rows,
    `| \`true\`, which does nothing | | ${nothingMs.median.toFixed(2)} | |`,
    `\nThe times of the ${rounds} rounds differed by at most ${percent(most)}, counted in the same way.`,
  ].join("\n");
}
