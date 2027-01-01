---
description: What runs with AWS-LC and what runs with pure Blood, how a program picks one of the two, and what that changes
search:
  keywords: [AWS-LC, awslc, OpenSSL, BoringSSL, FFI, allow_ffi, PureBlood, AwsLc, Crypto, provide, needs, WebAssembly, wasm]
---

# AWS-LC or pure Blood

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

An implementation is the code that runs an algorithm. There are two, and your program picks one of them one time, in `main`:

- **`noble_blood.awslc.AwsLc`** is the default choice. It runs all that it can with [AWS-LC](https://github.com/aws/aws-lc), the crypto library of Amazon Web Services, and the rest with the pure-Blood code.
- **`noble_blood.core.PureBlood`** runs everything but [RSA](#what-only-aws-lc-has) with pure Blood: the `std.crypto` of Blood, and our own code. It is for a target without AWS-LC, for a project that allows no C code, and for tests.

Both take the same input, give the same bytes, and refuse the same. Every [test vector](vectors.md) runs with both. There are two exceptions: RSA, and the signatures of [`sign_randomized`](curves.md#sign-many-tokens), which promises no bytes.

## Pick one

The line `provide` in `main` is for everything that runs inside of it and picks nothing itself:

```rust
pub fn code_for(
    key: [u8],
    message: [u8],
) -> Vec<u8>
    needs { noble_blood.core.Crypto }
{
    noble_blood.hashes.hmac<
        noble_blood.hashes.Sha256
    >(key, message)
}

pub fn main() needs { std.sys.Stdio } {
    provide { noble_blood.awslc.AwsLc } {
        let code = code_for("key", "message")
        let hex = std.text.to_hex(code)
        std.sys.Stdio.eprintln(hex)
    }
}
```

A function that calls this library says `needs { noble_blood.core.Crypto }`, and so does each function that calls it. Only `main` and the tests name an implementation. So the switch to pure Blood is this one line, and the `Dep` for `noble_blood.awslc` goes too:

```rust
provide { noble_blood.core.PureBlood } {
```

**Nothing picks for you in silence.** Without a `provide`, the code does not compile, and the error names `noble_blood.core.Crypto`. With `AwsLc` on a target that AWS-LC is not built for, the build stops and names `noble_blood.awslc`. A call never goes on with the other implementation after a failure.

One thing is not in your hands. Blood lets every function `provide` an implementation, so a package that you use can pick `PureBlood` for its own calls, and your `main` does not see it. The packages of noble-blood never do that. In a library of yours, only say `needs { noble_blood.core.Crypto }`, and leave the choice to the program.

## What runs on what

This is the table for `noble_blood.awslc.AwsLc`. With `noble_blood.core.PureBlood`, everything is pure Blood, and RSA is not there.

| Algorithm | AWS-LC | Pure Blood |
| --- | --- | --- |
| SHA-256, SHA-384, SHA-512 | All | |
| SHA3-224, SHA3-256, SHA3-384, SHA3-512 | All | |
| Keccak-256 | The hash | HMAC, HKDF, and PBKDF2 over it, which AWS-LC does not have |
| HMAC, HKDF, and PBKDF2 over SHA-2 and SHA-3 | All | |
| scrypt | All | |
| Argon2id, Argon2i, Argon2d | All, in the reference C code of Argon2 | |
| AES-128-GCM, AES-256-GCM | All | |
| ChaCha20-Poly1305, XChaCha20-Poly1305 | All | |
| Ed25519 | Public key, `sign`, `verify` | A second `verify`, for the keys that AWS-LC takes and we refuse |
| ECDSA over P-256 and P-384 | Public key, `verify`, `sign_randomized` | `sign`, because AWS-LC signs only with a random nonce |
| ECDSA over secp256k1 | Public key, `verify` | `sign` and `sign_randomized` |
| Recoverable signatures and public key recovery | | All |
| Schnorr over secp256k1 | | All |
| X25519, ECDH over P-256 and secp256k1 | All | |
| ML-KEM-512, ML-KEM-768, ML-KEM-1024 | All | |
| X-Wing | ML-KEM-768, X25519, and the hashes in it | The steps that put them together |
| ML-DSA-44, ML-DSA-65, ML-DSA-87 | Public key, `verify` | `sign`, because AWS-LC signs only with its own random bytes |
| SLH-DSA, with the hashes in it | | All |
| [RSA](rsa.md) | All, and there is no other code | |

These parts are pure Blood with both: the check of a new [secret key](interfaces.md#secret-keys), the wipes, and the functions that change the [form of a public key](curves.md#the-forms-of-a-public-key) or of [a signature with a high `s`](curves.md#a-signature-with-a-high-s). So are the functions `pure_hash` and `pure_hmac`, as their names say.

### Argon2 is not from AWS-LC

AWS-LC has no Argon2. The archive that Blood builds also has the [reference C code](https://github.com/P-H-C/phc-winner-argon2) of the authors of Argon2, and `noble_blood.awslc` runs that one. It is a separate library with its own license.

### What only AWS-LC has

RSA has no pure-Blood code. Code that keeps an RSA key secret is long and easy to get wrong, and AWS-LC has it. So with `PureBlood`, a call of [noble_blood.rsa](rsa.md) fails with `Unsupported`. It never runs other code, and never says that a signature is valid or not.

The function `supports` says whether the picked implementation has an algorithm. Ask it at the start of your program, so that nobody finds out later:

```rust
pub fn can_read_rs256() -> bool
    needs { noble_blood.core.Crypto }
{
    noble_blood.core.supports(.RsaPkcs1Sha256)
}
```

For every other algorithm, it is true with both.

### Why ECDSA and ML-DSA sign in pure Blood

A signature of `sign` is the same each time, because its nonce comes from the secret key and the message, as RFC 6979 says. AWS-LC draws a random nonce. It has one function that takes a nonce, and its own documentation says that it is for tests only and may leak the secret key. So the signer stays ours, with its [check of each new signature](curves.md#ecdsa-over-secp256k1).

The function [`sign_randomized`](curves.md#sign-many-tokens) does not promise the same signature. So over P-256 and P-384, AWS-LC runs it, and it is much faster.

ML-DSA is the same case. FIPS 204 allows a signature without random bytes, but every documented function of AWS-LC draws 32 of them. The library also has a function that takes these bytes, without a header, so nothing promises how it behaves. We do not call it. Our signer makes [each signature twice](post-quantum.md#when-the-computer-makes-an-error).

## Where AWS-LC runs

Blood downloads the library when you build, and checks it against the checksum in `noble_blood.awslc`. It is linked into your program, so the machine that runs it needs nothing. There is a build for each of these targets:

- Linux on x86-64 and on ARM64, with glibc
- macOS on ARM64 and on x86-64
- Windows on x86-64
- iOS on ARM64, with its simulator on ARM64, and Android on ARM64

CI tests on Linux with x86-64 only. All other targets, such as WebAssembly and Linux with musl, need `PureBlood`.

Blood refuses the C code of a fetched package when Clang comes from Nix, because its headers are in other folders. The dev shell of this repo has one that can: `nix develop github:tunnckoCoreHQ/noble-blood`.

## What it means for a review

- **It is C code in your program.** The line `allow_ffi: true` in your `package.blood` allows it. Blood cannot limit what C code does. `PureBlood` needs no such line.
- **It draws random bytes for RSA and `sign_randomized`,** from the operating system: the salt of `Pss`, numbers that hide a secret RSA key while it signs or is checked, and the nonce of ECDSA. For all else, your program gives the random bytes.
- **AWS-LC is not a certified module here.** The build is not the one with the FIPS validation.
- **Nobody audited the calls.** AWS-LC is used in large services, but the code between it and your program is ours.
- **It reads one variable of the environment,** `OPENSSL_ia32cap` on x86-64 or `OPENSSL_armcap` on ARM, which can turn off instructions of the processor.
