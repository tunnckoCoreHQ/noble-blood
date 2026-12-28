---
description: Ed25519, and ECDSA with public key recovery and Schnorr over secp256k1, their formats, and which signatures and keys they refuse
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

For each signature `(r, s)`, the pair `(r, -s)` fits the same message. So anybody could change a valid signature into another valid one. As in Bitcoin, only the low `s` counts here, and `sign` always gives that one.

The function `verify` gives false in each of these cases:

- **The number `s` is high.** It must be at most half of the order of the curve. Other libraries may give a high one: replace `s` with the order minus `s` first.
- **The number `r` or `s` is zero, or not below the order of the curve.**
- **The public key is not in the compressed form.** The first byte must be `2` or `3`, and the length 33. The form with 65 bytes is refused.
- **The coordinate `x` of the public key is not below the prime of the curve.** So a point has only one form.
- **The public key is not on the curve.** No point has this `x`.
- **The digest does not have 32 bytes,** for `Secp256k1EcdsaDigest`.

A later version refuses and accepts the same. The tests hold it to that with test vectors of [Wycheproof](https://github.com/C2SP/wycheproof) and [noble-secp256k1](https://github.com/paulmillr/noble-secp256k1). Wycheproof calls 72 signatures with a high `s` valid, because ECDSA itself allows them, and `verify` refuses them.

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
pub fn is_signed_by(public_key: [u8], digest: [u8], signature: [u8], recovery_number: u8) -> bool {
    match noble_blood.curves.Secp256k1EcdsaDigest.recover_public_key(digest, signature, recovery_number) {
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

The function `noble_blood.curves.secp256k1_uncompressed_public_key` takes a public key of 33 bytes and gives the uncompressed form of SEC 1. It has 65 bytes: `4`, then the coordinates `x` and `y`. It gives nothing for a public key that `verify` refuses.

An address of Ethereum is the last 20 bytes of the Keccak-256 of both coordinates, without the `4` in front. This example calls [noble_blood.hashes](hashes.md), so it needs a `Dep` for that package too:

```rust
pub fn ethereum_address(public_key: [u8]) -> Option<[u8; 20]> {
    let .Some(uncompressed) = noble_blood.curves.secp256k1_uncompressed_public_key(public_key) else { return .None }
    let digest = noble_blood.core.hash<noble_blood.hashes.Keccak256>(uncompressed[1..65])

    let address = [0u8; 20]
    let _ = std.slice.copy_bytes(mut address, digest.view_of()[12..32])
    .Some(address)
}
```

In text, some letters of an address are capital ones as a checksum, which [EIP-55](https://eips.ethereum.org/EIPS/eip-55) defines. This example does not make it, and neither does the library.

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
