// The calls of `calls/main.blood` with the noble libraries: the same inputs, the same loop, and the same line as the result.
//
//   calls.mjs <algorithm> <what> <warm-up in ms> <time in ms>   with the messages for ML-DSA as the input
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { noble } from "../tools/vectors/fetch.mjs";

const filled = (length, value) => new Uint8Array(length).fill(value);
const [algorithm, what, warmUp, time] = process.argv.slice(2);
const messages = readFileSync(0, "utf8").trim().split("\n").map((line) => new Uint8Array(Buffer.from(line)));

const hash = async (file, name) => {
  const run = (await noble(`hashes/${file}`))[name];
  const data = filled(Number(what), 1);
  return () => run(data);
};

const cipher = async (file, name) => {
  const make = (await noble(`ciphers/${file}`))[name];
  const [key, nonce, data] = [filled(32, 7), filled(12, 2), filled(Number(what), 1)];
  return () => make(key, nonce, new Uint8Array(0)).encrypt(data);
};

const truth = (value) => Uint8Array.of(value ? 1 : 0);

// The time to sign with ML-DSA depends on the message, so only it takes all of them.
const cycle = algorithm === "ML-DSA-65" && what === "sign" ? messages.length : 1;
const signer = ({ publicKey, sign, signRandomized, verify }) => {
  if (what === "sign") {
    return (i) => sign(messages[i % cycle]);
  }
  if (what === "sign_randomized") {
    // The signature is another one each time, so the result that every run agrees on is only its length.
    return () => Uint8Array.of(signRandomized(messages[0]).length);
  }
  const signature = sign(messages[0]);
  return () => truth(verify(signature, messages[0], publicKey));
};

const curveSigner = (curve, signOptions, verifyOptions, secret = filled(32, 7)) => {
  return signer({
    publicKey: curve.getPublicKey(secret),
    sign: (message) => curve.sign(message, secret, signOptions),
    signRandomized: (message) => curve.sign(message, secret, { ...signOptions, extraEntropy: true }),
    verify: (signature, message, publicKey) => curve.verify(signature, message, publicKey, verifyOptions),
  });
};

const postQuantumSigner = (scheme, keyByte) => {
  const { publicKey, secretKey } = scheme.keygen(filled(scheme.lengths.seed, keyByte));
  return signer({
    publicKey,
    sign: (message) => scheme.sign(message, secretKey, { extraEntropy: false }),
    verify: (signature, message, key) => scheme.verify(signature, message, key),
  });
};

const kem = (scheme) => {
  const { publicKey, secretKey } = scheme.keygen(filled(scheme.lengths.seed, 7));
  const randomness = filled(algorithm === "X-Wing" ? 64 : 32, 9);
  if (what === "encapsulate") {
    return () => scheme.encapsulate(publicKey, randomness).cipherText;
  }
  const { cipherText } = scheme.encapsulate(publicKey, randomness);
  return () => scheme.decapsulate(cipherText, secretKey);
};

const cases = {
  "SHA-256": () => hash("sha2.js", "sha256"),
  "SHA3-256": () => hash("sha3.js", "sha3_256"),
  "HMAC-SHA-256": async () => {
    const [{ hmac }, { sha256 }] = [await noble("hashes/hmac.js"), await noble("hashes/sha2.js")];
    const [key, data] = [filled(32, 7), filled(Number(what), 1)];
    return () => hmac(sha256, key, data);
  },
  // The least that OWASP names for each of the three, which are the defaults of ours.
  Argon2id: async () => {
    const { argon2id } = await noble("hashes/argon2.js");
    return () => argon2id(filled(16, 7), filled(16, 2), { t: 2, m: 19456, p: 1, dkLen: 32 });
  },
  scrypt: async () => {
    const { scrypt } = await noble("hashes/scrypt.js");
    return () => scrypt(filled(16, 7), filled(16, 2), { N: 2 ** 17, r: 8, p: 1, dkLen: 32 });
  },
  "PBKDF2-SHA-256": async () => {
    const [{ pbkdf2 }, { sha256 }] = [await noble("hashes/pbkdf2.js"), await noble("hashes/sha2.js")];
    return () => pbkdf2(sha256, filled(16, 7), filled(16, 2), { c: 600000, dkLen: 32 });
  },
  "AES-256-GCM": () => cipher("aes.js", "gcm"),
  "ChaCha20-Poly1305": () => cipher("chacha.js", "chacha20poly1305"),
  // The rules of ours: no signature that only ZIP 215 allows, and `s` as RFC 6979 gives it over P-256 and P-384.
  Ed25519: async () => curveSigner((await noble("curves/ed25519.js")).ed25519, {}, { zip215: false }),
  "ECDSA-P-256": async () => curveSigner((await noble("curves/nist.js")).p256, { lowS: false }, { lowS: false }),
  "ECDSA-P-384": async () => curveSigner((await noble("curves/nist.js")).p384, { lowS: false }, { lowS: false }, filled(48, 7)),
  "ECDSA-secp256k1": async () => curveSigner((await noble("curves/secp256k1.js")).secp256k1),
  // Ours signs with 32 zero bytes when it gets no randomness.
  Schnorr: async () => curveSigner((await noble("curves/secp256k1.js")).schnorr, filled(32, 0)),
  Recovery: async () => {
    const { secp256k1 } = await noble("curves/secp256k1.js");
    const digest = filled(32, 1);
    const signature = secp256k1.sign(digest, filled(32, 7), { prehash: false, format: "recovered" });
    return () => secp256k1.recoverPublicKey(signature, digest, { prehash: false });
  },
  X25519: async () => {
    const { x25519 } = await noble("curves/ed25519.js");
    const [secret, publicKey] = [filled(32, 7), x25519.getPublicKey(filled(32, 9))];
    return () => x25519.getSharedSecret(secret, publicKey);
  },
  "ML-KEM-768": async () => kem((await noble("post-quantum/ml-kem.js")).ml_kem768),
  "X-Wing": async () => kem((await noble("post-quantum/hybrid.js")).ml_kem768_x25519),
  "ML-DSA-65": async () => postQuantumSigner((await noble("post-quantum/ml-dsa.js")).ml_dsa65, 0),
  "SLH-DSA-SHA2-128f": async () => postQuantumSigner((await noble("post-quantum/slh-dsa.js")).slh_dsa_sha2_128f, 7),
};

const call = await cases[algorithm]();
const now = () => Number(process.hrtime.bigint());
let sink = 0;
const run = (step) => {
  for (let i = 0; i < step; i++) {
    sink ^= call(i)[0];
  }
};

const first = createHash("sha256").update(call(0)).digest("hex");
let step = cycle;
const warm = now();
while (now() - warm < warmUp * 1e6) {
  const batch = now();
  run(step);
  if (now() - batch < 1e6) {
    step *= 2;
  }
}

let calls = 0;
let elapsed = 0;
const timer = now();
while (elapsed < time * 1e6) {
  run(step);
  calls += step;
  elapsed = now() - timer;
}
if (sink > 255) throw new Error("unreachable, and it keeps the results alive");
process.stdout.write(`${elapsed} ${calls} ${first}`);
