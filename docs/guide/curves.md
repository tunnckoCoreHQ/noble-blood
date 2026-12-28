---
description: Ed25519, and ECDSA and Schnorr over secp256k1, their formats, and which signatures and keys they refuse
---

# Curves

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library.

The package `noble_blood.curves` has signatures over elliptic curves. Each algorithm is a type for the functions of [noble_blood.core](interfaces.md#signatures).

## Ed25519

The type `noble_blood.curves.Ed25519` is Ed25519 of [RFC 8032](https://www.rfc-editor.org/rfc/rfc8032). It is not Ed25519ctx or Ed25519ph.

```rust
pub fn sign_and_verify(message: [u8]) -> bool needs { std.sys.Random } fails { noble_blood.core.Error, std.os.Errno } {
    let key = noble_blood.core.SecretKey.generate<noble_blood.curves.Ed25519>({ n => std.sys.Random.bytes(n)? })?
    defer key.wipe()

    let public = noble_blood.core.public_key(key)
    let signature = noble_blood.core.sign(key, message)?
    noble_blood.core.verify<noble_blood.curves.Ed25519>(public.view_of(), message, signature.view_of())
}
```

| Format | Bytes |
| --- | --- |
| Secret key | 32, the "private key" of the RFC. Every value is allowed. Some libraries store 64 bytes, with the public key after it: take the first 32. |
| Public key | 32 |
| Signature | 64, the point `R` and then the number `S` |

It takes no extra randomness, so `sign_with_randomness` fails with `WrongLength` for any.

The function `sign` does not check the new signature. The native code of Blood makes it, and that has no check either. When the computer makes an error, you can get a wrong signature. Together with the correct one of the same message, it can give the secret key away. You can call `verify` before you give a signature out, but that does not find every error.

### What verify refuses

Libraries for Ed25519 agree on normal signatures and differ on odd ones. The function `verify` is strict. It gives false in each of these cases:

- **The number `S` is too large.** It must be below the order `L` of the group. Else anybody could change a valid signature into another valid one.
- **The public key has a small order.** With such a key, one signature can be valid for many messages.
- **The public key has a mixed order.** It is a normal point plus one of small order. A verifier with another equation can disagree about it.
- **The public key or `R` is not canonical.** The coordinate `y` must be below `2^255 - 19`, and the sign of `x = 0` must be 0. So a point has only one form.
- **The public key or `R` is not on the curve.**
- **The signature fits only the cofactored equation.** The RFC allows a check that multiplies both sides by 8. Here `S * B = R + k * A` must hold as it is, so an `R` with a part of small order is refused.

One odd signature is valid: `R` can be the neutral point when the equation holds. Only the owner of the secret key can make it.

A later version refuses and accepts the same. The tests hold it to that with every test vector of [Wycheproof](https://github.com/C2SP/wycheproof) and [ed25519-speccheck](https://github.com/novifinancial/ed25519-speccheck). Wycheproof calls 29 of its 210 vectors "acceptable", because the RFC leaves the choice open. All 29 have a public key of small or mixed order, and `verify` refuses them.

## ECDSA over secp256k1

ECDSA of [SEC 1](https://www.secg.org/sec1-v2.pdf) over the curve secp256k1, which Bitcoin and Ethereum use. It has two types, and they differ only in what they sign:

| Type | Message |
| --- | --- |
| `noble_blood.curves.Secp256k1Ecdsa` | Any bytes. It signs their SHA-256. |
| `noble_blood.curves.Secp256k1EcdsaDigest` | A digest of 32 bytes that you made, with any hash. `sign` fails with `WrongLength` for another length, and `verify` is false. |

```rust
pub fn sign_transfer(key: noble_blood.core.SecretKey<noble_blood.curves.Secp256k1Ecdsa>, transfer: [u8]) -> Vec<u8> needs { std.sys.Random } fails { noble_blood.core.Error, std.os.Errno } {
    let randomness = std.sys.Random.bytes(32)?
    noble_blood.core.sign_with_randomness(key, transfer, randomness.view_of())?
}
```

| Format | Bytes |
| --- | --- |
| Secret key | 32, a number from 1 to the order of the curve minus 1, with the highest byte first. Any other number fails with `InvalidSecretKey`. |
| Public key | 33, the compressed form of SEC 1: `2` or `3`, then the coordinate `x` |
| Signature | 64, the number `r` and then the number `s`, each with the highest byte first. It is not DER. |
| Extra randomness | 32 |

The function `sign` takes the nonce from the secret key and the digest, as [RFC 6979](https://www.rfc-editor.org/rfc/rfc6979) says. So it needs no randomness, and the same input always gives the same signature. The function `sign_with_randomness` adds your 32 bytes to that, as section 3.6 of the RFC says. A bad source of randomness there does not make the signature weaker than one of `sign`.

Both functions check the new signature before they give it to you. When the check fails, the computer made an error, and they fail with `SigningFailed`, because a wrong signature can give the secret key away. The check makes the nonce, the public key, and the digest again, and then does what `verify` does. For `Secp256k1EcdsaDigest` it reads your digest again.

| Wrong bit in memory | Result |
| --- | --- |
| In the nonce, in `r`, or in `s`, while it signs | `SigningFailed` |
| In the secret key, the message, or the digest, while it signs | `SigningFailed` when it changes the signature |
| In the secret key, the message, or the digest, before it signs | A valid signature for the changed input. It does not give the key away. |
| In the signature, after the check | You get the wrong signature. It does not give the key away. |

The check finds one error, not every combination of two. To find a secret key that changed before, call `verify` with a public key that you stored.

A signature does not hide which digest it is for. With `Secp256k1EcdsaDigest`, always make the digest yourself. Anybody can invent a digest together with a signature that fits it.

### What verify refuses

For each signature `(r, s)`, the pair `(r, -s)` fits the same message. So anybody could change a valid signature into another valid one. As in Bitcoin, only the low `s` counts here, and `sign` always gives that one.

The function `verify` gives false in each of these cases:

- **The number `s` is high.** It must be at most half of the order of the curve. Other libraries may give a high one: replace `s` with the order minus `s` first.
- **The number `r` or `s` is zero, or not below the order of the curve.**
- **The public key is not in the compressed form.** The first byte must be `2` or `3`, and the length 33. The form with 65 bytes is refused.
- **The coordinate `x` of the public key is not below the prime of the curve.** So a point has only one form.
- **The public key is not on the curve.** No point has this `x`.
- **The digest does not have 32 bytes,** for `Secp256k1EcdsaDigest`.

A later version refuses and accepts the same. The tests hold it to that with test vectors of [Wycheproof](https://github.com/C2SP/wycheproof) and [noble-secp256k1](https://github.com/paulmillr/noble-secp256k1). Wycheproof calls 72 signatures with a high `s` valid, because ECDSA itself allows them, and `verify` refuses them.

## Schnorr over secp256k1

The type `noble_blood.curves.Secp256k1Schnorr` has the Schnorr signatures of [BIP 340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki), which Bitcoin uses for Taproot. It signs a message of any length as it is, so you do not hash it first.

```rust
pub fn sign_note(key: noble_blood.core.SecretKey<noble_blood.curves.Secp256k1Schnorr>, note: [u8]) -> Vec<u8> needs { std.sys.Random } fails { noble_blood.core.Error, std.os.Errno } {
    let randomness = std.sys.Random.bytes(32)?
    noble_blood.core.sign_with_randomness(key, note, randomness.view_of())?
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
