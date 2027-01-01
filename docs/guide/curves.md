---
description: Ed25519, ECDSA over P-256, P-384, and secp256k1 with public key recovery, Schnorr, and key agreement with X25519 and ECDH, their formats, and which signatures and keys they refuse
search:
  keywords: [Ed25519, X25519, Curve25519, EdDSA, P-256, secp256r1, prime256v1, ES256, P-384, secp384r1, ES384, WebAuthn, passkey, JWT, JWK, secp256k1, ES256K, Bitcoin, Ethereum, ECDSA, ECDH, Schnorr, BIP 340, Taproot, Diffie-Hellman]
---

# Curves

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

The package `noble_blood.curves` has signatures and key agreement over elliptic curves. Each algorithm is a type for the functions of [noble_blood.core](interfaces.md).

| Type | What it is |
| --- | --- |
| `Ed25519` | [Signatures](#ed25519) |
| `P256Ecdsa`, `P256EcdsaDigest` | [Signatures](#ecdsa-over-p-256), as in JWT with `ES256`, in WebAuthn, and in TLS |
| `P384Ecdsa` | [Signatures](#ecdsa-over-p-384), as in JWT with `ES384` |
| `Secp256k1Ecdsa`, `Secp256k1EcdsaDigest` | [Signatures](#ecdsa-over-secp256k1), as in Bitcoin and Ethereum |
| `Secp256k1Schnorr` | [Signatures](#schnorr-over-secp256k1), as in Taproot |
| `X25519`, `P256Ecdh`, `Secp256k1Ecdh` | [Key agreement](#key-agreement) |

## Ed25519

The type `noble_blood.curves.Ed25519` is Ed25519 of [RFC 8032](https://www.rfc-editor.org/rfc/rfc8032). It is not Ed25519ctx or Ed25519ph.

```rust
pub fn sign_and_verify(message: [u8]) -> bool
    needs {
        noble_blood.core.Crypto,
        std.sys.Random,
    }
    fails {
        noble_blood.core.Error,
        std.os.Errno,
    }
{
    let key: noble_blood.core.SecretKey<
        noble_blood.curves.Ed25519
    > = noble_blood.core.SecretKey.generate({
        n => std.sys.Random.bytes(n)?
    })?
    defer key.wipe()

    let public = noble_blood.core.public_key(key)
    let sig = noble_blood.core.sign(key, message)?

    noble_blood.core.verify<
        noble_blood.curves.Ed25519
    >(public.view_of(), message, sig.view_of())
}
```

| Format | Bytes |
| --- | --- |
| Secret key | 32, the "private key" of the RFC. Every value is allowed. Some libraries store 64 bytes, with the public key after it: take the first 32. |
| Public key | 32 |
| Signature | 64, the point `R` and then the number `S` |

It takes no extra randomness, so `sign_with_randomness` fails with `WrongLength` for any.

The function `sign` does not check the new signature, and neither does AWS-LC or the `std.crypto` of Blood, which make it. When the computer makes an error, you can get a wrong signature. Together with the correct one of the same message, it can give the secret key away. You can call `verify` before you give a signature out, but that does not find every error.

### What verify refuses

Libraries for Ed25519 agree on normal signatures and differ on odd ones. The function `verify` is strict. It gives false in each of these cases:

- **The number `S` is too large.** It must be below the order `L` of the group. Else anybody could change a valid signature into another valid one.
- **The public key has a small order.** With such a key, one signature can be valid for many messages.
- **The public key has a mixed order.** It is a normal point plus one of small order. A verifier with another equation can disagree about it.
- **The public key or `R` is not canonical.** The coordinate `y` must be below `2^255 - 19`, and the sign of `x = 0` must be 0. So a point has only one form.
- **The public key or `R` is not on the curve.**
- **The signature fits only the cofactored equation.** The RFC allows a check that multiplies both sides by 8. Here `S * B = R + k * A` must hold as it is, so an `R` with a part of small order is refused.

One odd signature is valid: `R` can be the neutral point when the equation holds. Only the owner of the secret key can make it.

AWS-LC and pure Blood refuse and accept the same, and so will a later version. The tests hold them to that with every test vector of [Wycheproof](https://github.com/C2SP/wycheproof) and [ed25519-speccheck](https://github.com/novifinancial/ed25519-speccheck). Wycheproof calls 29 of its 210 vectors "acceptable", because the RFC leaves the choice open. All 29 have a public key of small or mixed order, and `verify` refuses them.

## ECDSA over P-256

ECDSA of [FIPS 186-5](https://csrc.nist.gov/pubs/fips/186-5/final) over the curve P-256, which is also called secp256r1 and prime256v1. It has two types, and they differ only in what they sign:

| Type | Message |
| --- | --- |
| `noble_blood.curves.P256Ecdsa` | Any bytes. It signs their SHA-256, as `ES256` does. |
| `noble_blood.curves.P256EcdsaDigest` | A digest of 32 bytes that you made, with any hash. `sign` fails with `WrongLength` for another length, and `verify` is false. |

The formats are the ones of [ECDSA over secp256k1](#ecdsa-over-secp256k1): a secret key of 32 bytes, a compressed public key of 33, a signature of 64 with `r` and then `s`, and 32 bytes of extra randomness. The nonce, the check of a new signature, and its limits are the same too.

WebAuthn and JWK have the coordinates `x` and `y` of a public key. This function checks a signature with them:

```rust
pub fn is_signed_by_passkey(
    x: [u8],
    y: [u8],
    message: [u8],
    signature: [u8],
) -> bool
    needs { noble_blood.core.Crypto }
{
    let uncompressed: Vec<u8> = [4u8]
    for byte in x { uncompressed.push(byte) }
    for byte in y { uncompressed.push(byte) }

    let compressed = noble_blood.curves
        .p256_compressed_public_key(
            uncompressed.view_of(),
        )
    let .Some(public_key) = compressed else {
        return false
    }

    noble_blood.core.verify<
        noble_blood.curves.P256Ecdsa
    >(public_key, message, signature)
}
```

JWT has the 64 bytes of a signature that this library takes. WebAuthn and TLS send a signature in DER, which this library does not read. Take the two numbers out first, and fill each with zeros in front to 32 bytes.

### One signature has two valid forms

For each signature `(r, s)`, the pair `(r, -s)` fits the same message. **Over P-256, `verify` accepts both.** Software for JWT, WebAuthn, and TLS makes signatures with a high `s`, and to refuse them would refuse about half of all valid ones. The function `sign` gives `s` as RFC 6979 computes it, high or low.

So anybody can change a valid signature into the other valid one, without the secret key. The message stays the same. Never use a signature as the name of a message, or to find out whether you saw a message before. Use the digest of the message for that.

### What verify refuses over P-256

- **The number `r` or `s` is zero, or not below the order of the curve.**
- **The public key is not in the compressed form.** [Two functions](#the-forms-of-a-public-key) change the form.
- **The coordinate `x` of the public key is not below the prime of the curve.**
- **The public key is not on the curve.**
- **The digest does not have 32 bytes,** for `P256EcdsaDigest`.

AWS-LC and pure Blood refuse and accept the same, and so will a later version. The tests hold them to that with test vectors of [Wycheproof](https://github.com/C2SP/wycheproof) and NIST.

### Sign many tokens

The function `sign` promises the same signature each time. AWS-LC cannot give that, so `sign` runs in pure Blood, and its check takes most of the time. The function `sign_randomized` of `noble_blood.core` has no such promise, so AWS-LC can run it. Over P-256 that is [about 40 times as fast](speed.md), and over P-384 about 28 times:

```rust
pub fn sign_token(
    key: noble_blood.core.SecretKey<
        noble_blood.curves.P256Ecdsa
    >,
    token: [u8],
) -> Vec<u8>
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    noble_blood.core.sign_randomized(key, token)?
}
```

Everybody verifies both kinds of signature in the same way.

| | `sign` | `sign_randomized` with AWS-LC |
| --- | --- | --- |
| The same input | Gives the same signature | Gives another one each time |
| The nonce | From the secret key and the message, as RFC 6979 says | Random. AWS-LC draws it, and mixes the secret key and the digest into the draw. |
| A check before you get the signature | Yes | No |

- **Use `sign_randomized`** for a server that signs many tokens and runs with AWS-LC.
- **Use `sign`** when two signatures of one message must be equal, such as in a test or a cache, or when you want the check.

**Why there is no check.** With `sign`, one correct and one wrong signature of the same message give the secret key away, because both have the same nonce. A random nonce is another one each time, so these two do not. An error in the secret key itself can still tell one bit of it. When the computer makes an error, you can still get a signature that is not valid. To find that, call `verify`. It takes about four times as long as the signature over P-256, and about three times over P-384.

In pure Blood, `sign_randomized` gives the signature of `sign`, with its check and its speed, because this library has no random bytes of its own there. So does every other algorithm, such as `Ed25519` and `Secp256k1Ecdsa`, with both implementations. The function never fails for that reason, so generic code can always call it.

## ECDSA over P-384

ECDSA of [FIPS 186-5](https://csrc.nist.gov/pubs/fips/186-5/final) over the curve P-384, which is also called secp384r1. The type `noble_blood.curves.P384Ecdsa` signs the SHA-384 of the message, as `ES384` does in JWT.

| Format | Bytes |
| --- | --- |
| Secret key | 48, a number from 1 to the order of the curve minus 1, with the highest byte first. Any other number fails with `InvalidSecretKey`. |
| Public key | 49, the compressed form of SEC 1: `2` or `3`, then the coordinate `x` |
| Signature | 96, the number `r` and then the number `s`, each with the highest byte first. It is not DER. |
| Extra randomness | 48 |

This function checks a signature with the coordinates `x` and `y` of a JWK, each with 48 bytes:

```rust
pub fn is_valid_es384(
    x: [u8],
    y: [u8],
    signed: [u8],
    signature: [u8],
) -> bool
    needs { noble_blood.core.Crypto }
{
    let uncompressed: Vec<u8> = [4u8]
    for byte in x { uncompressed.push(byte) }
    for byte in y { uncompressed.push(byte) }

    let compressed = noble_blood.curves
        .p384_compressed_public_key(
            uncompressed.view_of(),
        )
    let .Some(public_key) = compressed else {
        return false
    }

    noble_blood.core.verify<
        noble_blood.curves.P384Ecdsa
    >(public_key, signed, signature)
}
```

All else is as [over P-256](#ecdsa-over-p-256). A signature has [two valid forms](#one-signature-has-two-valid-forms), and `verify` accepts both. It refuses a number out of range, and a public key that is not in the compressed form or not on the curve. The nonce is the one of RFC 6979, with HMAC over SHA-384, and `sign` checks each new signature. For many signatures, see [`sign_randomized`](#sign-many-tokens).

There is no type for a digest, and no key agreement over P-384.

## ECDSA over secp256k1

ECDSA of [SEC 1](https://www.secg.org/sec1-v2.pdf) over the curve secp256k1, which Bitcoin and Ethereum use. It has two types, and they differ only in what they sign:

| Type | Message |
| --- | --- |
| `noble_blood.curves.Secp256k1Ecdsa` | Any bytes. It signs their SHA-256. |
| `noble_blood.curves.Secp256k1EcdsaDigest` | A digest of 32 bytes that you made, with any hash. `sign` fails with `WrongLength` for another length, and `verify` is false. |

```rust
pub fn sign_transfer(
    key: noble_blood.core.SecretKey<
        noble_blood.curves.Secp256k1Ecdsa
    >,
    transfer: [u8],
) -> Vec<u8>
    needs {
        noble_blood.core.Crypto,
        std.sys.Random,
    }
    fails {
        noble_blood.core.Error,
        std.os.Errno,
    }
{
    let randomness = std.sys.Random.bytes(32)?

    noble_blood.core.sign_with_randomness(
        key,
        transfer,
        randomness.view_of(),
    )?
}
```

| Format | Bytes |
| --- | --- |
| Secret key | 32, a number from 1 to the order of the curve minus 1, with the highest byte first. Any other number fails with `InvalidSecretKey`. |
| Public key | 33, the compressed form of SEC 1: `2` or `3`, then the coordinate `x` |
| Signature | 64, the number `r` and then the number `s`, each with the highest byte first. It is not DER. |
| Extra randomness | 32 |

The function `sign` takes the nonce from the secret key and the digest, as [RFC 6979](https://www.rfc-editor.org/rfc/rfc6979) says. So it needs no randomness, and the same input always gives the same signature. The function `sign_with_randomness` adds your 32 bytes to that, as section 3.6 of the RFC says. A bad source of randomness there does not make the signature weaker than one of `sign`.

Both functions check the new signature before they give it to you. When the check fails, the computer made an error, and they fail with `SigningFailed`, because a wrong signature can give the secret key away. The check makes the nonce, the public key, and the digest again, and then does what `verify` does. It also compares the recovery number. For `Secp256k1EcdsaDigest` it reads your digest again.

| Wrong bit in memory | Result |
| --- | --- |
| In the nonce, in `r`, in `s`, or in the recovery number, while it signs | `SigningFailed` |
| In the secret key, the message, or the digest, while it signs | `SigningFailed` when it changes the signature |
| In the secret key, the message, or the digest, before it signs | A valid signature for the changed input. It does not give the key away. |
| In the signature, after the check | You get the wrong signature. It does not give the key away. |

The check finds one error, not every combination of two. To find a secret key that changed before, call `verify` with a public key that you stored.

A signature does not hide which digest it is for. With `Secp256k1EcdsaDigest`, always make the digest yourself. Anybody can invent a digest together with a signature that fits it.

### What verify refuses

For each signature `(r, s)`, the pair `(r, -s)` fits the same message. So anybody could change a valid signature into another valid one. As in Bitcoin, only the low `s` counts here, unlike over P-256, and `sign` always gives that one.

The function `verify` gives false in each of these cases:

- **The number `s` is high.** It must be at most half of the order of the curve. Other libraries may give a high one, and [a function](#a-signature-with-a-high-s) makes it low.
- **The number `r` or `s` is zero, or not below the order of the curve.**
- **The public key is not in the compressed form.** The first byte must be `2` or `3`, and the length 33. The form with 65 bytes is refused, and [a function](#the-forms-of-a-public-key) changes it.
- **The coordinate `x` of the public key is not below the prime of the curve.** So a point has only one form.
- **The public key is not on the curve.** No point has this `x`.
- **The digest does not have 32 bytes,** for `Secp256k1EcdsaDigest`.

AWS-LC and pure Blood refuse and accept the same, and so will a later version. The tests hold them to that with test vectors of [Wycheproof](https://github.com/C2SP/wycheproof) and [noble-secp256k1](https://github.com/paulmillr/noble-secp256k1). Wycheproof calls 72 signatures with a high `s` valid, because ECDSA itself allows them, and `verify` refuses them.

### A signature with a high `s`

OpenSSL gives a high `s` for about half of its signatures, and so do the libraries over it. So a valid token with `ES256K` can have one. The function `secp256k1_low_s` gives the form that `verify` accepts:

```rust
pub fn is_valid_es256k(
    public_key: [u8],
    signed: [u8],
    signature: [u8],
) -> bool
    needs { noble_blood.core.Crypto }
{
    let low_s = noble_blood.curves
        .secp256k1_low_s(signature)
    let .Some(low) = low_s else {
        return false
    }

    noble_blood.core.verify<
        noble_blood.curves.Secp256k1Ecdsa
    >(public_key, signed, low)
}
```

A signature with a low `s` stays as it is. The result is nothing when the length is not 64, or when `r` or `s` is zero or not below the order of the curve. The function does not verify, so always call `verify` with the result.

**The strict `verify` stays the default, because a signature with two valid forms can be changed by anyone.** The message stays the same, but the bytes do not. In Bitcoin, anybody could once change the name of a transaction that way, because the name was a hash over the signature. With this function, you accept both forms again. That is right for a token, where only the message counts. Never use the signature as a name, a key of a cache, or a proof that you did not see a token before.

### Recover the public key

A signature together with its digest fits at most four public keys. The recovery number, 0 to 3, says which one is right. A transaction of Ethereum has no public key in it, because the receiver computes the key from the signature.

These functions of the type `noble_blood.curves.Secp256k1EcdsaDigest` make and use the number:

| Function | Result |
| --- | --- |
| `sign_recoverable(key, digest)` | The same signature as `sign`, and its number |
| `sign_recoverable_with_randomness(key, digest, randomness)` | The same signature as `sign_with_randomness`, and its number |
| `recover_public_key(digest, signature, recovery_number)` | The public key in the compressed form, or nothing |

The type `Secp256k1Ecdsa` has the first two for a message. To recover the public key there, hash the message with SHA-256 first, and call the function of `Secp256k1EcdsaDigest`.

```rust
pub fn is_signed_by(
    public_key: [u8],
    digest: [u8],
    signature: [u8],
    recovery_number: u8,
) -> bool {
    let recovered =
        noble_blood.curves.Secp256k1EcdsaDigest
            .recover_public_key(
                digest,
                signature,
                recovery_number,
            )

    match recovered {
        .Some(key) => key[0..33] == public_key,
        .None => false,
    }
}
```

**Always compare the result.** A valid signature also gives some public key for almost every other digest. So a result alone proves nothing. Compare it with a key or an address that you expect.

#### The format of the number

Both functions that sign return a `Secp256k1RecoverableSignature` with two fields. The field `signature` has the 64 bytes that `verify` takes, and `recovery_number` has the number. No format here puts the two into 65 bytes, because others do not agree on the place of the number:

| Format | Bytes |
| --- | --- |
| noble-curves, `format: "recovered"` | The number, then `r` and `s` |
| Ethereum, in most libraries and contracts | `r` and `s`, then `v`, which is 27 plus the number |

So take 65 bytes apart yourself, and give the 64 bytes and the number to `recover_public_key`. A transaction of Ethereum has other values for `v`, which [EIP-155](https://eips.ethereum.org/EIPS/eip-155) defines. This library does not compute them.

The number is the parity of the coordinate `y` of the nonce point, plus 2 when its coordinate `x` is at or above the order of the curve. It belongs to the low `s`. A signer gives 2 or 3 with a chance of about 2^-128, and Ethereum accepts only 0 and 1.

#### What recovery refuses

The function `recover_public_key` gives nothing in each of these cases, and it never traps:

- **The number is above 3.** Subtract 27 from a `v` of 27 or 28 first.
- **The number `r` or `s` is zero, or not below the order of the curve.**
- **The number `s` is high,** as in `verify`. The function `ecrecover` of Ethereum accepts a high one. To get its result, replace `s` with the order minus `s`, and change the lowest bit of the recovery number.
- **No point has this `r` as its coordinate `x`.** For the numbers 2 and 3, that is `r` plus the order, which must also be below the prime of the curve.
- **The public key would be the neutral point.**
- **The digest does not have 32 bytes, or the signature does not have 64.**

### Make an Ethereum address

An address of Ethereum is the last 20 bytes of the Keccak-256 of both coordinates, without the `4` in front of the [uncompressed form](#the-forms-of-a-public-key). This example calls [noble_blood.hashes](hashes.md), so it needs a `Dep` for that package too:

```rust
pub fn ethereum_address(
    public_key: [u8],
) -> Option<[u8; 20]>
    needs { noble_blood.core.Crypto }
{
    let point = noble_blood.curves
        .secp256k1_uncompressed_public_key(
            public_key,
        )
    let .Some(uncompressed) = point else {
        return .None
    }

    let digest = noble_blood.core.hash<
        noble_blood.hashes.Keccak256
    >(uncompressed[1..65])

    let address = [0u8; 20]
    let _ = std.slice.copy_bytes(
        mut address,
        digest.view_of()[12..32],
    )
    .Some(address)
}
```

In text, some letters of an address are capital ones as a checksum, which [EIP-55](https://eips.ethereum.org/EIPS/eip-55) defines. This example does not make it, and neither does the library.

## Schnorr over secp256k1

The type `noble_blood.curves.Secp256k1Schnorr` has the Schnorr signatures of [BIP 340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki), which Bitcoin uses for Taproot. It signs a message of any length as it is, so you do not hash it first.

```rust
pub fn sign_note(
    key: noble_blood.core.SecretKey<
        noble_blood.curves.Secp256k1Schnorr
    >,
    note: [u8],
) -> Vec<u8>
    needs {
        noble_blood.core.Crypto,
        std.sys.Random,
    }
    fails {
        noble_blood.core.Error,
        std.os.Errno,
    }
{
    let randomness = std.sys.Random.bytes(32)?

    noble_blood.core.sign_with_randomness(
        key,
        note,
        randomness.view_of(),
    )?
}
```

| Format | Bytes |
| --- | --- |
| Secret key | 32, a number from 1 to the order of the curve minus 1, with the highest byte first. Any other number fails with `InvalidSecretKey`. |
| Public key | 32, only the coordinate `x`. It stands for the point with the even `y`. |
| Signature | 64, the coordinate `x` of the nonce point, which is `r`, and then the number `s`, each with the highest byte first |
| Extra randomness | 32, the "auxiliary random data" of BIP 340 |

The public key is not the one of ECDSA, which has one byte more in front. A secret key and the order minus that key have the same public key here.

The function `sign` uses 32 zero bytes as the extra randomness, which BIP 340 allows. So the same input always gives the same signature. BIP 340 recommends fresh randomness when you have it, so prefer `sign_with_randomness`. A bad source of randomness there does not make the signature weaker than one of `sign`.

Both functions check the new signature before they give it to you. When the check fails, the computer made an error, and they fail with `SigningFailed`, because a wrong signature can give the secret key away. The check makes the public key and the nonce again from your secret key, message, and randomness, and then does what `verify` does.

| Wrong bit in memory | Result |
| --- | --- |
| In the nonce, in `r`, or in `s`, while it signs | `SigningFailed` |
| In the secret key, the message, or the randomness, after the first read | `SigningFailed` when it changes the signature |
| In the secret key, the message, or the randomness, before the first read | A valid signature for the changed input. It does not give the key away. |
| In the signature, after the check read it | You get the wrong signature. It does not give the key away. |

The check finds one error, not every combination of two. To find a secret key that changed before, call `verify` with a public key that you stored.

Use one secret key for one purpose. When the same key signs messages of different kinds, put a fixed prefix for each kind in front, or a signature for one can count for another.

### What verify refuses

BIP 340 says for every input whether it is valid, and `verify` follows it. It gives false in each of these cases:

- **The public key is not on the curve.** No point has this `x`.
- **The public key is not below the prime of the curve.**
- **The number `r` is not below the prime of the curve.**
- **The number `s` is not below the order of the curve.**
- **The computed nonce point has an odd `y`.** So nobody can change `s` into another valid one.
- **The computed nonce point is the neutral point.**
- **The computed nonce point has another `x` than `r`.** This covers an `r` that is on no point of the curve.
- **The length is wrong.** A public key with 33 or 65 bytes is refused.

A later version refuses and accepts the same. The tests hold it to that with every test vector of BIP 340.

## Key agreement

Two sides with a key pair each get the same shared secret. Each one needs only its own secret key and the public key of the other one.

| Type | Secret key | Public key | Specification |
| --- | --- | --- | --- |
| `noble_blood.curves.X25519` | 32 bytes | 32 bytes | [RFC 7748](https://www.rfc-editor.org/rfc/rfc7748) |
| `noble_blood.curves.P256Ecdh` | 32 bytes | 33 bytes, compressed | [SEC 1](https://www.secg.org/sec1-v2.pdf), section 3.3.1 |
| `noble_blood.curves.Secp256k1Ecdh` | 32 bytes | 33 bytes, compressed | [SEC 1](https://www.secg.org/sec1-v2.pdf), section 3.3.1 |

The shared secret has 32 bytes. Over P-256 and secp256k1 it is the coordinate `x` of the common point, without a hash. Some libraries hash it, such as libsecp256k1, and then the results differ.

Use `X25519` when you are free to choose. The other two are for protocols that ask for them. None of the three holds against a large quantum computer. For that, see [Post-quantum](post-quantum.md).

### Derive a key from the shared secret

**The shared secret is not a key.** Its bits are not evenly random, and the same two key pairs always give the same one. Always give it to [hkdf](hashes.md#hkdf) first, and use the result as the key:

```rust
pub fn session_cipher(
    key: noble_blood.core.SecretKey<
        noble_blood.curves.X25519
    >,
    their_public_key: [u8],
    sender: [u8],
    receiver: [u8],
) -> noble_blood.core.SecretKey<
    noble_blood.ciphers.XChaCha20Poly1305
>
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    let secret = noble_blood.core.agree(
        key,
        their_public_key,
    )?
    defer secret.wipe()

    let label: [u8] =
        "my app, session, version 1"
    let info = label.to_vec()
    for byte in sender { info.push(byte) }
    for byte in receiver { info.push(byte) }

    let bytes = noble_blood.hashes.hkdf<
        noble_blood.hashes.Sha256
    >(
        [],
        secret.expose_bytes(),
        info.view_of(),
        32,
    )?

    noble_blood.core.SecretKey.from_mut<
        noble_blood.ciphers.XChaCha20Poly1305
    >(mut bytes.view_of_mut())?
}
```

Here `sender` and `receiver` are the public keys of the two sides, and both sides pass them in the same order. They belong into `info`, because more than one public key can give the same shared secret.

Nothing here proves who made a public key. Somebody between the two sides can replace both, and read everything. So get the public key over a way that you trust, or check a signature over it. Make a new key pair for each session, so that a key that leaks later does not open an old session.

### What agree refuses

The function `agree` fails with `WrongLength` for another length, and with `InvalidPublicKey` in each of these cases:

- **X25519: the public key gives zero for every secret key.** These are the few points of small order, and no honest side sends one. RFC 7748 leaves this check to the caller, so another library can give 32 zero bytes. Every other 32 bytes are accepted, as the RFC says, also a number that is not below `2^255 - 19`.
- **ECDH: the public key is not in the compressed form, not below the prime, or not on the curve.** Without this check, a chosen wrong point can tell an attacker a part of the secret key.
- **ECDH: the common point is the neutral point.** No valid secret key gives it.

Over P-256, a shared secret of 32 zero bytes is valid, because a point with `x = 0` exists. Nobody meets it by chance.

A new shared secret is not checked, as a new signature is. When the computer makes an error, the two sides have different keys, and the first message does not decrypt.

## The forms of a public key

Over P-256, P-384, and secp256k1, every function here takes and gives a public key in the compressed form of SEC 1. It has 33 bytes, or 49 over P-384: `2` for an even `y` or `3` for an odd one, then the coordinate `x`. The uncompressed form has 65, or 97 over P-384: `4`, then `x` and `y`. WebAuthn, JWK, TLS, and Ethereum use both coordinates.

| Function | Takes | Gives |
| --- | --- | --- |
| `p256_compressed_public_key`, `secp256k1_compressed_public_key` | 65 bytes | 33 bytes, or nothing |
| `p256_uncompressed_public_key`, `secp256k1_uncompressed_public_key` | 33 bytes | 65 bytes, or nothing |
| `p384_compressed_public_key` | 97 bytes | 49 bytes, or nothing |
| `p384_uncompressed_public_key` | 49 bytes | 97 bytes, or nothing |

They are in `noble_blood.curves`. They give nothing for another length, for another first byte, for a coordinate that is not below the prime, and for a point that is not on the curve. So a result is always a valid public key.
