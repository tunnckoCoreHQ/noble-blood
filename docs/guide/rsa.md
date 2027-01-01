---
description: RSA signatures with PKCS#1 v1.5 and PSS, as in JWT with RS256 and PS256, how to read a key from a JWK or PKCS#8, and which keys are refused
search:
  keywords: [RSA, RS256, RS384, RS512, PS256, PS384, PS512, RSASSA, PKCS1, PSS, PKCS8, JWT, JWK, JWKS, OpenID Connect, ROCA]
---

# RSA

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

The package `noble_blood.rsa` signs and verifies with RSA, as [RFC 8017](https://www.rfc-editor.org/rfc/rfc8017) says. Use it for a token or a protocol that asks for RSA. For a new design, take [Ed25519](curves.md#ed25519): its keys and signatures are smaller, and it signs faster.

**It runs with AWS-LC only.** With `PureBlood`, each call that needs RSA fails with `Unsupported`. The page [AWS-LC or pure Blood](implementations.md#what-only-aws-lc-has) says how to ask first. The package itself has no C code.

## Verify a token

A public key comes from its two numbers `n` and `e`, big-endian. In a JWK, they are in base64url:

```rust
pub fn is_from_issuer(
    n: [u8],
    e: [u8],
    signed: [u8],
    signature: [u8],
) -> bool
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    let key = noble_blood.rsa.PublicKey
        .from_numbers(n, e)?

    key.verify(
        .Pkcs1,
        .Sha256,
        signed,
        signature,
    )?
}
```

This is `RS256` of JWT, where `signed` is the header, a dot, and the payload. The caller picks the padding and the hash, so take them from what you know about the key and never from the token alone.

| JWT | Padding | Hash |
| --- | --- | --- |
| `RS256`, `RS384`, `RS512` | `.Pkcs1` | `.Sha256`, `.Sha384`, `.Sha512` |
| `PS256`, `PS384`, `PS512` | `.Pss` | `.Sha256`, `.Sha384`, `.Sha512` |

`Pkcs1` is RSASSA-PKCS1-v1_5. `Pss` is RSASSA-PSS with a salt as long as the hash, and with MGF1 over the same hash. A signature with another salt length is false. There is no SHA-1 and no encryption.

`verify` gives false for a wrong signature and for one of a wrong length. It fails only with `Unsupported`.

## Sign

A secret key comes from PKCS#8, or from the eight numbers of a JWK:

```rust
pub fn sign_token(
    mut pkcs8: [u8],
    signed: [u8],
) -> Vec<u8>
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    let key = noble_blood.rsa.SecretKey
        .from_pkcs8_mut(mut pkcs8)?
    defer key.wipe()

    key.sign(.Pss, .Sha256, signed)?
}
```

| Function | What it does |
| --- | --- |
| `SecretKey.from_pkcs8_mut(mut der)` | Reads PKCS#8 as DER, without a password. A PEM file has the same bytes in base64. |
| `SecretKey.from_numbers_mut(n, e, mut d, mut p, mut q, mut dp, mut dq, mut qi)` | Reads the numbers of a JWK. All of them have to be there. |
| `key.public_key()` | The `PublicKey`, whose `modulus()` and `exponent()` give `n` and `e` |
| `key.sign(padding, hash, message)` | The signature, as long as `n` |

- **Read a key one time, and keep it.** The check of the primes is slow. On a laptop, it takes 0.07 seconds for 2048 bits and 0.5 seconds for 4096, and a signature takes 0.8 and 4.2 milliseconds.
- **It must end in `wipe()`** on every path, or the code does not compile. The two functions that read a key leave zeros in the secret bytes that you gave them, also when they refuse the key.
- **AWS-LC checks each new signature** with the public key before you get it. A wrong one can give the secret key away. The error is then `SigningFailed`.
- **A signature with `Pss` is another one each time.** AWS-LC draws the salt itself, from the random numbers of the operating system. So this is the one place where the library draws random bytes, and you do not give a source. One with `Pkcs1` is always the same.

This library makes no RSA keys. Make one with another tool, such as `openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072`.

## The keys that are refused

A public key that is refused fails with `InvalidPublicKey`, and a secret key with `InvalidSecretKey`:

- **The size:** `n` has 2048 to 8192 bits. When keys come from others, a limit of your own, such as 4096, keeps each `verify` short.
- **The exponent:** `e` is odd, and from 65537 to 2^33 - 1. So an old key with an exponent of 3 is refused.
- **An even `n`.**
- **A key from the broken generator of [CVE-2017-15361](https://nvd.nist.gov/vuln/detail/CVE-2017-15361),** which is known as ROCA. Anybody can compute its secret key. One of about 2^28 other keys has the same mark and is refused too.

For a secret key, these are refused too:

- **Numbers that do not fit together,** or bytes after the end of the PKCS#8.
- **A prime that is none.**
- **Primes that are close together,** in their first 100 bits, as FIPS 186-5 says. Anybody can find such primes from `n`.
- **Primes that differ by more than 16 bits in size,** and a key with more than two primes.

Zeros in front of a number change nothing.
