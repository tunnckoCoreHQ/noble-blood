---
description: The terms of noble-blood, one meaning each
---

# Glossary

This glossary owns the terms of noble-blood. Use one term for one concept, and repeat it. The file `GLOSSARY.md` in the root is a link to this page.

## Language

**Algorithm**:
A named cryptographic function with a public specification.
_Avoid_: Cipher suite, scheme

**Implementation**:
The code that runs an algorithm underneath the API. There are two: AWS-LC with the pure-Blood code for the rest, and only the pure-Blood code, which has no RSA.
_Avoid_: Backend, provider, engine

**AWS-LC**:
The crypto library of Amazon Web Services, in C and assembly. The package `noble_blood.awslc` calls it.
_Avoid_: awslc, LibCrypto, BoringSSL

**Pure-Blood code**:
The code of an algorithm without C: the native `std.crypto` of Blood, and our own code in Blood.
_Avoid_: Fallback, software implementation

**Interface**:
A trait of `noble_blood.core` that says what every algorithm of one kind supplies, such as `Hash`, `Signer`, `Aead`, `Kem`, and `KeyAgreement`.
_Avoid_: Protocol, contract

**Digest**:
The bytes that a hash algorithm gives for its input.
_Avoid_: Checksum, hash value

**Authentication code**:
The bytes that HMAC gives for a key and its input. Who has the key can check them.
_Avoid_: MAC, signature

**Password hash**:
The bytes that an algorithm gives for a password and a salt, slowly on purpose. Argon2id, scrypt, and PBKDF2 are such algorithms.
_Avoid_: Encrypted password, tag, derived key

**Salt**:
Random bytes that are stored beside a password hash, so that the same password gives another hash for each user. It is no secret. The salt of HKDF is an optional public input. The salt of PSS is in the signature, and everybody may know it.
_Avoid_: Nonce, pepper

**Settings**:
The numbers that say how much time and memory a password hash costs, such as the passes of Argon2. They are stored beside the hash.
_Avoid_: Parameters, cost factor, work factor

**Limits**:
The most that the settings of one call may ask for.
_Avoid_: Quota, maximum cost

**Lane**:
A part of the work of Argon2 or scrypt that could run in parallel. Here the lanes run one after the other.
_Avoid_: Thread, parallelism, degree of parallelism

**Secret key**:
The bytes that only their owners know, and that sign, encrypt, decrypt, decapsulate, or agree on a secret.
_Avoid_: Private key, seed

**Cipher**:
An algorithm that encrypts a message and authenticates it with a secret key. Its interface is `Aead`.
_Avoid_: Encryption scheme

**Ciphertext**:
What a cipher gives for a message: the encrypted message and then the tag. In a key encapsulation, the bytes that carry the shared secret to the owner of the public key.
_Avoid_: Sealed message, box

**Forged ciphertext**:
A ciphertext that nobody made with `encrypt` or `encapsulate` for this key, such as a changed one.
_Avoid_: Bad ciphertext, tampered ciphertext

**Key encapsulation**:
An algorithm that gives two sides the same shared secret: one makes it from a public key, together with a ciphertext, and the other one gets it from that ciphertext. Its interface is `Kem`.
_Avoid_: Key exchange, handshake

**Key agreement**:
An algorithm that gives two sides the same shared secret, each from its own secret key and the public key of the other one. There is no ciphertext. Its interface is `KeyAgreement`, and X25519 and ECDH are such algorithms.
_Avoid_: Key exchange, Diffie-Hellman, handshake

**Shared secret**:
The bytes that both sides have after a key encapsulation or a key agreement. Keys are derived from them.
_Avoid_: Session key, master secret

**Tag**:
The last bytes of a ciphertext, which prove that nobody changed it or its extra data.
_Avoid_: MAC, checksum

**Extra data**:
Bytes that a cipher authenticates and does not encrypt.
_Avoid_: AAD, associated data, additional data

**Wipe**:
To overwrite a secret in memory with zeros.
_Avoid_: Clear, erase, zeroize

**Extra randomness**:
Random bytes that a caller may add to a signature. A signature without them is valid too.
_Avoid_: Entropy, nonce, auxiliary data

**Randomized signature**:
A signature that the function `sign_randomized` makes. It does not promise the same bytes for the same input.
_Avoid_: Fast signature, non-deterministic signature

**Nonce**:
A value that must never repeat under one secret key. The nonce of a cipher comes from the caller and is public. The nonce of ECDSA and of Schnorr is secret, and who learns it can compute the secret key. It comes from the key and the message, or AWS-LC draws it for a randomized signature.
_Avoid_: IV, ephemeral key, random number

**Low `s`**:
The number `s` of an ECDSA signature when it is at most half of the order of the curve. For each signature, the order minus `s` fits too, so one of the two is high.
_Avoid_: Canonical, normalized

**Compressed form**:
A public key over secp256k1 or P-256 with 33 bytes, or over P-384 with 49: `2` or `3`, then the coordinate `x`. The uncompressed form has 65 bytes, or 97: `4`, then `x` and `y`.
_Avoid_: Short key, raw key

**Recovery number**:
A number from 0 to 3 that says which public key belongs to an ECDSA signature and its digest. It is not a part of the signature.
_Avoid_: Recovery id, `v`, parity

**Parameter set**:
One of the versions of an algorithm that its specification names, with fixed lengths and a fixed strength, such as ML-DSA-65 or SLH-DSA-SHA2-128s.
_Avoid_: Variant, level, mode

**Padding**:
How RSA puts the digest of a message into a number as large as its key. There are two: PKCS#1 v1.5, and PSS, which adds a salt.
_Avoid_: Scheme, encoding

**Prime**:
One of the two secret numbers `p` and `q` of an RSA key, whose product is the public `n`.
_Avoid_: Factor

**Test vector**:
An input with the result that an algorithm must give for it.
_Avoid_: Fixture, sample

**Invalid test vector**:
An input that an algorithm must refuse, such as a changed signature or a key that is cut off.
_Avoid_: Negative test, bad case

**Release**:
A version with the tag `v<version>` and a GitHub release.
_Avoid_: Stable release, production release

**Nightly**:
The last commit on `master`, before the next release. It has a GitHub prerelease on the tag `nightly`.
_Avoid_: Canary, snapshot
