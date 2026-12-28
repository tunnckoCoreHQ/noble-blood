---
description: Ed25519, its formats, and which signatures and keys it refuses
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
