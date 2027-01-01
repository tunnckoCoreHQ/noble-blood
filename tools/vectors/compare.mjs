// Random input for our library and for the noble libraries. The seed is the name of the algorithm and
// the part, so every run has the same input. The objects are like the ones of `sources.mjs`.
import { createCipheriv, createHash } from "node:crypto";
import { noble, nobleVersion } from "./fetch.mjs";

const toHex = (bytes) => Buffer.from(bytes).toString("hex");
const hex = (bytes) => toHex(bytes) || "-";

// The stream of AES in counter mode for a key that is the hash of the seed.
function random(seed) {
  const stream = createCipheriv("aes-256-ctr", createHash("sha256").update(seed).digest(), Buffer.alloc(16));
  const bytes = (length) => new Uint8Array(stream.update(Buffer.alloc(length)));
  const below = (limit) => Buffer.from(bytes(6)).readUIntBE(0, 6) % limit;
  return { bytes, below };
}

function flipped(bytes, bit) {
  const changed = Uint8Array.from(bytes);
  changed[bit >> 3] ^= 1 << (bit & 7);
  return changed;
}

async function hashes() {
  const { sha256, sha384, sha512 } = await noble("hashes/sha2.js");
  const { sha3_224, sha3_256, sha3_384, sha3_512, keccak_256 } = await noble("hashes/sha3.js");
  return {
    "SHA-256": sha256, "SHA-384": sha384, "SHA-512": sha512,
    "SHA3-224": sha3_224, "SHA3-256": sha3_256, "SHA3-384": sha3_384, "SHA3-512": sha3_512, "Keccak-256": keccak_256,
  };
}

// Every length up to 600 bytes, which is more than four blocks of each hash, and then random ones.
// These are not shorter than 16 bytes, so no input comes two times.
async function* compareHash(name) {
  const { bytes, below } = random(name);
  const hash = (await hashes())[name];
  for (let i = 0; i < 6000; i++) {
    const data = bytes(i <= 600 ? i : 16 + below(585));
    yield { algorithm: name, calls: [[`hash ${name} ${hex(data)}`, toHex(hash(data))]] };
  }
}

async function* compareHmac() {
  const { hmac } = await noble("hashes/hmac.js");
  for (const [name, hash] of Object.entries(await hashes())) {
    const { bytes, below } = random(`HMAC-${name}`);
    for (let i = 0; i < 2000; i++) {
      const [key, data] = [bytes(below(300)), bytes(below(300))];
      const code = hmac(hash, key, data);
      const input = `${name} ${hex(key)} ${hex(data)}`;
      yield {
        algorithm: `HMAC-${name}`,
        calls: [
          [`hmac ${input}`, toHex(code)],
          [`verify_hmac ${input} ${hex(code)}`, "true"],
          [`verify_hmac ${input} ${hex(flipped(code, below(8 * code.length)))}`, "false"],
        ],
      };
    }
  }
}

async function* compareHkdf() {
  const { hkdf } = await noble("hashes/hkdf.js");
  for (const [name, hash] of Object.entries(await hashes())) {
    const { bytes, below } = random(`HKDF-${name}`);
    for (let i = 0; i < 1000; i++) {
      const [salt, inputKey, info, length] = [bytes(below(200)), bytes(below(200)), bytes(below(200)), 1 + below(500)];
      const input = `${name} ${hex(salt)} ${hex(inputKey)} ${hex(info)} ${length}`;
      yield { algorithm: `HKDF-${name}`, calls: [[`hkdf ${input}`, toHex(hkdf(hash, inputKey, salt, info, length))]] };
    }
  }
}

// The right hash, then the same answer of `verify` for it and for one with a changed bit. Ours compares only hashes of 16 bytes or more.
function passwordVector(algorithm, call, verify, input, output, { below }) {
  return {
    algorithm,
    calls: [
      [`${call} ${input} ${output.length}`, toHex(output)],
      ...(verify ? [[`${verify} ${input} ${hex(output)}`, "true"], [`${verify} ${input} ${hex(flipped(output, below(8 * output.length)))}`, "false"]] : []),
    ],
  };
}

// The memory has every remainder of 4 times the lanes, and some calls have no secret or no extra data.
async function* compareArgon2(name) {
  const hash = (await noble("hashes/argon2.js"))[name.toLowerCase()];
  const source = random(name);
  const { bytes, below } = source;
  for (let i = 0; i < 400; i++) {
    const [p, t, dkLen] = [1 + below(8), 1 + below(4), 16 + below(150)];
    const m = 8 * p + below(300);
    const [password, salt, key, personalization] = [bytes(below(200)), bytes(8 + below(60)), bytes(i % 2 ? below(64) : 0), bytes(i % 3 ? below(100) : 0)];
    const output = hash(password, salt, { t, m, p, key, personalization, dkLen });
    const input = `${name} ${hex(password)} ${hex(salt)} ${hex(key)} ${hex(personalization)} ${m} ${t} ${p}`;
    yield passwordVector(name, "hash_password", name === "Argon2id" && "verify_password", input, output, source);
  }
}

async function* compareScrypt() {
  const { scrypt } = await noble("hashes/scrypt.js");
  const source = random("scrypt");
  const { bytes, below } = source;
  for (let i = 0; i < 1000; i++) {
    const [log2, r, p, dkLen] = [1 + below(10), 1 + below(12), 1 + below(4), 16 + below(150)];
    const [password, salt] = [bytes(below(200)), bytes(below(100))];
    const output = scrypt(password, salt, { N: 2 ** log2, r, p, dkLen });
    yield passwordVector("scrypt", "hash_password", "verify_password", `scrypt ${hex(password)} ${hex(salt)} ${log2} ${r} ${p}`, output, source);
  }
}

async function* comparePbkdf2() {
  const { pbkdf2 } = await noble("hashes/pbkdf2.js");
  for (const [name, hash] of Object.entries(await hashes())) {
    const source = random(`PBKDF2-${name}`);
    const { bytes, below } = source;
    for (let i = 0; i < 500; i++) {
      const [password, salt, c, dkLen] = [bytes(below(300)), bytes(below(200)), 1 + below(50), 16 + below(200)];
      yield passwordVector(`PBKDF2-${name}`, "pbkdf2", "verify_pbkdf2", `${name} ${hex(password)} ${hex(salt)} ${c}`, pbkdf2(hash, password, salt, { c, dkLen }), source);
    }
  }
}

// One key with its signature, and three answers of `verify`: for the signature, for one with a changed
// bit, and for another message.
function signerVector(algorithm, { below }, type, message, randomness, secret, theirs) {
  const publicKey = theirs.publicKey(secret);
  const signature = theirs.sign(message, secret, randomness);
  const verify = (changed, other) =>
    [`verify ${type} ${hex(publicKey)} ${hex(other)} ${hex(changed)}`, `${theirs.verify(changed, other, publicKey)}`];
  const other = message.length === 0 ? new Uint8Array(1) : flipped(message, below(8 * message.length));
  const sign = randomness
    ? `sign_with_randomness ${type} ${hex(secret)} ${hex(message)} ${hex(randomness)}`
    : `sign ${type} ${hex(secret)} ${hex(message)}`;
  return {
    algorithm,
    calls: [
      [`public_key ${type} ${hex(secret)}`, toHex(publicKey)],
      [sign, toHex(signature)],
      verify(signature, message),
      verify(flipped(signature, below(8 * signature.length)), message),
      verify(signature, type.endsWith("-digest") ? flipped(message, below(256)) : other),
    ],
  };
}

async function* compareEd25519(part) {
  const { ed25519 } = await noble("curves/ed25519.js");
  const source = random(`Ed25519 ${part}`);
  const theirs = {
    publicKey: (secret) => ed25519.getPublicKey(secret),
    sign: (message, secret) => ed25519.sign(message, secret),
    verify: (signature, message, publicKey) => ed25519.verify(signature, message, publicKey, { zip215: false }),
  };
  for (let i = 0; i < 1500; i++) {
    yield signerVector("Ed25519", source, "Ed25519", source.bytes(source.below(300)), undefined, source.bytes(32), theirs);
  }
}

// Keys at both ends of the allowed range come first in each part, then random ones.
const toBytes = (number, length = 32) => Uint8Array.from(Buffer.from(number.toString(16).padStart(2 * length, "0"), "hex"));
const edgesBelow = (order, length = 32) => [1n, 2n, 3n, order / 2n, order / 2n + 1n, order - 3n, order - 2n, order - 1n].map((number) => toBytes(number, length));
const edges = edgesBelow(0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n);

const weierstrass = async (name) => (name === "secp256k1" ? (await noble("curves/secp256k1.js")).secp256k1 : (await noble("curves/nist.js"))[{ "P-256": "p256", "P-384": "p384" }[name]]);

const orElse = (refused, call) => {
  try {
    return toHex(call());
  } catch {
    return refused;
  }
};

// By default, noble-curves makes and takes only the low `s`, also for the curves of NIST. We leave `s` as RFC 6979 gives it, and
// take both forms, so one call has the other form of the signature. In the last one, noble-curves judges a signature of ours whose nonce
// it cannot know.
async function* compareNist(name, part) {
  const curve = await weierstrass(name);
  const { ORDER: order, BYTES: length } = curve.Point.Fn;
  const algorithm = `ECDSA-${name}`;
  const source = random(`${algorithm} ${part}`);
  for (let i = 0; i < 1500; i++) {
    const digest = name === "P-256" && i % 2 === 0;
    const type = digest ? `${algorithm}-digest` : algorithm;
    const theirs = {
      publicKey: (secret) => curve.getPublicKey(secret),
      sign: (message, secret, extraEntropy) => curve.sign(message, secret, { prehash: !digest, extraEntropy, lowS: false }),
      verify: (signature, message, publicKey) => curve.verify(signature, message, publicKey, { prehash: !digest, lowS: false }),
    };
    const message = source.bytes(digest ? 32 : source.below(300));
    const randomness = i % 4 < 2 ? source.bytes(length) : undefined;
    const secret = edgesBelow(order, length)[i >> 2] ?? source.bytes(length);
    const vector = signerVector(algorithm, source, type, message, randomness, secret, theirs);

    const signature = theirs.sign(message, secret, randomness);
    const other = Uint8Array.from([...signature.subarray(0, length), ...toBytes(order - BigInt(`0x${toHex(signature.subarray(length))}`), length)]);
    const publicKey = theirs.publicKey(secret);
    vector.calls.push([`verify ${type} ${hex(publicKey)} ${hex(message)} ${hex(other)}`, `${theirs.verify(other, message, publicKey)}`]);
    vector.calls.push([`sign_randomized ${type} ${hex(secret)} ${hex(message)}`, (made) => made.length === 4 * length && theirs.verify(Buffer.from(made, "hex"), message, publicKey)]);
    // The point of a compressed key with a changed bit is on the curve in half of the cases.
    const changed = flipped(publicKey, source.below(8 * publicKey.length));
    for (const key of name === "P-384" ? [publicKey, changed] : []) {
      vector.calls.push([`uncompressed ${name} ${hex(key)}`, orElse("none", () => curve.Point.fromBytes(key).toBytes(false))]);
    }
    yield vector;
  }
}

// Two key pairs that agree from both sides, a changed public key, and both forms of a public key, also
// with a changed bit.
async function* compareEcdh(name, part) {
  const curve = await weierstrass(name);
  const edges = edgesBelow(curve.Point.Fn.ORDER);
  const type = `ECDH-${name}`;
  const { bytes, below } = random(`${type} ${part}`);
  // Without a number after the 2 or the 3, only one byte is left of the common point.
  const agree = (secret, key) => [`agree ${type} ${hex(secret)} ${hex(key)}`, orElse("!Error.InvalidPublicKey", () => curve.getSharedSecret(secret, key).subarray(1))];
  const convert = (key, compress) => [
    `${compress ? "compressed" : "uncompressed"} ${name} ${hex(key)}`,
    orElse("none", () => curve.Point.fromBytes(key).toBytes(compress)),
  ];

  for (let i = 0; i < 1500; i++) {
    const [ours, other] = [edges[i] ?? bytes(32), edges[i >> 3] ?? bytes(32)];
    const [ourKey, otherKey] = [ours, other].map((secret) => curve.getPublicKey(secret));
    const uncompressed = curve.getPublicKey(other, false);
    yield {
      algorithm: type,
      calls: [
        [`agreement_public_key ${type} ${hex(ours)}`, toHex(ourKey)],
        agree(ours, otherKey),
        agree(other, ourKey),
        agree(ours, flipped(otherKey, below(264))),
        convert(otherKey, false),
        convert(uncompressed, true),
        convert(flipped(otherKey, below(264)), false),
        convert(flipped(uncompressed, below(520)), true),
      ],
    };
  }
}

// A random public key is as good as a real one here, and half of them are on the twist.
async function* compareX25519(part) {
  const { x25519 } = await noble("curves/ed25519.js");
  const { bytes } = random(`X25519 ${part}`);
  for (let i = 0; i < 1500; i++) {
    const [ours, other, key] = [bytes(32), bytes(32), bytes(32)];
    const [ourKey, otherKey] = [ours, other].map((secret) => x25519.getPublicKey(secret));
    const agree = (secret, publicKey) => [`agree X25519 ${hex(secret)} ${hex(publicKey)}`, toHex(x25519.getSharedSecret(secret, publicKey))];
    yield { algorithm: "X25519", calls: [[`agreement_public_key X25519 ${hex(ours)}`, toHex(ourKey)], agree(ours, otherKey), agree(other, ourKey), agree(ours, key)] };
  }
}

async function* compareEcdsa(part) {
  const secp256k1 = await weierstrass("secp256k1");
  const source = random(`ECDSA ${part}`);
  for (let i = 0; i < 1500; i++) {
    const digest = i % 2 === 0;
    const theirs = {
      publicKey: (secret) => secp256k1.getPublicKey(secret),
      sign: (message, secret, extraEntropy) => secp256k1.sign(message, secret, { prehash: !digest, extraEntropy }),
      verify: (signature, message, publicKey) => secp256k1.verify(signature, message, publicKey, { prehash: !digest }),
    };
    const message = source.bytes(digest ? 32 : source.below(300));
    const randomness = i % 4 < 2 ? source.bytes(32) : undefined;
    const secret = edges[i >> 2] ?? source.bytes(32);
    const vector = signerVector("ECDSA", source, digest ? "ECDSA-digest" : "ECDSA", message, randomness, secret, theirs);

    // The same signature as OpenSSL would leave it, which has a high `s` in half of the cases.
    const anyS = secp256k1.sign(message, secret, { prehash: !digest, extraEntropy: randomness, lowS: false });
    vector.calls.push([`low_s secp256k1 ${hex(anyS)}`, toHex(theirs.sign(message, secret, randomness))]);
    yield vector;
  }
}

// One key with its signature and its recovery number, the keys for that number and another one, and the
// key for an `r` that stands for a point with an x at or above the order. No random signature has one.
async function* compareRecovery(part) {
  const { secp256k1 } = await noble("curves/secp256k1.js");
  const source = random(`Recovery ${part}`);
  const scalar = (value) => value.toString(16).padStart(64, "0");
  const recover = (digest, signature, number) => {
    let publicKey = "none";
    try {
      publicKey = toHex(secp256k1.recoverPublicKey(Uint8Array.from([number, ...signature]), digest, { prehash: false }));
    } catch {}
    return [`recover ECDSA-digest-recovery ${hex(digest)} ${hex(signature)} 0${number}`, publicKey];
  };

  for (let i = 0; i < 1500; i++) {
    const isDigest = i % 2 === 0;
    const message = source.bytes(isDigest ? 32 : source.below(300));
    const extraEntropy = i % 4 < 2 ? source.bytes(32) : undefined;
    const secret = edges[i >> 2] ?? source.bytes(32);
    const publicKey = secp256k1.getPublicKey(secret);
    const signed = secp256k1.sign(message, secret, { prehash: !isDigest, extraEntropy, format: "recovered" });
    const digest = isDigest ? message : createHash("sha256").update(message).digest();
    const [number, signature] = [signed[0], signed.subarray(1)];

    // The prime of the curve minus the order is a little above 2^128.
    const small = BigInt(`0x${toHex(source.bytes(16))}`) + 1n;
    const low = BigInt(`0x${toHex(source.bytes(32))}`) >> 2n;
    const chosen = Uint8Array.from(Buffer.from(scalar(small) + scalar(low + 1n), "hex"));
    yield {
      algorithm: "Public key recovery",
      calls: [
        [`sign_recoverable ECDSA-${isDigest ? "digest-" : ""}recovery ${hex(secret)} ${hex(message)} ${hex(extraEntropy ?? [])}`, toHex(signed)],
        [`uncompressed secp256k1 ${hex(publicKey)}`, toHex(secp256k1.Point.fromBytes(publicKey).toBytes(false))],
        recover(digest, signature, number),
        recover(digest, signature, number ^ 1),
        recover(digest, chosen, 2 + (i % 2)),
      ],
    };
  }
}

async function* compareSchnorr(part) {
  const { schnorr } = await noble("curves/secp256k1.js");
  const source = random(`Schnorr ${part}`);
  const theirs = {
    publicKey: (secret) => schnorr.getPublicKey(secret),
    // Without randomness, ours signs with 32 zero bytes, and noble-curves would draw its own.
    sign: (message, secret, randomness = new Uint8Array(32)) => schnorr.sign(message, secret, randomness),
    verify: (signature, message, publicKey) => schnorr.verify(signature, message, publicKey),
  };
  for (let i = 0; i < 1500; i++) {
    const randomness = i % 2 === 0 ? source.bytes(32) : undefined;
    yield signerVector("Schnorr", source, "Schnorr", source.bytes(source.below(300)), randomness, edges[i >> 1] ?? source.bytes(32), theirs);
  }
}

async function* compareCipher(name, load, keyLength, nonceLength) {
  const cipher = await load();
  const { bytes, below } = random(name);
  for (let i = 0; i < 6000; i++) {
    // Every length up to 600 bytes, and ten long ones.
    const length = i < 5990 ? i % 601 : 1 + below(2 ** 20);
    const [key, nonce, extraData, message] = [bytes(keyLength), bytes(nonceLength), bytes(i % 3 === 0 ? 0 : below(100)), bytes(length)];
    const ciphertext = cipher(key, nonce, extraData).encrypt(message);
    const input = `${name} ${hex(key)} ${hex(nonce)} ${hex(extraData)}`;
    yield {
      algorithm: name,
      calls: [
        [`encrypt ${input} ${hex(message)}`, toHex(ciphertext)],
        [`decrypt ${input} ${hex(ciphertext)}`, toHex(message)],
        [`decrypt ${input} ${hex(flipped(ciphertext, below(8 * ciphertext.length)))}`, "!Error.DecryptionFailed"],
      ],
    };
  }
}

const gcm = async () => (await noble("ciphers/aes.js")).gcm;
const chacha = async () => (await noble("ciphers/chacha.js")).chacha20poly1305;
const xchacha = async () => (await noble("ciphers/chacha.js")).xchacha20poly1305;

// One key pair with an encapsulation, and then a changed ciphertext, a random one, and a changed public key.
// The wrong secrets must be the same, and so must be the refusals.
async function* compareKem(name, load, keyLength, randomnessLength) {
  const kem = await load();
  const { bytes, below } = random(name);
  const orRefused = (call) => {
    try {
      return toHex(call());
    } catch {
      return (result) => result.startsWith("!Error.Invalid");
    }
  };
  for (let i = 0; i < 1500; i++) {
    const [secret, randomness] = [bytes(keyLength), bytes(randomnessLength)];
    const { publicKey, secretKey } = kem.keygen(secret);
    const { cipherText, sharedSecret } = kem.encapsulate(publicKey, randomness);
    const decapsulate = (ciphertext) => [`decapsulate ${name} ${hex(secret)} ${hex(ciphertext)}`, orRefused(() => kem.decapsulate(ciphertext, secretKey))];
    const encapsulate = (key) => [
      `encapsulate ${name} ${hex(key)} ${hex(randomness)}`,
      orRefused(() => {
        const sent = kem.encapsulate(key, randomness);
        return Buffer.concat([sent.cipherText, sent.sharedSecret]);
      }),
    ];
    yield {
      algorithm: name,
      calls: [
        [`kem_public_key ${name} ${hex(secret)}`, toHex(publicKey)],
        encapsulate(publicKey),
        [`decapsulate ${name} ${hex(secret)} ${hex(cipherText)}`, toHex(sharedSecret)],
        decapsulate(flipped(cipherText, below(8 * cipherText.length))),
        decapsulate(bytes(cipherText.length)),
        encapsulate(flipped(publicKey, below(8 * publicKey.length))),
      ],
    };
  }
}

// The same as `signerVector`, and then the answers for a random signature, for a changed public key, and for a
// signature that is too short or too long. `malform` gives more signatures that are wrong.
async function* comparePostQuantum(name, load, count, malform = () => []) {
  const signer = await load();
  const source = random(name);
  const { bytes, below } = source;
  const { seed: seedLength, signRand } = signer.lengths;
  for (let i = 0; i < count; i++) {
    const [seed, message] = [bytes(seedLength), bytes(below(300))];
    const keys = signer.keygen(seed);
    const theirs = {
      publicKey: () => keys.publicKey,
      sign: (_message, _seed, randomness) => signer.sign(message, keys.secretKey, { extraEntropy: randomness ?? false }),
      verify: (signature, other, publicKey) => signer.verify(signature, other, publicKey),
    };
    const vector = signerVector(name, source, name, message, i % 2 === 0 ? bytes(signRand) : undefined, seed, theirs);
    const [publicKey, signature] = [vector.calls[0][1], vector.calls[1][1]].map((text) => Uint8Array.from(Buffer.from(text, "hex")));
    const verify = (changed, key, answer) => [`verify ${name} ${hex(key)} ${hex(message)} ${hex(changed)}`, `${answer}`];
    const forged = bytes(signature.length);
    const otherKey = flipped(publicKey, below(8 * publicKey.length));
    vector.calls.push(
      verify(forged, publicKey, theirs.verify(forged, message, publicKey)),
      verify(signature, otherKey, theirs.verify(signature, message, otherKey)),
      verify(signature.subarray(1), publicKey, false),
      verify(Buffer.concat([signature, bytes(1)]), publicKey, false),
      ...malform(signature, source).map((changed) => verify(changed, publicKey, theirs.verify(changed, message, publicKey))),
    );
    yield vector;
  }
}

const slhDsaSigner = (name) => async () => {
  const [, hash, set] = name.match(/^SLH-DSA-(\w+)-(\w+)$/);
  return (await noble("post-quantum/slh-dsa.js"))[`slh_dsa_${hash.toLowerCase()}_${set}`];
};

// The end of a signature of ML-DSA has the places of the hints, in order for each of the `k` polynomials, then zeros, and
// then where the places of each polynomial end. Only one form is valid, so a changed one has to be refused.
const mlDsaHints = { "ML-DSA-44": [80, 4], "ML-DSA-65": [55, 6], "ML-DSA-87": [75, 8] };
function malformHints(name) {
  const [places, k] = mlDsaHints[name];
  return (signature, { below }) => {
    const start = signature.length - places - k;
    const used = signature.at(-1);
    const change = (edit) => {
      const changed = Uint8Array.from(signature);
      edit(changed.subarray(start));
      return changed;
    };
    const place = below(Math.max(used - 1, 1));
    return [
      change((hints) => ([hints[place], hints[place + 1]] = [hints[place + 1], hints[place]])),
      change((hints) => (hints[place + 1] = hints[place])),
      change((hints) => (hints[places - 1] ^= 1 + below(255))),
      change((hints) => (hints[places + below(k)] = below(256))),
      change((hints) => (hints[places + k - 1] = places + 1 + below(255 - places))),
      change((hints) => (hints[below(places + k)] ^= 1 << below(8))),
      change((hints) => hints.fill(0)),
    ];
  };
}

const mlKem = (size) => async () => (await noble("post-quantum/ml-kem.js"))[`ml_kem${size}`];
const xWing = async () => (await noble("post-quantum/hybrid.js")).ml_kem768_x25519;

async function* chain(...parts) {
  for (const part of parts) {
    yield* part;
  }
}

const library = (name) => ({
  title: `noble-${name} ${nobleVersion(name)}`,
  link: `[noble-${name} ${nobleVersion(name)}](https://github.com/paulmillr/noble-${name})`,
});

// The curves are slow in JavaScript, so four jobs share each algorithm.
const inParts = (name, compare) =>
  Object.fromEntries([1, 2, 3, 4].map((part) => [`noble-curves: ${name}, part ${part}`, { ...library("curves"), vectors: () => compare(part) }]));

const hashNames = ["SHA-256", "SHA-384", "SHA-512", "SHA3-224", "SHA3-256", "SHA3-384", "SHA3-512", "Keccak-256"];

// The small sets sign slowly in JavaScript, and SHAKE does too, so they have fewer inputs.
const slhDsaCounts = {
  "SHAKE-128s": 6, "SHAKE-128f": 50, "SHAKE-192s": 4, "SHAKE-192f": 40, "SHAKE-256s": 4, "SHAKE-256f": 30,
  "SHA2-128s": 10, "SHA2-128f": 100, "SHA2-192s": 6, "SHA2-192f": 60, "SHA2-256s": 6, "SHA2-256f": 50,
};
const slhDsa = Object.fromEntries(
  Object.entries(slhDsaCounts).map(([set, count]) => [
    `noble-post-quantum: SLH-DSA-${set}`,
    { ...library("post-quantum"), vectors: () => comparePostQuantum(`SLH-DSA-${set}`, slhDsaSigner(`SLH-DSA-${set}`), count) },
  ]),
);

const mlDsa = Object.fromEntries(
  Object.keys(mlDsaHints).map((name) => {
    const load = async () => (await noble("post-quantum/ml-dsa.js"))[`ml_dsa${name.slice(-2)}`];
    return [`noble-post-quantum: ${name}`, { ...library("post-quantum"), vectors: () => comparePostQuantum(name, load, 1500, malformHints(name)) }];
  }),
);

// The key names the job. Jobs of one library share a row of the table.
export const comparisons = {
  ...slhDsa,
  ...mlDsa,
  ...inParts("Schnorr", compareSchnorr),
  ...inParts("ECDSA", compareEcdsa),
  ...inParts("ECDSA over P-256", (part) => compareNist("P-256", part)),
  ...inParts("ECDSA over P-384", (part) => compareNist("P-384", part)),
  ...inParts("ECDH over P-256", (part) => compareEcdh("P-256", part)),
  ...inParts("ECDH over secp256k1", (part) => compareEcdh("secp256k1", part)),
  ...inParts("X25519", compareX25519),
  ...inParts("Public key recovery", compareRecovery),
  ...inParts("Ed25519", compareEd25519),
  "noble-hashes: hashes": { ...library("hashes"), vectors: () => chain(...hashNames.map(compareHash)) },
  "noble-hashes: HMAC and HKDF": { ...library("hashes"), vectors: () => chain(compareHmac(), compareHkdf()) },
  "noble-hashes: PBKDF2": { ...library("hashes"), vectors: comparePbkdf2 },
  "noble-hashes: scrypt": { ...library("hashes"), vectors: compareScrypt },
  ...Object.fromEntries(["Argon2d", "Argon2i", "Argon2id"].map((name) => [`noble-hashes: ${name}`, { ...library("hashes"), vectors: () => compareArgon2(name) }])),
  "noble-ciphers: AES-GCM": {
    ...library("ciphers"),
    vectors: () => chain(compareCipher("AES-128-GCM", gcm, 16, 12), compareCipher("AES-256-GCM", gcm, 32, 12)),
  },
  "noble-ciphers: ChaCha20-Poly1305": {
    ...library("ciphers"),
    vectors: () => chain(compareCipher("ChaCha20-Poly1305", chacha, 32, 12), compareCipher("XChaCha20-Poly1305", xchacha, 32, 24)),
  },
  "noble-post-quantum: ML-KEM": {
    ...library("post-quantum"),
    vectors: () => chain(...["512", "768", "1024"].map((size) => compareKem(`ML-KEM-${size}`, mlKem(size), 64, 32))),
  },
  "noble-post-quantum: X-Wing": { ...library("post-quantum"), vectors: () => compareKem("X-Wing", xWing, 32, 64) },
};
