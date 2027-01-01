---
description: The hashes, HMAC with its check, and HKDF
---

# Hashes

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

The package `noble_blood.hashes` has hash algorithms, and the functions that work with any of them. Each algorithm is a type for the interface [Hash](interfaces.md#hash) of `noble_blood.core`.

| Type | Digest | Block | Specification |
| --- | --- | --- | --- |
| `Sha256` | 32 bytes | 64 bytes | FIPS 180-4 |
| `Sha384` | 48 bytes | 128 bytes | FIPS 180-4 |
| `Sha512` | 64 bytes | 128 bytes | FIPS 180-4 |
| `Sha3_224` | 28 bytes | 144 bytes | FIPS 202 |
| `Sha3_256` | 32 bytes | 136 bytes | FIPS 202 |
| `Sha3_384` | 48 bytes | 104 bytes | FIPS 202 |
| `Sha3_512` | 64 bytes | 72 bytes | FIPS 202 |
| `Keccak256` | 32 bytes | 136 bytes | The Keccak submission to NIST, as Ethereum uses it |

`Keccak256` and `Sha3_256` give different digests for the same input.

```rust
pub fn digest(data: [u8]) -> Vec<u8>
    needs { noble_blood.core.Crypto }
{
    noble_blood.core.hash<noble_blood.hashes.Sha256>(data)
}
```

For input in parts, use a [Hasher](interfaces.md#hash).

For many inputs with the same start, `Sha256.fork(state)` and `Sha512.fork(state)` give a second state that has read the same data. So the start is hashed only once. A state that has read a secret stays in memory until you finish it. It comes from `Sha256.start_pure()`, so it always runs in pure Blood, also in a program with [AWS-LC](implementations.md).

A function of your own that works with any hash needs two bounds on its type parameter. The page [Interfaces](interfaces.md#hash) shows one.

None of them is for passwords, and neither is HKDF. They are fast, so an attacker can guess a password fast. The page [Passwords](passwords.md) has the ones that are slow on purpose.

## HMAC

HMAC of [RFC 2104](https://www.rfc-editor.org/rfc/rfc2104) gives an authentication code. It proves that somebody with the key made the message.

| Function | What it does |
| --- | --- |
| `hmac<H>(key, data)` | The authentication code, as long as the digest of `H` |
| `verify_hmac<H>(key, data, code)` | True only for the right code |

```rust
pub fn is_from_partner(
    key: [u8],
    message: [u8],
    code: [u8],
) -> bool
    needs { noble_blood.core.Crypto }
{
    noble_blood.hashes.verify_hmac<noble_blood.hashes.Sha256>(
        key,
        message,
        code,
    )
}
```

Check a code with `verify_hmac` and never with `==`. The operator can stop at the first wrong byte, and its time then tells an attacker how much of a guess is right.

The function `verify_hmac` never fails. A code of any other length gives false, also one that is cut off. A protocol with shorter codes is not supported.

## HKDF

HKDF of [RFC 5869](https://www.rfc-editor.org/rfc/rfc5869) derives keys from one secret, such as the [shared secret](curves.md#derive-a-key-from-the-shared-secret) of a key agreement. The arguments have the order of the RFC, so the salt comes first.

| Function | What it does |
| --- | --- |
| `hkdf<H>(salt, input_key, info, len)` | Both steps: `len` bytes from the secret `input_key` |
| `hkdf_extract<H>(salt, input_key)` | The first step: one key, as long as the digest of `H` |
| `hkdf_expand<H>(key, info, len)` | The second step: `len` bytes from a key of the first step |

```rust
pub fn session_key(shared: [u8], salt: [u8]) -> Vec<u8>
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    noble_blood.hashes.hkdf<noble_blood.hashes.Sha256>(
        salt,
        shared,
        "my-app session",
        32,
    )?
}
```

Another `info` gives another key, so one secret can give a key for each purpose. An empty `salt` is allowed.

- More than 255 digests fail with `OutputTooLong`, which names the largest length.
- A `key` for `hkdf_expand` that is shorter than the digest fails with `WrongLength`.

## Secrets in memory

These functions wipe what they compute on the way: the padded key, the key between the two steps of HKDF, the state of the hash, and the stack that they used. The keys that you give and the bytes that you get are yours to wipe. A trap ends the program without a wipe.
