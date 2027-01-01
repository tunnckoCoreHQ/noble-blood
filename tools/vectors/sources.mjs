// The published test vectors: where each file is, and how to read it.
//
// `vectors` of a source gives one object for each vector. It has the calls of the public API with the
// results that they must have, or `leftOut` with the reason. A result is text, or a function that judges it.
import { createHash, createPrivateKey } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { download, readJson, readText, unzip } from "./fetch.mjs";

const lower = (text) => text.toLowerCase();
const hex = (text) => lower(text) || "-";
const refused = (result) => result.startsWith("!");
const wrongLength = (result) => result.startsWith("!Error.WrongLength");
const wrongTag = "!Error.DecryptionFailed";

const hashNames = {
  "SHA-256": "SHA-256", "SHA-384": "SHA-384", "SHA-512": "SHA-512",
  "SHA2-256": "SHA-256", "SHA2-384": "SHA-384", "SHA2-512": "SHA-512",
  "SHA3-224": "SHA3-224", "SHA3-256": "SHA3-256", "SHA3-384": "SHA3-384", "SHA3-512": "SHA3-512",
};
const digestLengths = { "SHA-256": 32, "SHA-384": 48, "SHA-512": 64, "SHA3-224": 28, "SHA3-256": 32, "SHA3-384": 48, "SHA3-512": 64 };

function hashVector(algorithm, message, digest) {
  return { algorithm, calls: [[`hash ${algorithm} ${hex(message)}`, lower(digest)]] };
}

// `verify_hmac` takes only a whole code. So a shorter one of a vector is compared with the start of ours.
function hmacVector(hash, key, message, code, valid = true) {
  const input = `${hash} ${hex(key)} ${hex(message)}`;
  const whole = code.length === 2 * digestLengths[hash];
  return {
    algorithm: `HMAC-${hash}`,
    calls: [
      [`hmac ${input}`, (result) => /^[0-9a-f]+$/.test(result) && result.startsWith(lower(code)) === valid],
      [`verify_hmac ${input} ${hex(code)}`, `${valid && whole}`],
    ],
  };
}

function hkdfVector(hash, salt, inputKey, info, length, output) {
  return { algorithm: `HKDF-${hash}`, calls: [[`hkdf ${hash} ${hex(salt)} ${hex(inputKey)} ${hex(info)} ${length}`, output]] };
}

function encryptVector(algorithm, key, nonce, extraData, message, ciphertext) {
  return { algorithm, calls: [[`encrypt ${algorithm} ${hex(key)} ${hex(nonce)} ${hex(extraData)} ${hex(message)}`, lower(ciphertext)]] };
}

function decryptVector(algorithm, key, nonce, extraData, message, ciphertext) {
  return { algorithm, calls: [[`decrypt ${algorithm} ${hex(key)} ${hex(nonce)} ${hex(extraData)} ${hex(ciphertext)}`, message]] };
}

function signVector(algorithm, input, secret, publicKey, message, randomness, signature) {
  const calls = [
    randomness === undefined
      ? [`sign ${input} ${hex(secret)} ${hex(message)}`, lower(signature)]
      : [`sign_with_randomness ${input} ${hex(secret)} ${hex(message)} ${hex(randomness)}`, lower(signature)],
  ];
  if (publicKey) {
    calls.push([`public_key ${input} ${hex(secret)}`, lower(publicKey)]);
    calls.push([`verify ${input} ${hex(publicKey)} ${hex(message)} ${hex(signature)}`, "true"]);
  }
  return { algorithm, calls };
}

function verifyVector(algorithm, input, publicKey, message, signature, valid) {
  return { algorithm, calls: [[`verify ${input} ${hex(publicKey)} ${hex(message)} ${hex(signature)}`, `${valid}`]] };
}

// A key encapsulation of a key pair: `randomness` or `secret` can be missing in a source.
function kemVector(algorithm, { secret, publicKey, randomness, ciphertext, shared }) {
  const calls = [];
  if (secret) {
    calls.push([`kem_public_key ${algorithm} ${hex(secret)}`, lower(publicKey)]);
    calls.push([`decapsulate ${algorithm} ${hex(secret)} ${hex(ciphertext)}`, lower(shared)]);
  }
  if (randomness) {
    calls.push([`encapsulate ${algorithm} ${hex(publicKey)} ${hex(randomness)}`, lower(ciphertext + shared)]);
  }
  return { algorithm, calls };
}

const invalidPublicKey = "!Error.InvalidPublicKey";
const otherCurve = "a curve that we do not have";

const compressed = (uncompressed) => (/[13579bdf]$/i.test(uncompressed) ? "03" : "02") + lower(uncompressed.slice(2, 1 + uncompressed.length / 2));

// The hashes that a source signs with, by all of its names for them, for a curve of 256 bits. SEC 1 takes the first 32 bytes of a
// longer digest. A shorter one is the same number with zeros in front.
function digestFor(name, message) {
  const hash = {
    "SHA-512224": "sha512-224", "SHA2-512/224": "sha512-224", "SHA-512256": "sha512-256", "SHA2-512/256": "sha512-256",
    "SHAKE-128": "shake128", "SHAKE-256": "shake256",
  }[name] ?? lower(name).replace(/^sha2?-/, "sha").replace("_", "-");
  const options = { shake128: { outputLength: 32 }, shake256: { outputLength: 64 } }[hash];
  return createHash(hash, options).update(message, "hex").digest("hex").slice(0, 64).padStart(64, "0");
}

// The curves of NIST that we have, with the hash that we sign with over each.
const nistCurves = { "P-256": "256", "P-384": "384" };
const isOwnHash = (curve, name) => [`SHA-${nistCurves[curve]}`, `SHA2-${nistCurves[curve]}`, `sha${nistCurves[curve]}`].includes(name);

// A signature of ECDSA over a curve of NIST, and the two forms of its public key. Only P-256 has a type for the digest of another hash.
function nistVector(curve, hash, message, x, y, r, s, valid) {
  const algorithm = `ECDSA-${curve}`;
  if (curve === "P-384" && !isOwnHash(curve, hash)) {
    return { algorithm, leftOut: "P-384 with another hash than SHA-384" };
  }
  const uncompressed = lower(`04${x}${y}`);
  const vector = isOwnHash(curve, hash)
    ? verifyVector(algorithm, algorithm, compressed(uncompressed), message, r + s, valid)
    : verifyVector(algorithm, `${algorithm}-digest`, compressed(uncompressed), digestFor(hash, message), r + s, valid);
  vector.calls.push(publicKeyCall(curve, uncompressed, true));
  return vector;
}

// The nonce of RFC 6979 comes from the hash that signs. Ours is always the one of the curve, so only there we can make the signature.
function nistSignVector(curve, hash, secret, message, x, y, r, s) {
  const vector = nistVector(curve, hash, message, x, y, r, s, true);
  if (isOwnHash(curve, hash)) {
    vector.calls.push(...signVector(`ECDSA-${curve}`, `ECDSA-${curve}`, secret, compressed(`04${x}${y}`), message, undefined, r + s).calls);
  }
  return vector;
}

function nistKeyVector(curve, secret, x, y) {
  return { algorithm: `ECDSA-${curve}`, calls: [[`public_key ECDSA-${curve} ${hex(secret)}`, compressed(`04${x}${y}`)], publicKeyCall(curve, lower(`04${x}${y}`), true)] };
}

function publicKeyCall(curve, uncompressed, valid) {
  return [`compressed ${curve} ${hex(uncompressed)}`, valid ? compressed(uncompressed) : "none"];
}

// A key agreement over one of the two curves, with a public key in one of the forms of SEC 1.
function ecdhVector(curve, secret, publicKey, shared) {
  const algorithm = `ECDH-${curve}`;
  const agree = (key, want) => [`agree ${algorithm} ${hex(secret)} ${hex(key)}`, want];
  if (publicKey.length === 66) {
    return { algorithm, calls: [agree(publicKey, shared ?? invalidPublicKey)] };
  }
  const calls = [publicKeyCall(curve, publicKey, shared !== undefined)];
  calls.push(shared === undefined ? agree(publicKey, wrongLength) : agree(compressed(publicKey), lower(shared)));
  return { algorithm, calls };
}

// A public key that gives zero is refused.
function x25519Vector(secret, publicKey, shared) {
  return { algorithm: "X25519", calls: [[`agree X25519 ${hex(secret)} ${hex(publicKey)}`, /^0+$/.test(shared) ? invalidPublicKey : lower(shared)]] };
}

const rsaHash = (name) => ["SHA-256", "SHA-384", "SHA-512"].find((hash) => name.replace(/^SHA(2-)?-?/, "SHA-") === hash);

// Why we cannot run an RSA signature of a source, if so. `salt` has the length in bytes and the hash of the mask, and only PSS has it.
function rsaLeftOut(padding, hash, modulus, exponent, salt) {
  const e = BigInt(`0x${exponent}`);
  if (!rsaHash(hash)) {
    return "a hash that we do not have";
  }
  if (padding === "PSS" && (salt.length !== digestLengths[rsaHash(hash)] || rsaHash(salt.hash) !== rsaHash(hash))) {
    return "PSS with a salt of another length, or a mask of another hash";
  }
  if (BigInt(`0x${modulus}`) < 1n << 2047n) {
    return "an RSA key below 2048 bits";
  }
  return e < 65537n || e >= 1n << 33n ? "an RSA exponent below 65537, or above 33 bits" : undefined;
}

// Only AWS-LC runs it, and pure Blood has to say so. `secret` is a key in PKCS#8, and only PKCS#1 v1.5 gives the same signature each time.
function rsaVector(padding, { hash, n, e, message, signature, valid, salt, secret }) {
  const leftOut = rsaLeftOut(padding, hash, n, e, salt);
  const algorithm = `RSA-${padding}-${rsaHash(hash) ?? "other"}`;
  if (leftOut) {
    return { algorithm, leftOut };
  }
  const calls = [[`verify ${algorithm} ${wholeBytes(hex(n))} ${wholeBytes(hex(e))} ${hex(message)} ${hex(signature)}`, `${valid}`]];
  if (secret) {
    calls.push([`sign ${algorithm} ${secret} ${hex(message)}`, lower(signature)]);
  }
  return { algorithm, calls, onlyAwsLc: true };
}

function powerOf(base, exponent, modulus) {
  let result = 1n;
  for (let b = base, e = exponent; e > 0n; e >>= 1n, b = (b * b) % modulus) {
    result = e & 1n ? (result * b) % modulus : result;
  }
  return result;
}

function inverseOf(a, modulus) {
  let [r, next, s, nextS] = [modulus, a % modulus, 0n, 1n];
  while (next > 0n) {
    const quotient = r / next;
    [r, next, s, nextS] = [next, r - quotient * next, nextS, s - quotient * nextS];
  }
  return ((s % modulus) + modulus) % modulus;
}

// A key of NIST has no primes. The numbers `e` and `d` give them, as in appendix C of NIST SP 800-56B.
function rsaPkcs8(...numbers) {
  const [n, e, d] = numbers.map((number) => BigInt(`0x${number}`));
  let odd = e * d - 1n;
  while (odd % 2n === 0n) {
    odd /= 2n;
  }
  for (let base = 2n; ; base++) {
    let root = powerOf(base, odd, n);
    let square = (root * root) % n;
    while (root !== 1n && square !== 1n) {
      [root, square] = [square, (square * square) % n];
    }
    if (root === 1n || root === n - 1n) {
      continue;
    }
    let [p, rest] = [n, root - 1n];
    while (rest > 0n) {
      [p, rest] = [rest, p % rest];
    }
    const q = n / p;
    const names = { n, e, d, p, q, dp: d % (p - 1n), dq: d % (q - 1n), qi: inverseOf(q, p) };
    const members = Object.entries(names).map(([name, value]) => [name, Buffer.from(wholeBytes(value.toString(16)), "hex").toString("base64url")]);
    return createPrivateKey({ key: { kty: "RSA", ...Object.fromEntries(members) }, format: "jwk" }).export({ type: "pkcs8", format: "der" }).toString("hex");
  }
}

const expandedKey = "a secret key in the expanded form, without its seed";

// The blocks `Name = value` of the files of NIST and the Keccak team. A line `[Name = value]` holds for all blocks after it.
function* responses(text) {
  let group = {};
  let block = {};
  for (const line of [...text.split(/\r?\n/), ""]) {
    const [, open, name, value] = line.match(/^(\[?)(\w+)(?: ?= ?([^\]]*))?\]?$/) ?? [];
    if (open) {
      group = { ...group, [name]: value };
    } else if (name) {
      // The long files of the Keccak team have no empty line between two blocks.
      if (name === "Len" && block.MD) {
        yield { ...group, ...block };
        block = {};
      }
      block[name] = value ?? "";
    } else if (Object.keys(block).length > 0) {
      yield { ...group, ...block };
      block = {};
    }
  }
}

const cavp = "https://csrc.nist.gov/CSRC/media/Projects/Cryptographic-Algorithm-Validation-Program/documents";

async function* cavpVectors() {
  const sha2 = await download(`${cavp}/shs/shabytetestvectors.zip`);
  const sha3 = await download(`${cavp}/sha3/sha-3bytetestvectors.zip`);
  const files = [
    ...["256", "384", "512"].map((size) => [sha2, `shabytetestvectors/SHA${size}`, `SHA-${size}`]),
    ...["224", "256", "384", "512"].map((size) => [sha3, `SHA3_${size}`, `SHA3-${size}`]),
  ];
  for (const [archive, prefix, algorithm] of files) {
    for (const part of ["ShortMsg", "LongMsg"]) {
      for (const v of responses(unzip(archive, `${prefix}${part}.rsp`))) {
        yield hashVector(algorithm, v.Msg.slice(0, v.Len / 4), v.MD);
      }
    }
    for (const v of responses(unzip(archive, `${prefix}Monte.rsp`))) {
      if (v.MD) {
        yield { algorithm, leftOut: "Monte Carlo, a chain of 1,000 hashes" };
      }
    }
  }

  const hmac = await download(`${cavp}/mac/hmactestvectors.zip`);
  for (const v of responses(unzip(hmac, "HMAC.rsp"))) {
    const hash = { 32: "SHA-256", 48: "SHA-384", 64: "SHA-512" }[v.L];
    yield hash ? hmacVector(hash, v.Key, v.Msg, v.Mac) : { algorithm: "HMAC", leftOut: "a hash that we do not have" };
  }

  yield* cavpCurveVectors();
  yield* cavpRsaVectors();

  const gcm = await download(`${cavp}/mac/gcmtestvectors.zip`);
  for (const size of ["128", "192", "256"]) {
    for (const file of [`gcmEncryptExtIV${size}.rsp`, `gcmDecrypt${size}.rsp`]) {
      for (const v of responses(unzip(gcm, file))) {
        yield gcmVector(file.startsWith("gcmEncrypt"), size, v.IVlen, v.Taglen, v.Key, v.IV, v.AAD, v.CT + v.Tag, "FAIL" in v ? undefined : v.PT);
      }
    }
  }
}

// The files name the curve and the hash of a group in a line such as `[P-256,SHA-256]`.
const withCurves = (text) => text.replace(/^\[([PBK]-\d+)(?:,(SHA-\d+))?\]/gm, (_, curve, hash) => `[curve = ${curve}]\n[hash = ${hash ?? ""}]`);

// A number that is too large for its curve has one digit more in these files, and one of RSA can have a digit too few.
const wholeBytes = (digits) => digits.padStart(digits.length + (digits.length % 2), "0");

async function* cavpCurveVectors() {
  const dss = await download(`${cavp}/dss/186-4ecdsatestvectors.zip`);
  const read = (name) => responses(withCurves(unzip(dss, `186-4ecdsatestvectors/${name}.rsp`)));
  for (const name of ["KeyPair", "PKV", "SigGen", "SigGen_TruncatedSHAs", "SigVer", "SigVer_TruncatedSHAs"]) {
    for (const v of read(name)) {
      if (!v.Qx) {
        continue;
      }
      if (!nistCurves[v.curve]) {
        yield { algorithm: "ECDSA", leftOut: otherCurve };
      } else if (name === "KeyPair") {
        yield nistKeyVector(v.curve, v.d, v.Qx, v.Qy);
      } else if (name === "PKV") {
        yield { algorithm: `ECDSA-${v.curve}`, calls: [publicKeyCall(v.curve, `04${wholeBytes(v.Qx)}${wholeBytes(v.Qy)}`, v.Result.startsWith("P"))] };
      } else {
        yield nistVector(v.curve, v.hash, v.Msg, v.Qx, v.Qy, v.R, v.S, !v.Result?.startsWith("F"));
      }
    }
  }

  const ecdh = await download(`${cavp}/components/ecccdhtestvectors.zip`);
  for (const v of responses(withCurves(unzip(ecdh, "KAS_ECC_CDH_PrimitiveTest.txt")))) {
    if (!v.ZIUT) {
      continue;
    }
    if (v.curve !== "P-256") {
      yield { algorithm: "ECDH", leftOut: otherCurve };
      continue;
    }
    const vector = ecdhVector("P-256", v.dIUT, `04${v.QCAVSx}${v.QCAVSy}`, v.ZIUT);
    vector.calls.push([`agreement_public_key ECDH-P-256 ${v.dIUT}`, compressed(`04${v.QIUTx}${v.QIUTy}`)]);
    yield vector;
  }
}

// The numbers of a key are in blocks of their own, and hold for the signatures after them.
async function* cavpRsaVectors() {
  const rsa = await download(`${cavp}/dss/186-3rsatestvectors.zip`);
  for (const [file, padding] of [["SigGen15", "PKCS1"], ["SigVer15", "PKCS1"], ["SigGenPSS", "PSS"], ["SigVerPSS", "PSS"]]) {
    let key = {};
    const text = unzip(rsa, `${file}_186-3.${file.startsWith("SigGen") ? "txt" : "rsp"}`);
    // A line such as `EM with hash moved = ..` would end its block, because its name has spaces.
    for (const v of responses(text.replace(/^EM with .*\r?\n/gm, ""))) {
      if (!v.S) {
        key = v.n ? v : { ...key, ...v };
        if (file === "SigGen15" && key.d) {
          key.secret = rsaPkcs8(key.n, key.e, key.d);
        }
        continue;
      }
      // Some numbers lost a zero in front.
      yield rsaVector(padding, {
        hash: v.SHAAlg, n: key.n, e: v.e ?? key.e, message: wholeBytes(v.Msg), signature: wholeBytes(v.S), valid: !v.Result?.startsWith("F"), secret: key.secret,
        salt: { length: v.SaltVal === "00" ? 0 : (v.SaltVal ?? "").length / 2, hash: v.SHAAlg },
      });
    }
  }
}

// A vector of NIST for AES-GCM. A wrong tag has no message.
function gcmVector(encrypts, keyBits, nonceBits, tagBits, key, nonce, extraData, ciphertext, message) {
  const algorithm = `AES-${keyBits}-GCM`;
  if (keyBits === "192") {
    return { algorithm, leftOut: "a key of 192 bits" };
  }
  if (nonceBits !== "96" || tagBits !== "128") {
    return { algorithm, leftOut: "a nonce or a tag of a length that we do not have" };
  }
  return encrypts
    ? encryptVector(algorithm, key, nonce, extraData, message, ciphertext)
    : decryptVector(algorithm, key, nonce, extraData, message === undefined ? wrongTag : lower(message), ciphertext);
}

const acvp = "https://raw.githubusercontent.com/usnistgov/ACVP-Server/3adf0837732eab0f801b387692b2db2166687208/gen-val/json-files";

async function* acvpVectors() {
  const read = async (name) => (await readJson(`${acvp}/${name}/internalProjection.json`)).testGroups;

  for (const name of ["SHA2-256-1.0", "SHA2-384-1.0", "SHA2-512-1.0", "SHA3-224-2.0", "SHA3-256-2.0", "SHA3-384-2.0", "SHA3-512-2.0"]) {
    const algorithm = hashNames[name.slice(0, -4)];
    for (const { testType, tests } of await read(name)) {
      for (const t of tests) {
        if (testType === "MCT") {
          yield { algorithm, leftOut: "Monte Carlo, a chain of 100,000 hashes" };
        } else if (testType === "LDT") {
          yield { algorithm, leftOut: "a message of gigabytes" };
        } else if (t.len % 8 !== 0) {
          yield { algorithm, leftOut: "a message that ends inside of a byte" };
        } else {
          yield hashVector(algorithm, t.msg.slice(0, t.len / 4), t.md);
        }
      }
    }
  }

  for (const hash of ["SHA2-256", "SHA2-384", "SHA2-512", "SHA3-224", "SHA3-256", "SHA3-384", "SHA3-512"]) {
    for (const version of ["1.0", "2.0"]) {
      for (const { tests } of await read(`HMAC-${hash}-${version}`)) {
        for (const t of tests) {
          yield hmacVector(hashNames[hash], t.key, t.msg, t.mac);
        }
      }
    }
  }

  for (const version of ["Cr1", "Cr2"]) {
    for (const { tests } of await read(`KDA-HKDF-Sp800-56${version}`)) {
      for (const t of tests) {
        yield kdaVector(t);
      }
    }
  }

  for (const g of await read("ACVP-AES-GCM-1.0")) {
    for (const t of g.tests) {
      yield gcmVector(g.direction === "encrypt", `${g.keyLen}`, `${g.ivLen}`, `${g.tagLen}`, t.key, t.iv, t.aad, t.ct + t.tag, t.testPassed === false ? undefined : t.pt);
    }
  }

  for (const part of ["KeyGen", "KeyVer", "SigGen", "SigVer"]) {
    for (const g of await read(`EDDSA-${part}-1.0`)) {
      for (const t of g.tests) {
        if (g.curve !== "ED-25519") {
          yield { algorithm: "Ed448", leftOut: "Ed448" };
        } else if (g.preHash) {
          yield { algorithm: "Ed25519", leftOut: "Ed25519 with a context or a hashed message" };
        } else if (part === "KeyVer") {
          yield { algorithm: "Ed25519", leftOut: "a check of a public key alone" };
        } else if (part === "KeyGen") {
          yield { algorithm: "Ed25519", calls: [[`public_key Ed25519 ${hex(t.d)}`, lower(t.q)]] };
        } else if (part === "SigGen") {
          yield signVector("Ed25519", "Ed25519", g.d, g.q, t.message, undefined, t.signature);
        } else {
          yield verifyVector("Ed25519", "Ed25519", t.q, t.message, t.signature, t.testPassed);
        }
      }
    }
  }

  for (const name of ["SigGen-FIPS186-4", "SigGen-FIPS186-5", "SigVer-FIPS186-2", "SigVer-FIPS186-4", "SigVer-FIPS186-5"]) {
    for (const g of await read(`RSA-${name}`)) {
      for (const t of g.tests) {
        const mask = ["mgf1", undefined].includes(g.maskFunction) ? g.hashAlg : g.maskFunction;
        yield g.sigType === "ansx9.31"
          ? { algorithm: "RSA-X9.31", leftOut: "RSA with the padding of ANSI X9.31" }
          : rsaVector(g.sigType === "pss" ? "PSS" : "PKCS1", { hash: g.hashAlg, n: g.n, e: g.e, message: t.message, signature: t.signature, valid: t.testPassed !== false, salt: { length: g.saltLen, hash: mask } });
      }
    }
  }

  for (const name of ["ECDSA-KeyGen-1.0", "ECDSA-KeyGen-FIPS186-5", "ECDSA-KeyVer-1.0", "ECDSA-KeyVer-FIPS186-5", "ECDSA-SigGen-1.0", "ECDSA-SigGen-FIPS186-5", "ECDSA-SigVer-1.0", "ECDSA-SigVer-FIPS186-5", "DetECDSA-SigGen-FIPS186-5"]) {
    for (const g of await read(name)) {
      for (const t of g.tests) {
        if (!nistCurves[g.curve]) {
          yield { algorithm: "ECDSA", leftOut: otherCurve };
        } else if (g.conformance) {
          // SP 800-106 mixes random bytes into the message, and adds one bit at its end.
          yield { algorithm: `ECDSA-${g.curve}`, leftOut: "a message that ends inside of a byte" };
        } else if (name.includes("KeyGen")) {
          yield nistKeyVector(g.curve, t.d, t.qx, t.qy);
        } else if (name.includes("KeyVer")) {
          yield { algorithm: `ECDSA-${g.curve}`, calls: [publicKeyCall(g.curve, `04${t.qx}${t.qy}`, t.testPassed)] };
        } else if (name.includes("SigVer")) {
          yield nistVector(g.curve, g.hashAlg, t.message, t.qx, t.qy, t.r, t.s, t.testPassed);
        } else if (name.startsWith("Det")) {
          yield nistSignVector(g.curve, g.hashAlg, g.d, t.message, g.qx, g.qy, t.r, t.s);
        } else {
          yield nistVector(g.curve, g.hashAlg, t.message, g.qx, g.qy, t.r, t.s, true);
        }
      }
    }
  }

  for (const part of ["keyGen", "keyVer", "SSC"]) {
    for (const { curve, tests } of await read(`XECDH-${part}-RFC7748`)) {
      for (const t of tests) {
        if (curve !== "Curve25519") {
          yield { algorithm: "X448", leftOut: "X448" };
        } else if (part === "keyGen") {
          yield { algorithm: "X25519", calls: [[`agreement_public_key X25519 ${hex(t.privateKey)}`, lower(t.publicKey)]] };
        } else if (part === "keyVer") {
          // Only the length can be wrong here.
          yield { algorithm: "X25519", calls: [[`agree X25519 ${hex(t.privateKey)} ${hex(t.publicKey)}`, (result) => (t.testPassed ? !refused(result) : wrongLength(result))]] };
        } else {
          const vector = x25519Vector(t.privateIut, t.publicServer, t.z);
          vector.calls.push([`agreement_public_key X25519 ${hex(t.privateIut)}`, lower(t.publicIut)]);
          yield vector;
        }
      }
    }
  }

  for (const { parameterSet: algorithm, tests } of await read("ML-KEM-keyGen-FIPS203")) {
    for (const t of tests) {
      yield { algorithm, calls: [[`kem_public_key ${algorithm} ${hex(t.d + t.z)}`, lower(t.ek)]] };
    }
  }
  for (const { parameterSet: algorithm, function: name, tests } of await read("ML-KEM-encapDecap-FIPS203")) {
    for (const t of tests) {
      if (name === "encapsulation") {
        yield kemVector(algorithm, { publicKey: t.ek, randomness: t.m, ciphertext: t.c, shared: t.k });
      } else if (name === "encapsulationKeyCheck") {
        yield { algorithm, calls: [[`encapsulate ${algorithm} ${hex(t.ek)} ${"07".repeat(32)}`, (result) => (t.testPassed ? !refused(result) : result === invalidPublicKey)]] };
      } else {
        yield { algorithm, leftOut: expandedKey };
      }
    }
  }

  yield* acvpMlDsa(read);

  for (const { parameterSet: algorithm, tests } of await read("SLH-DSA-keyGen-FIPS205")) {
    for (const t of tests) {
      yield { algorithm, calls: [[`public_key ${algorithm} ${hex(withoutRoot(t.sk))}`, lower(t.pk)]] };
    }
  }
  for (const part of ["sigGen", "sigVer"]) {
    for (const g of await read(`SLH-DSA-${part}-FIPS205`)) {
      const algorithm = g.parameterSet;
      for (const t of g.tests) {
        if (g.signatureInterface === "internal") {
          yield { algorithm, leftOut: "the inner function of FIPS 205, which signs other bytes than the message" };
        } else if (g.preHash !== "pure" || t.context) {
          yield { algorithm, leftOut: "SLH-DSA with a context or a hashed message" };
        } else if (part === "sigGen") {
          yield signVector(algorithm, algorithm, withoutRoot(t.sk), t.pk, t.message, g.deterministic ? undefined : t.additionalRandomness, t.signature);
        } else {
          yield verifyVector(algorithm, algorithm, t.pk, t.message, t.signature, t.testPassed);
        }
      }
    }
  }
}

// Our secret key of ML-DSA is the seed. The signing file of NIST has only the long form, so there we verify the signature.
async function* acvpMlDsa(read) {
  for (const { parameterSet: algorithm, tests } of await read("ML-DSA-keyGen-FIPS204")) {
    for (const t of tests) {
      yield { algorithm, calls: [[`public_key ${algorithm} ${hex(t.seed)}`, lower(t.pk)]] };
    }
  }
  for (const part of ["sigGen", "sigVer"]) {
    for (const g of await read(`ML-DSA-${part}-FIPS204`)) {
      const algorithm = g.parameterSet;
      for (const t of g.tests) {
        if (g.signatureInterface === "internal") {
          yield { algorithm, leftOut: "the inner function of FIPS 204, which signs other bytes than the message" };
        } else if (g.preHash !== "pure" || t.context) {
          yield { algorithm, leftOut: mlDsaContext };
        } else {
          yield verifyVector(algorithm, algorithm, t.pk, t.message, t.signature, part === "sigGen" || t.testPassed);
        }
      }
    }
  }
}

const mlDsaContext = "ML-DSA with a context or a hashed message";

// A vector without a message has only `mu`, the digest of the message.
function wycheproofMlDsa(algorithm, part, t) {
  if (t.ctx) {
    return { algorithm, leftOut: mlDsaContext };
  }
  if (t.msg === undefined) {
    return { algorithm, leftOut: "a digest of the message in place of the message" };
  }
  if (part === "verify") {
    return verifyVector(algorithm, algorithm, t.group.publicKey, t.msg, t.sig, t.result === "valid");
  }
  return t.result === "valid"
    ? signVector(algorithm, algorithm, t.group.privateSeed, t.group.publicKey, t.msg, t.rnd, t.sig)
    : { algorithm, calls: [[`sign ${algorithm} ${hex(t.group.privateSeed)} ${hex(t.msg)}`, wrongLength]] };
}

// Our secret key of SLH-DSA is the one of FIPS 205 without `PK.root`, its last quarter.
function withoutRoot(secret) {
  return secret.slice(0, (secret.length / 4) * 3);
}

// HKDF as NIST SP 800-56C uses it: the info has both parties and the length in bits. A vector with
// `testPassed: false` has a wrong output on purpose.
function kdaVector(t) {
  const p = t.kdfParameter ?? t.kdfMultiExpansionParameter;
  const hash = hashNames[p.hmacAlg];
  if (!hash) {
    return { algorithm: "HKDF", leftOut: "a hash that we do not have" };
  }

  const party = ({ partyId, ephemeralData }) => partyId + (ephemeralData ?? "");
  const bits = (l) => l.toString(16).padStart(8, "0");
  const outputs = t.kdfParameter
    ? [{ l: p.l, info: party(t.fixedInfoPartyU) + party(t.fixedInfoPartyV) + bits(p.l), dkm: t.dkm }]
    : p.iterationParameters.map(({ l, fixedInfo }, i) => ({ l, info: fixedInfo, dkm: t.dkms[i] }));
  const calls = outputs.map(({ l, info }) => `hkdf ${hash} ${hex(p.salt)} ${hex(p.z + (p.t ?? ""))} ${hex(info)} ${l / 8}`);
  const want = outputs.map(({ dkm }) => lower(dkm));

  if (t.testPassed !== false) {
    return { algorithm: `HKDF-${hash}`, calls: calls.map((call, i) => [call, want[i]]) };
  }
  return { algorithm: `HKDF-${hash}`, calls: calls.map((call) => [call, (result) => /^[0-9a-f]+$/.test(result)]), judge: (results) => results.some((result, i) => result !== want[i]) };
}

const wycheproof = "https://raw.githubusercontent.com/C2SP/wycheproof/cb2308fa39a7451e03405ef4796d62dc9924d82d/testvectors_v1";

function pbkdf2Vector(hash, password, salt, iterations, output) {
  const input = `${hash} ${hex(password)} ${hex(salt)} ${iterations}`;
  return { algorithm: `PBKDF2-${hash}`, calls: [[`pbkdf2 ${input} ${output.length / 2}`, output], [`verify_pbkdf2 ${input} ${output}`, "true"]] };
}

// Every file with our three hashes. The files `params` have the same signatures, and name the salt in the key.
const wycheproofRsa = {
  PKCS1: [
    ...["1024", "1536", "2048", "3072", "4096"].map((size) => `pkcs1_${size}_sig_gen`),
    ...["2048", "3072", "4096", "8192"].flatMap((size) => ["256", "384", "512"].map((hash) => `signature_${size}_sha${hash}`)),
  ],
  PSS: [
    "2048_sha256_mgf1_0", "2048_sha256_mgf1_32", "2048_sha256_mgf1sha1_20", "2048_sha384_mgf1_48", "3072_sha256_mgf1_32", "4096_sha256_mgf1_32",
    "4096_sha384_mgf1_48", "4096_sha512_mgf1_32", "4096_sha512_mgf1_64", "misc", "2048_sha256_mgf1_0_params", "2048_sha256_mgf1_32_params",
    "2048_sha512_mgf1sha256_32_params", "3072_sha256_mgf1_32_params", "4096_sha512_mgf1_32_params", "4096_sha512_mgf1_64_params", "misc_params",
  ].map((name) => `pss_${name}`),
};

async function* wycheproofVectors() {
  const read = async (name) => (await readJson(`${wycheproof}/${name}_test.json`)).testGroups.flatMap((g) => g.tests.map((t) => ({ ...t, group: g })));

  for (const hash of ["SHA-256", "SHA-384", "SHA-512", "SHA3-224", "SHA3-256", "SHA3-384", "SHA3-512"]) {
    for (const t of await read(`hmac_${hash.toLowerCase().replace("sha-", "sha").replace("-", "_")}`)) {
      yield hmacVector(hash, t.key, t.msg, t.tag, t.result === "valid");
    }
  }
  for (const hash of ["SHA-256", "SHA-384", "SHA-512"]) {
    for (const t of await read(`hkdf_${hash.toLowerCase().replace("-", "")}`)) {
      yield hkdfVector(hash, t.salt, t.ikm, t.info, t.size, t.result === "valid" ? t.okm : refused);
    }
  }

  for (const hash of ["SHA-256", "SHA-384", "SHA-512"]) {
    for (const t of await read(`pbkdf2_hmac${hash.toLowerCase().replace("-", "")}`)) {
      if (t.result !== "valid") {
        throw new Error(`the vector ${t.tcId} of PBKDF2 is not valid, and no function of ours refuses one`);
      }
      yield pbkdf2Vector(hash, t.password, t.salt, t.iterationCount, t.dk);
    }
  }

  for (const [file, name] of [["aes_gcm", "AES"], ["chacha20_poly1305", "ChaCha20-Poly1305"], ["xchacha20_poly1305", "XChaCha20-Poly1305"]]) {
    for (const t of await read(file)) {
      yield aeadVector(name === "AES" ? `AES-${t.group.keySize}-GCM` : name, t);
    }
  }

  // The 29 "acceptable" ones leave the choice to the library, and we refuse them.
  for (const t of await read("ed25519")) {
    yield verifyVector("Ed25519", "Ed25519", t.group.publicKey.pk, t.msg, t.sig, t.result === "valid");
  }

  for (const file of ["sha256", "sha256_bitcoin", "sha256_p1363", "sha512", "sha512_p1363", "sha3_256", "sha3_512", "shake128", "shake128_p1363", "shake256", "shake256_p1363"]) {
    for (const t of await read(`ecdsa_secp256k1_${file}`)) {
      yield ecdsaVector("secp256k1", file, t);
    }
  }
  for (const file of ["sha256", "sha256_p1363", "sha512", "sha512_p1363", "sha3_256", "sha3_512", "shake128", "shake128_p1363"]) {
    for (const t of await read(`ecdsa_secp256r1_${file}`)) {
      yield ecdsaVector("P-256", file, t);
    }
  }
  for (const file of ["sha384", "sha384_p1363"]) {
    for (const t of await read(`ecdsa_secp384r1_${file}`)) {
      yield ecdsaVector("P-384", file, t);
    }
  }

  // The same agreements in several formats of a key. An "acceptable" one is a compressed point, or has a mistake in its ASN.1.
  for (const [curve, files] of [["P-256", ["secp256r1_ecpoint", "secp256r1", "secp256r1_pem", "secp256r1_webcrypto"]], ["secp256k1", ["secp256k1", "secp256k1_webcrypto"]]]) {
    for (const file of files) {
      for (const t of await read(`ecdh_${file}`)) {
        yield wycheproofEcdh(curve, t);
      }
    }
  }
  for (const file of ["x25519", "x25519_asn", "x25519_pem", "x25519_jwk"]) {
    for (const t of await read(file)) {
      yield wycheproofX25519(t);
    }
  }

  for (const [padding, files] of Object.entries(wycheproofRsa)) {
    for (const file of files) {
      for (const t of await read(`rsa_${file}`)) {
        const { modulus, publicExponent } = t.group.publicKey ?? t.group.privateKey;
        yield rsaVector(padding, {
          hash: t.group.sha, n: modulus, e: publicExponent, message: t.msg, signature: t.sig, valid: t.result === "valid",
          secret: t.result === "valid" ? t.group.privateKeyPkcs8 : undefined, salt: { length: t.group.sLen, hash: t.group.mgfSha },
        });
      }
    }
  }

  for (const size of ["512", "768", "1024"]) {
    const algorithm = `ML-KEM-${size}`;
    for (const t of await read(`mlkem_${size}_keygen_seed`)) {
      yield { algorithm, calls: [[`kem_public_key ${algorithm} ${hex(t.seed)}`, t.ek]] };
    }
    for (const t of await read(`mlkem_${size}_encaps`)) {
      yield t.result === "valid"
        ? kemVector(algorithm, { publicKey: t.ek, randomness: t.m, ciphertext: t.c, shared: t.K })
        : { algorithm, calls: [[`encapsulate ${algorithm} ${hex(t.ek)} ${hex(t.m)}`, refused]] };
    }
    // A forged ciphertext is "valid" here, and its secret is the wrong one that everybody has to give.
    for (const t of await read(`mlkem_${size}`)) {
      yield t.result === "valid"
        ? kemVector(algorithm, { secret: t.seed, publicKey: t.ek, ciphertext: t.c, shared: t.K })
        : { algorithm, calls: [[`decapsulate ${algorithm} ${hex(t.seed)} ${hex(t.c)}`, wrongLength]] };
    }
    for (const _ of await read(`mlkem_${size}_semi_expanded_decaps`)) {
      yield { algorithm, leftOut: expandedKey };
    }
  }

  for (const size of ["44", "65", "87"]) {
    const algorithm = `ML-DSA-${size}`;
    for (const part of ["sign_seed", "verify"]) {
      for (const t of await read(`mldsa_${size}_${part}`)) {
        yield wycheproofMlDsa(algorithm, part, t);
      }
    }
    for (const _ of await read(`mldsa_${size}_sign_noseed`)) {
      yield { algorithm, leftOut: expandedKey };
    }
  }
}

function aeadVector(algorithm, t) {
  const ciphertext = t.ct + t.tag;
  if (algorithm === "AES-192-GCM") {
    return { algorithm, leftOut: "a key of 192 bits" };
  }
  if (t.group.ivSize !== (algorithm === "XChaCha20-Poly1305" ? 192 : 96)) {
    if (t.result === "valid") {
      return { algorithm, leftOut: "a nonce or a tag of a length that we do not have" };
    }
    const encrypted = encryptVector(algorithm, t.key, t.iv, t.aad, t.msg, "").calls[0][0];
    const [decrypted] = decryptVector(algorithm, t.key, t.iv, t.aad, "", ciphertext).calls[0];
    return { algorithm, calls: [[encrypted, wrongLength], [decrypted, wrongLength]] };
  }

  const decrypted = decryptVector(algorithm, t.key, t.iv, t.aad, t.result === "valid" ? t.msg : wrongTag, ciphertext);
  if (t.result === "valid") {
    decrypted.calls.push(...encryptVector(algorithm, t.key, t.iv, t.aad, t.msg, ciphertext).calls);
  }
  return decrypted;
}

const order = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

const base64url = (text) => Buffer.from(text, "base64url").toString("hex");
const fromPem = (text) => Buffer.from(text.replace(/-----.*-----/g, ""), "base64").toString("hex");
const foreignKey = "a public key of another algorithm, or in malformed ASN.1 or JWK";

function leftOutKey(algorithm, t) {
  if (t.result === "valid") {
    throw new Error(`the script cannot read the valid key agreement ${t.tcId} of ${algorithm}`);
  }
  return { algorithm, leftOut: foreignKey };
}

// The start of a public key in ASN.1 for a point, by the length of the point.
const pointHeaders = {
  "P-256": { 130: "3059301306072a8648ce3d020106082a8648ce3d030107034200", 66: "3039301306072a8648ce3d020106082a8648ce3d030107032200" },
  secp256k1: { 130: "3056301006072a8648ce3d020106052b8104000a034200", 66: "3036301006072a8648ce3d020106052b8104000a032200" },
};

function wycheproofEcdh(curve, t) {
  const secret = (number) => number.replace(/^0+/, "").padStart(64, "0");
  // Where only the ASN.1 or the PEM has a mistake, its start is another one. So with the right start, the point is the wrong part.
  const shared = t.result === "invalid" || t.flags.some((flag) => ["InvalidAsn", "InvalidPem"].includes(flag)) ? undefined : t.shared;
  if (t.group.encoding === "ecpoint") {
    return ecdhVector(curve, secret(t.private), t.public, shared);
  }
  if (t.group.encoding === "webcrypto") {
    const { crv, x, y } = t.public;
    return crv === { "P-256": "P-256", secp256k1: "P-256K" }[curve] && x && y
      ? ecdhVector(curve, secret(base64url(t.private.d)), `04${base64url(x)}${base64url(y)}`, shared)
      : leftOutKey(`ECDH-${curve}`, t);
  }

  const pem = t.group.encoding === "pem";
  const key = pem ? fromPem(t.public) : t.public;
  const [length] = Object.entries(pointHeaders[curve]).find(([length, header]) => key.startsWith(header) && key.length === header.length + Number(length)) ?? [];
  return length
    ? ecdhVector(curve, secret(pem ? fromPem(t.private).match(/0201010420([0-9a-f]{64})/)[1] : t.private), key.slice(-length), shared)
    : leftOutKey(`ECDH-${curve}`, t);
}

// All that are not "invalid" have a shared secret in the file, also the 254 "acceptable" ones.
function wycheproofX25519(t) {
  const [keyHeader, secretHeader] = ["302a300506032b656e032100", "302e020100300506032b656e04220420"];
  const { type } = t.group;
  if (type === "XdhComp") {
    return x25519Vector(t.private, t.public, t.shared);
  }
  if (type === "XdhJwkComp") {
    return t.public.kty === "OKP" && t.public.crv === "X25519" && t.public.x
      ? x25519Vector(base64url(t.private.d), base64url(t.public.x), t.shared)
      : leftOutKey("X25519", t);
  }
  const [key, secret] = type === "XdhPemComp" ? [fromPem(t.public), fromPem(t.private)] : [t.public, t.private];
  return key.startsWith(keyHeader) && key.length === 88 && secret.startsWith(secretHeader) && secret.length === 96
    ? x25519Vector(secret.slice(-64), key.slice(-64), t.shared)
    : leftOutKey("X25519", t);
}

// A valid signature with a high `s` is refused for secp256k1, as in Bitcoin, and its low form is accepted. The other curves take both.
function ecdsaVector(curve, file, t) {
  const algorithm = { secp256k1: "ECDSA" }[curve] ?? `ECDSA-${curve}`;
  const [, hash] = file.match(/^(sha3_\d+|sha\d+|shake\d+)/);
  const signature = file.endsWith("p1363") ? t.sig : fromDer(t.sig, curve === "P-384" ? 48 : 32);
  if (signature === undefined) {
    if (t.result === "valid") {
      throw new Error(`the script cannot read the valid signature ${t.tcId} of ${file}`);
    }
    return { algorithm, leftOut: "an invalid signature in malformed DER, or with a number that is too long" };
  }

  const { uncompressed } = t.group.publicKey;
  const publicKey = compressed(uncompressed);
  const high = curve === "secp256k1" && signature.length === 128 && BigInt(`0x${signature.slice(64)}`) > order / 2n;
  const valid = t.result === "valid" && !high;
  const input = hash === (curve === "P-384" ? "sha384" : "sha256") ? [algorithm, publicKey, t.msg] : [`${algorithm}-digest`, publicKey, digestFor(hash, t.msg)];
  const vector = verifyVector(algorithm, ...input, signature, valid);
  if (t.result === "valid" && high) {
    const low = signature.slice(0, 64) + (order - BigInt(`0x${signature.slice(64)}`)).toString(16).padStart(64, "0");
    vector.calls.push([`low_s secp256k1 ${signature}`, low], ...verifyVector(algorithm, ...input, low, true).calls);
  }
  return vector;
}

// `r || s` from strict DER, or nothing when it is no DER or a number does not fit into `size` bytes.
function fromDer(signature, size) {
  const bytes = Buffer.from(signature, "hex");
  if (bytes[0] !== 0x30 || bytes[1] !== bytes.length - 2) {
    return undefined;
  }

  const numbers = [];
  for (let at = 2; at < bytes.length; at += 2 + bytes[at + 1]) {
    const length = bytes[at + 1];
    const number = bytes.subarray(at + 2, at + 2 + length);
    if (bytes[at] !== 2 || !length || number.length !== length || number[0] >= 0x80) {
      return undefined;
    }
    if (number[0] === 0 && length > 1 && number[1] < 0x80) {
      return undefined;
    }
    numbers.push((number.length === size + 1 && number[0] === 0 ? number.subarray(1) : number).toString("hex").padStart(2 * size, "0"));
  }
  return numbers.length === 2 && numbers.every((number) => number.length === 2 * size) ? numbers.join("") : undefined;
}

async function* bip340Vectors() {
  const text = await readText("https://raw.githubusercontent.com/bitcoin/bips/200f9b26fe0a2f235a2af8b30c4be9f12f6bc9cb/bip-0340/test-vectors.csv");
  for (const line of text.trim().split(/\r?\n/).slice(1)) {
    const [, secret, publicKey, randomness, message, signature, result] = line.split(",");
    yield secret
      ? signVector("Schnorr", "Schnorr", secret, publicKey, message, randomness, signature)
      : verifyVector("Schnorr", "Schnorr", publicKey, message, signature, result === "TRUE");
  }
}

async function* keccakVectors() {
  const archive = await download("https://keccak.team/obsolete/KeccakKAT-3.zip");
  for (const part of ["ShortMsg", "LongMsg"]) {
    for (const v of responses(unzip(archive, `KeccakKAT/${part}KAT_256.txt`))) {
      yield v.Len % 8 === 0
        ? hashVector("Keccak-256", v.Msg.slice(0, v.Len / 4), v.MD)
        : { algorithm: "Keccak-256", leftOut: "a message that ends inside of a byte" };
    }
  }
  for (const v of responses(unzip(archive, "KeccakKAT/MonteCarlo_256.txt"))) {
    if (v.MD) {
      yield { algorithm: "Keccak-256", leftOut: "Monte Carlo, a chain of 1,000 hashes" };
    }
  }
  yield { algorithm: "Keccak-256", leftOut: "a message of gigabytes" };
}

async function* speccheckVectors() {
  for (const v of await readJson("https://raw.githubusercontent.com/novifinancial/ed25519-speccheck/65519336fda78a3d016e947df6d82848aca0c9da/cases.json")) {
    yield verifyVector("Ed25519", "Ed25519", v.pub_key, v.message, v.signature, false);
  }
}

// An RFC without the lines at the end and the start of a page.
async function readRfc(url) {
  return (await readText(url)).replace(/.*\[Page \d+\]\s+.*\n/g, "\n");
}

const section = (text, from, to) => text.split(from).at(-1).split(to)[0];

// The bytes below a title, in lines such as `016  65 6d 65  eme`, `65:6d:65`, or `656d65`.
function bytesBelow(text, title) {
  const lines = text.split(new RegExp(`\\n *${title}:*\\s*\\n`))[1].split("\n");
  return takeHex(lines, /^ *(?:\d{3}  )?((?:[0-9a-f]{2}[ :]?)+)(?:  .*)?$/);
}

// The bytes after `Name =`, also on the next lines. A text in parentheses can follow each line.
// Test case 3 of RFC 4231 has no `=` after the key.
function bytesAfter(text, name) {
  const lines = text.split(new RegExp(`\\n *${name} *=? *(?:0x)?`))[1].split("\n");
  return takeHex(lines, /^ *((?:[0-9a-f]{2})*)(?: *\(.*| *not provided.*)?$/);
}

function takeHex(lines, pattern) {
  let bytes = "";
  for (const line of lines) {
    const found = line.match(pattern);
    if (!found && line.trim() !== "") {
      break;
    }
    bytes += found?.[1].replace(/[ :]/g, "") ?? "";
  }
  return bytes;
}

async function* rfcVectors() {
  const rfc4231 = await readRfc("https://www.rfc-editor.org/rfc/rfc4231.txt");
  for (const part of section(rfc4231, /\n4\.1\. .*\n/, /\n5\. /).split(/Test Case \d\n/).slice(1)) {
    for (const hash of ["SHA-224", "SHA-256", "SHA-384", "SHA-512"]) {
      yield hash === "SHA-224"
        ? { algorithm: "HMAC", leftOut: "a hash that we do not have" }
        : hmacVector(hash, bytesAfter(part, "Key"), bytesAfter(part, "Data"), bytesAfter(part, `HMAC-${hash}`));
    }
  }

  const rfc5869 = await readRfc("https://www.rfc-editor.org/rfc/rfc5869.txt");
  for (const part of rfc5869.split(/\nA\.\d\.  Test Case \d\n/).slice(1)) {
    const length = Number(part.match(/ L += (\d+)/)[1]);
    yield part.includes("Hash = SHA-256")
      ? hkdfVector("SHA-256", bytesAfter(part, "salt"), bytesAfter(part, "IKM"), bytesAfter(part, "info"), length, bytesAfter(part, "OKM"))
      : { algorithm: "HKDF", leftOut: "a hash that we do not have" };
  }

  const rfc6979 = await readRfc("https://www.rfc-editor.org/rfc/rfc6979.txt");
  for (const part of section(rfc6979, /\nA\.2\.  .*\n/, /\nA\.3\.  /).split(/\nA\.2\.\d+\.  /).slice(1)) {
    const field = (text, name) => text.match(new RegExp(`\\n +${name} = ([0-9A-F]+(?:\\n +[0-9A-F]+(?=\\n|$))*)`))[1].replace(/\s/g, "");
    for (const [text, hash, message] of part.matchAll(/With (SHA-\d+), message = "(\w+)":(?:\n +.*[0-9A-F]+)+/g)) {
      const curve = { 256: "P-256", 384: "P-384" }[part.match(/^ECDSA, (\d+) Bits \(Prime Field\)/)?.[1]];
      if (!curve) {
        yield { algorithm: "ECDSA", leftOut: part.startsWith("DSA") ? "DSA" : otherCurve };
        continue;
      }
      yield nistSignVector(curve, hash, field(part, "x"), Buffer.from(message).toString("hex"), field(part, "Ux"), field(part, "Uy"), field(text, "r"), field(text, "s"));
    }
  }

  yield* rfc7748Vectors();

  const ascii = (text) => Buffer.from(text).toString("hex");
  const rfc7914 = await readRfc("https://www.rfc-editor.org/rfc/rfc7914.txt");
  for (const [, password, salt, iterations, output] of rfc7914.matchAll(/PBKDF2-HMAC-SHA-256 \(P="(.*)", S="(.*)",\s+c=(\d+), dkLen=64\) =\n((?: +(?:[0-9a-f]{2} ?)+\n){4})/g)) {
    yield pbkdf2Vector("SHA-256", ascii(password), ascii(salt), iterations, output.replace(/\s/g, ""));
  }
  for (const [, password, salt, n, r, p, output] of rfc7914.matchAll(/scrypt \(P="(.*)", S="(.*)",\s+N=(\d+), r=(\d+), p=(\d+), dk[lL]en=64\) =\n((?: +(?:[0-9a-f]{2} ?)+\n){4})/g)) {
    const input = `scrypt ${hex(ascii(password))} ${hex(ascii(salt))} ${Math.log2(Number(n))} ${r} ${p}`;
    yield { algorithm: "scrypt", calls: [[`hash_password ${input} 64`, output.replace(/\s/g, "")], [`verify_password ${input} ${output.replace(/\s/g, "")}`, "true"]] };
  }

  const rfc9106 = await readRfc("https://www.rfc-editor.org/rfc/rfc9106.txt");
  for (const part of section(rfc9106, /\n5\.  Test Vectors\n/, /\n6\.  /).split(/\n5\.\d\.  /).slice(1)) {
    const algorithm = part.split(" ")[0];
    const number = (name) => part.match(new RegExp(`${name}: (\\d+)`))[1];
    const field = (name) => part.match(new RegExp(`${name}: ((?:[0-9a-f]{2}\\s+)+)`))[1].replace(/\s/g, "");
    const input = ["Password\\[32\\]", "Salt\\[16\\]", "Secret\\[8\\]", "Associated data\\[12\\]"].map(field).join(" ");
    const settings = ["Memory", "Passes", "Parallelism"].map(number).join(" ");
    yield { algorithm, calls: [[`hash_password ${algorithm} ${input} ${settings} 32`, field("Tag")]] };
  }

  const rfc8032 = await readRfc("https://www.rfc-editor.org/rfc/rfc8032.txt");
  for (const part of section(rfc8032, /\n7\. .*\n/, /\n8\. /).split(/ALGORITHM:\n/).slice(1)) {
    const algorithm = part.trim().split("\n")[0];
    yield algorithm === "Ed25519"
      ? signVector("Ed25519", "Ed25519", bytesBelow(part, "SECRET KEY"), bytesBelow(part, "PUBLIC KEY"), bytesBelow(part, "MESSAGE .*"), undefined, bytesBelow(part, "SIGNATURE"))
      : { algorithm, leftOut: algorithm.startsWith("Ed448") ? "Ed448" : "Ed25519 with a context or a hashed message" };
  }

  const rfc8439 = await readRfc("https://www.rfc-editor.org/rfc/rfc8439.txt");
  const example = section(rfc8439, /\n2\.8\.2\. .*\n/, /\n3\. /);
  const nonce = bytesBelow(example, "32-bit fixed-common part") + bytesBelow(example, "IV");
  yield printedCipher("ChaCha20-Poly1305", example, "Key", nonce, "AAD", "Tag");
  const appendix = section(rfc8439, /\nA\.5\. .*\n/, /\nAppendix B/);
  yield printedCipher("ChaCha20-Poly1305", appendix, "The ChaCha20 Key", bytesBelow(appendix, "The nonce"), "The AAD", "Received Tag");
}

async function* rfc7748Vectors() {
  const text = await readRfc("https://www.rfc-editor.org/rfc/rfc7748.txt");
  const x25519 = section(text, /\n   X25519:\n\n   Input/, /\n   X448:\n/);
  for (const part of `Input${x25519}`.split(/(?=Input scalar:)/)) {
    const bytes = (title) => part.match(new RegExp(`${title}:\\s+([0-9a-f]{64})\\n`))[1];
    yield x25519Vector(bytes("Input scalar"), bytes("Input u-coordinate"), bytes("Output u-coordinate"));
  }

  const start = `09${"00".repeat(31)}`;
  yield x25519Vector(start, start, text.match(/After one iteration:\s+([0-9a-f]{64})\n/)[1]);
  yield { algorithm: "X25519", leftOut: "a chain of 1,000 or 1,000,000 key agreements" };
  yield { algorithm: "X25519", leftOut: "a chain of 1,000 or 1,000,000 key agreements" };

  const [alice, aliceKey, bob, bobKey, shared] = section(text, /\n6\.1\. .*\n/, /\n6\.2\. /).match(/(?<=\n +)[0-9a-f]{64}(?=\n)/g);
  for (const [secret, publicKey, other] of [[alice, aliceKey, bobKey], [bob, bobKey, aliceKey]]) {
    const vector = x25519Vector(secret, other, shared);
    vector.calls.push([`agreement_public_key X25519 ${secret}`, publicKey]);
    yield vector;
  }
  // Two calls, three chains, and the two sides of one agreement.
  for (let i = 0; i < 7; i++) {
    yield { algorithm: "X448", leftOut: "X448" };
  }
}

function printedCipher(algorithm, text, key, nonce, extraData, tag) {
  return aeadVector(algorithm, {
    key: bytesBelow(text, key),
    iv: nonce,
    aad: bytesBelow(text, extraData),
    msg: bytesBelow(text, "Plaintext"),
    ct: bytesBelow(text, "Ciphertext"),
    tag: bytesBelow(text, tag),
    group: { ivSize: nonce.length * 4 },
    result: "valid",
  });
}

async function* draftVectors() {
  const text = await readRfc("https://www.ietf.org/archive/id/draft-irtf-cfrg-xchacha-03.txt");
  const example = section(text, /\nA\.3\.1\. .*\n/, /\nA\.3\.2\. /);
  yield printedCipher("XChaCha20-Poly1305", example, "Key", bytesBelow(example, "IV"), "AAD", "Tag");
  yield { algorithm: "XChaCha20-Poly1305", leftOut: "HChaCha20, a step inside of the algorithm" };
}

const nobleSecp256k1 = "https://raw.githubusercontent.com/paulmillr/noble-secp256k1/71a37f7865b6ab725cf3c019c60dcc177c148d8c/test/vectors/secp256k1";

async function* nobleVectors() {
  const ecdsa = await readJson(`${nobleSecp256k1}/ecdsa.json`);
  for (const v of ecdsa.valid) {
    yield signVector("ECDSA", "ECDSA-digest", v.d, undefined, v.m, undefined, v.signature);
  }
  // The file has only the names of the extra randomness. Its values are in the tests of noble-secp256k1.
  const randomness = {
    extraEntropy0: "0".repeat(64),
    extraEntropy1: "1".padStart(64, "0"),
    extraEntropyRand: "6e723d3fd94ed5d2b6bdd4f123364b0f3ca52af829988a63f8afe91d29db1c33",
    extraEntropyN: order.toString(16),
    extraEntropyMax: "f".repeat(64),
  };
  for (const v of ecdsa.extraEntropy) {
    for (const [name, bytes] of Object.entries(randomness)) {
      yield signVector("ECDSA", "ECDSA-digest", v.d, undefined, v.m, bytes, v[name]);
    }
  }
  for (const v of ecdsa.invalid.sign) {
    yield { algorithm: "ECDSA", calls: [[`sign ECDSA-digest ${hex(v.d)} ${hex(v.m)}`, refused]] };
  }
  for (const v of ecdsa.invalid.verify) {
    yield v.Q.length === 66
      ? verifyVector("ECDSA", "ECDSA-digest", v.Q, v.m, v.signature, false)
      : { algorithm: "ECDSA", leftOut: "a public key that is not compressed" };
  }

  const keys = await readJson(`${nobleSecp256k1}/privates.json`);
  for (const v of keys.valid.isPrivate) {
    yield { algorithm: "ECDSA", calls: [[`public_key ECDSA-digest ${hex(v.d)}`, (result) => refused(result) !== v.expected]] };
  }
  const points = await readJson(`${nobleSecp256k1}/points.json`);
  for (const v of points.valid.pointFromScalar) {
    yield { algorithm: "ECDSA", calls: [[`public_key ECDSA-digest ${hex(v.d)}`, v.expected]] };
  }
  for (const v of points.invalid.pointFromScalar) {
    yield { algorithm: "ECDSA", calls: [[`public_key ECDSA-digest ${hex(v.d)}`, refused]] };
  }
}

// Public keys with one number of q or more, at each place and with each value.
async function* cctvVectors() {
  for (const size of ["512", "768", "1024"]) {
    const algorithm = `ML-KEM-${size}`;
    const file = await download(`https://raw.githubusercontent.com/C2SP/CCTV/b88c4b206254ac543df240097e0f1fcc6a664821/ML-KEM/modulus/ML-KEM-${size}.txt.gz`);
    for (const publicKey of gunzipSync(readFileSync(file)).toString().trim().split("\n")) {
      yield { algorithm, calls: [[`encapsulate ${algorithm} ${publicKey} ${"01".repeat(32)}`, invalidPublicKey]] };
    }
  }
}

async function* xWingVectors() {
  const text = await readRfc("https://www.ietf.org/archive/id/draft-connolly-cfrg-xwing-kem-11.txt");
  for (const part of section(text, /\nAppendix C\. .*\n/, /\nAppendix D\. /).split(/\nseed /).slice(1)) {
    const field = (name) => `\nseed ${part}`.split(new RegExp(`\\n${name}\\b`))[1].match(/^[\s0-9a-f]*?(?=\n[a-z]+\b *(?:\n|[0-9a-f]{64})|\s*$)/)[0].replace(/\s/g, "");
    yield kemVector("X-Wing", { secret: field("seed"), publicKey: field("pk"), randomness: field("eseed"), ciphertext: field("ct"), shared: field("ss") });
  }
}

async function* noblePostQuantumVectors() {
  for (const v of await readJson("https://raw.githubusercontent.com/paulmillr/noble-post-quantum/1b7216d835757011b6badfc428ffab1472cfe6f6/test/vectors/hybrids/test-vectors-MLKEM768X25519.json")) {
    yield kemVector("X-Wing", { secret: v.seed, publicKey: v.pk, randomness: v.randomness, ciphertext: v.ct, shared: v.ss });
  }
}

const specs = "https://raw.githubusercontent.com/ethereum/execution-specs/2f3393a821974b33256dd86a33f144fcff74c25c/tests/frontier/precompiles/test_ecrecover.py";

// The four inputs of `ecrecover` and its output, which is an address or nothing.
async function* ecrecoverVectors() {
  const text = await readText(specs);
  for (const [, fields] of text.matchAll(/pytest\.param\(([\s\S]*?)id="/g)) {
    const [digest, v, r, s, output = ""] = [...fields.matchAll(/bytes\.fromhex\(\s*"([0-9a-f]*)"/g)].map(([, bytes]) => bytes);
    const number = BigInt(`0x${v}`) - 27n;
    if (number !== 0n && number !== 1n) {
      yield { algorithm: "Public key recovery", leftOut: "a `v` that stands for no recovery number" };
      continue;
    }

    const address = output.slice(24) || "none";
    const call = (scalar, recoveryNumber) => `ecrecover ECDSA-digest-recovery ${digest} ${r}${scalar} 0${recoveryNumber}`;
    const scalar = BigInt(`0x${s}`);
    const high = scalar > order / 2n && scalar < order;
    // Ethereum takes a high `s` here. We refuse it, and take the low one with the other number.
    yield {
      algorithm: "Public key recovery",
      calls: high
        ? [[call(s, number), "none"], [call((order - scalar).toString(16).padStart(64, "0"), number ^ 1n), address]]
        : [[call(s, number), address]],
    };
  }
}

export const sources = {
  "nist-cavp": { title: "NIST CAVP", link: "[NIST CAVP](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)", vectors: cavpVectors },
  "nist-acvp": { title: "NIST ACVP", link: "[NIST ACVP](https://github.com/usnistgov/ACVP-Server)", vectors: acvpVectors },
  wycheproof: { title: "Wycheproof", link: "[Wycheproof](https://github.com/C2SP/wycheproof)", vectors: wycheproofVectors },
  keccak: { title: "Keccak team", link: "[Keccak team](https://keccak.team/archives.html)", vectors: keccakVectors },
  rfc: {
    title: "RFC 4231, 5869, 6979, 7748, 7914, 8032, 8439, and 9106",
    link: "RFC [4231](https://www.rfc-editor.org/rfc/rfc4231), [5869](https://www.rfc-editor.org/rfc/rfc5869), [6979](https://www.rfc-editor.org/rfc/rfc6979), [7748](https://www.rfc-editor.org/rfc/rfc7748), [7914](https://www.rfc-editor.org/rfc/rfc7914), [8032](https://www.rfc-editor.org/rfc/rfc8032), [8439](https://www.rfc-editor.org/rfc/rfc8439), and [9106](https://www.rfc-editor.org/rfc/rfc9106)",
    vectors: rfcVectors,
  },
  "xchacha-draft": { title: "XChaCha draft", link: "[XChaCha draft](https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-xchacha-03)", vectors: draftVectors },
  bip340: { title: "BIP 340", link: "[BIP 340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki)", vectors: bip340Vectors },
  "ed25519-speccheck": { title: "ed25519-speccheck", link: "[ed25519-speccheck](https://github.com/novifinancial/ed25519-speccheck)", vectors: speccheckVectors },
  "noble-secp256k1": { title: "noble-secp256k1", link: "[noble-secp256k1](https://github.com/paulmillr/noble-secp256k1)", vectors: nobleVectors },
  cctv: { title: "CCTV", link: "[CCTV](https://github.com/C2SP/CCTV/tree/main/ML-KEM)", vectors: cctvVectors },
  "x-wing-draft": { title: "X-Wing draft", link: "[X-Wing draft](https://datatracker.ietf.org/doc/html/draft-connolly-cfrg-xwing-kem-11)", vectors: xWingVectors },
  "noble-post-quantum": { title: "noble-post-quantum", link: "[noble-post-quantum](https://github.com/paulmillr/noble-post-quantum)", vectors: noblePostQuantumVectors },
  "ethereum-specs": { title: "Ethereum execution specs", link: "[Ethereum execution specs](https://github.com/ethereum/execution-specs)", vectors: ecrecoverVectors },
};
