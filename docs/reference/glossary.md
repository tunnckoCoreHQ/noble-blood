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
The code that runs an algorithm underneath the API: the native `std.crypto` of Blood, another package, or our own code.
_Avoid_: Backend, provider, engine

**Interface**:
A trait of `noble_blood.core` that says what every algorithm of one kind supplies, such as `Hash` and `Signer`.
_Avoid_: Protocol, contract

**Digest**:
The bytes that a hash algorithm gives for its input.
_Avoid_: Checksum, hash value

**Authentication code**:
The bytes that HMAC gives for a key and its input. Who has the key can check them.
_Avoid_: Tag, MAC, signature

**Secret key**:
The bytes that only the owner knows, and that sign.
_Avoid_: Private key, seed

**Wipe**:
To overwrite a secret in memory with zeros.
_Avoid_: Clear, erase, zeroize

**Extra randomness**:
Random bytes that a caller may add to a signature. A signature without them is valid too.
_Avoid_: Entropy, nonce, auxiliary data

**Nonce**:
The secret number that ECDSA uses for one signature. Who learns it can compute the secret key.
_Avoid_: Ephemeral key, random number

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
The last commit on `master`, before the next release.
_Avoid_: Canary, snapshot
