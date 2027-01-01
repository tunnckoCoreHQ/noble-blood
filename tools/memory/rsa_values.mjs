// Makes `rsa_values.h`, the RSA key of `tools/memory.sh` and the values between the steps of a signature that give it away. Blood has
// no RSA of its own to compute them, so they are made here, one time. Each run makes another key:
//
//   node tools/memory/rsa_values.mjs > tools/memory/rsa_values.h
import { generateKeyPairSync, sign } from "node:crypto";

const number = (bytes) => BigInt(`0x${bytes.toString("hex")}`);
const bytesOf = (value, length) => Buffer.from(value.toString(16).padStart(2 * length, "0"), "hex");

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = privateKey.export({ format: "jwk" });
const key = Object.fromEntries(["n", "e", "d", "p", "q", "dp", "dq", "qi"].map((name) => [name, number(Buffer.from(jwk[name], "base64url"))]));
const { n, p, q, qi } = key;

// The program signs 32 bytes of 7 with PKCS#1 v1.5 and SHA-256. One half of this signature and the whole one give a prime. The two
// halves have to make the signature of OpenSSL, as in section 5.1.2 of RFC 8017, so the numbers here are right.
const signature = number(sign("sha256", Buffer.alloc(32, 7), privateKey));
const [halfP, halfQ] = [signature % p, signature % q];
if ((halfQ + q * (((((halfP - halfQ) * qi) % p) + p) % p)) % n !== signature) {
  throw new Error("the values do not make the signature");
}

// AWS-LC multiplies modulo a prime in the form of Montgomery, where 2^1024 stands for 1.
const r = 1n << 1024n;
const values = [
  ["n", bytesOf(n, 256)], ["e", bytesOf(key.e, 3)], ["PKCS#8", privateKey.export({ type: "pkcs8", format: "der" })],
  ["d", bytesOf(key.d, 256)], ["p", bytesOf(p, 128)], ["q", bytesOf(q, 128)], ["dp", bytesOf(key.dp, 128)], ["dq", bytesOf(key.dq, 128)], ["qi", bytesOf(qi, 128)],
  ["p less 1", bytesOf(p - 1n, 128)], ["q less 1", bytesOf(q - 1n, 128)],
  ["Montgomery square of p", bytesOf((r * r) % p, 128)], ["Montgomery square of q", bytesOf((r * r) % q, 128)],
  ["qi in the form of Montgomery", bytesOf((qi * r) % p, 128)],
  ["signature modulo p", bytesOf(halfP, 128)], ["signature modulo q", bytesOf(halfQ, 128)],
];

// The same bytes as `memory_secret` gives for the name. The program holds only the masked ones, so the search does not find them there.
function maskOf(name, length) {
  const wrap = (value) => value & 0xffffffffffffffffn;
  let seed = 0x6e6f626c65n;
  for (const byte of Buffer.from(name)) {
    seed = wrap((seed ^ BigInt(byte)) * 0x100000001b3n);
  }
  return Buffer.from(Array.from({ length }, (_, i) => {
    let z = wrap(seed + BigInt(i + 1) * 0x9e3779b97f4a7c15n);
    z = wrap((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
    z = wrap((z ^ (z >> 27n)) * 0x94d049bb133111ebn);
    return Number(((z ^ (z >> 31n)) >> 24n) & 0xffn);
  }));
}

console.log("// Made by rsa_values.mjs. Nobody uses this key for anything else. Each value is masked with `memory_secret` of its name.");
console.log(`#define RSA_VALUES ${values.length}\n#define RSA_FIRST_SECRET 3`);
console.log("static const struct { const char *name; uint32_t len; uint8_t masked[1300]; } rsa_values[RSA_VALUES] = {");
for (const [name, value] of values) {
  const mask = maskOf(name, value.length);
  const masked = value.map((byte, i) => byte ^ mask[i]);
  console.log(`    {"${name}", ${value.length}, {${[...masked].map((byte) => (byte).toString()).join(",")}}},`);
}
console.log("};");
