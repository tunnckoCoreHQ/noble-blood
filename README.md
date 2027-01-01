# noble-blood

A crypto library for [Blood](https://blood-lang.org): hashes, curves, signatures, encryption, key derivation, and post-quantum key exchange.

[![license](https://badgen.net/github/license/tunnckoCoreHQ/noble-blood)](LICENSE) [![depot ci](https://badgen.net/github/checks/tunnckoCoreHQ/noble-blood/master?label=depot%20ci&icon=https://depot.dev/favicon-dark/favicon.svg)](https://github.com/tunnckoCoreHQ/noble-blood/commits/master) [![blood](https://badgen.net/badge/blood/0.0.30/red)](https://github.com/anomalyco/blood/releases/tag/v0.0.30)

> [!WARNING]
> **Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography, this library, or its calls of AWS-LC. Inspired by the noble libraries, not affiliated with Paul Miller.

**Thank you, [Depot CI](https://depot.dev/products/ci), for powering our builds and publishing.**

[Site](https://noble-blood.wgw.lol) - [Docs](https://noble-blood.wgw.lol/docs) - [Glossary](docs/reference/glossary.md) - [Knowledge base](lat.md/lat.md)

## Highlights

- **A key that you forget to wipe does not compile.** The compiler wants `wipe()` for every secret key, on every path.
- **One line switches the engine.** `AwsLc` runs on [AWS-LC](https://github.com/aws/aws-lc), and `PureBlood` has no C code. Only RSA needs AWS-LC.
- **Up to 41x faster than noble JS,** on one core. The [table](#speed) also has the calls that are slower.
- **Post-quantum is in.** ML-KEM and X-Wing agree on a secret, and ML-DSA and SLH-DSA sign.
- **One API for all algorithms.** Change the type, and `sign`, `encrypt`, and `hash` stay the same.
- **Tested against others.** It passes more than 38,000 published [test vectors](#test-vectors), and agrees with the noble libraries on more than 167,000 random inputs.
- **Checked for leaks.** CI looks for secrets in the timing of each change, and in the memory that a call leaves behind.
- **Small.** A whole program in pure Blood that signs and verifies has [305 KB](docs/guide/speed.md#a-small-program).

## Install

You need Clang 16 or newer. Each package is one command. The [example](#example) below needs these three:

```sh
blood pkg add \
  github:tunnckoCoreHQ/noble-blood@v0.5.1 \
  --name=noble_blood.core \
  --path=pkg/core

blood pkg add \
  github:tunnckoCoreHQ/noble-blood@v0.5.1 \
  --name=noble_blood.pq \
  --path=pkg/pq

blood pkg add \
  github:tunnckoCoreHQ/noble-blood@v0.5.1 \
  --name=noble_blood.awslc \
  --path=pkg/awslc --allow-ffi
```

The page [Install](docs/guide/install.md) has the other packages, and the nightly version.

## Example

It makes a post-quantum key, signs a message, and verifies the signature. Make a project with `blood new demo`, add the three packages in its folder, and put this into `main.blood`:

```rust
namespace demo

fn sign_and_verify(message: [u8]) -> bool
    needs {
        noble_blood.core.Crypto,
        std.sys.Random,
    }
    fails { noble_blood.core.Error, std.os.Errno }
{
    let key = noble_blood.core.SecretKey.generate<
        noble_blood.pq.MlDsa65
    >({ n => std.sys.Random.bytes(n)? })?

    // Without this line, it does not compile.
    defer key.wipe()

    let public = noble_blood.core.public_key(key)
    let sig = noble_blood.core.sign(key, message)?

    noble_blood.core.verify<
        noble_blood.pq.MlDsa65
    >(public.view_of(), message, sig.view_of())
}

pub fn main()
    needs { std.sys.Stdio, std.sys.Random }
    fails { noble_blood.core.Error, std.os.Errno }
{
    // Or noble_blood.core.PureBlood
    provide { noble_blood.awslc.AwsLc } {
        let valid = sign_and_verify("hello")?
        std.sys.Stdio.eprintln("valid: $valid")
    }
}
```

Then `blood run` prints `valid: true`.

## The switch

`main` picks what runs the algorithms, in one line. The rest of your code stays the same:

```rust
provide { noble_blood.awslc.AwsLc } {
```

```rust
provide { noble_blood.core.PureBlood } {
```

With pure Blood, you also remove the `Dep` for `noble_blood.awslc`. The page [AWS-LC or pure Blood](docs/guide/implementations.md) says what runs on what.

## The packages

| Package | What it has |
| --- | --- |
| `noble_blood.core` | The functions and types that all packages share, and the secret key |
| `noble_blood.awslc` | AWS-LC for the algorithms of the other packages |
| [`noble_blood.hashes`](docs/guide/hashes.md) | SHA-2, SHA-3, Keccak-256, HMAC, and HKDF, and [for passwords](docs/guide/passwords.md) Argon2id, scrypt, and PBKDF2 |
| [`noble_blood.ciphers`](docs/guide/ciphers.md) | AES-GCM, ChaCha20-Poly1305, and XChaCha20-Poly1305 |
| [`noble_blood.curves`](docs/guide/curves.md) | Ed25519, X25519, ECDSA over P-256, P-384, and secp256k1 with public key recovery, ECDH over P-256 and secp256k1, and Schnorr |
| [`noble_blood.pq`](docs/guide/post-quantum.md) | ML-KEM, X-Wing, ML-DSA, and SLH-DSA |
| [`noble_blood.rsa`](docs/guide/rsa.md) | RSA signatures with PKCS#1 v1.5 and PSS, as in JWT, with AWS-LC only |

The page [Interfaces](docs/guide/interfaces.md) shows how to write code that works with any algorithm.

## Speed

One core of an AMD Ryzen 5 5625U, a laptop processor. The name noble JS means the noble libraries of Paul Miller in the [table below](#test-vectors), written in JavaScript. They run in Node, and noble-blood is native code. The factor says how many times as fast as noble JS each call is: at 38x, noble-blood is 38 times as fast, and below 1x it is slower. Every factor is rounded down.

| | AWS-LC | Speed | Pure Blood | Speed | noble JS |
| --- | ---: | ---: | ---: | ---: | ---: |
| AES-256-GCM, 1 MB | **38x** | 4,716 MB/s | **32x** | 4,024 MB/s | 123 MB/s |
| SHA-256, 1 MB | **9.7x** | 2,080 MB/s | **9.7x** | 2,087 MB/s | 214 MB/s |
| Ed25519, sign | **32x** | 67,787/s | **26x** | 56,339/s | 2,095/s |
| Ed25519, verify | **16x** | 15,365/s | **32x** | 30,140/s | 928/s |
| ECDSA over P-256, sign | **0.6x** | 1,668/s | **0.6x** | 1,674/s | 2,627/s |
| ECDSA over P-256, sign_randomized | **26x** | 68,107/s | **0.6x** | 1,671/s | 2,590/s |
| ML-KEM-768, encapsulate | **6.5x** | 86,548/s | **0.7x** | 9,496/s | 13,272/s |
| ML-DSA-65, sign | **0.4x** | 720/s | **0.4x** | 717/s | 1,510/s |

The page [Speed](docs/guide/speed.md) has all of them, how they are measured, and why some are slower. This command measures them on your machine:

```sh
nix develop -c bash bench/run.sh
```

## Test vectors

A test vector is an input with its published result. Our packages give the right result for each of these, with AWS-LC and with pure Blood. RSA runs with AWS-LC only, and pure Blood has to say so each time:

| Source | Algorithms | Vectors |
| --- | --- | ---: |
| [NIST CAVP](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program) | SHA-2, SHA-3, ECDSA, RSA, AES-GCM, HMAC, ECDH | 4,429 |
| [NIST ACVP](https://github.com/usnistgov/ACVP-Server) | SHA-2, SHA-3, AES-GCM, Ed25519, RSA, ECDSA, ML-KEM, ML-DSA, SLH-DSA, HMAC, HKDF, X25519 | 13,259 |
| [Wycheproof](https://github.com/C2SP/wycheproof) | AES-GCM, Ed25519, ECDSA, ECDH, X25519, RSA, ML-KEM, ML-DSA, HMAC, HKDF, PBKDF2, ChaCha20-Poly1305, XChaCha20-Poly1305 | 13,977 |
| [Keccak team](https://keccak.team/archives.html) | Keccak-256 | 321 |
| RFC [4231](https://www.rfc-editor.org/rfc/rfc4231), [5869](https://www.rfc-editor.org/rfc/rfc5869), [6979](https://www.rfc-editor.org/rfc/rfc6979), [7748](https://www.rfc-editor.org/rfc/rfc7748), [7914](https://www.rfc-editor.org/rfc/rfc7914), [8032](https://www.rfc-editor.org/rfc/rfc8032), [8439](https://www.rfc-editor.org/rfc/rfc8439), and [9106](https://www.rfc-editor.org/rfc/rfc9106) | ECDSA, X25519, HMAC, HKDF, PBKDF2, scrypt, Argon2, Ed25519, ChaCha20-Poly1305 | 57 |
| [XChaCha draft](https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-xchacha-03) | XChaCha20-Poly1305 | 1 |
| [BIP 340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki) | Schnorr | 19 |
| [ed25519-speccheck](https://github.com/novifinancial/ed25519-speccheck) | Ed25519 | 12 |
| [noble-secp256k1](https://github.com/paulmillr/noble-secp256k1) | ECDSA | 4,082 |
| [CCTV](https://github.com/C2SP/CCTV/tree/main/ML-KEM) | ML-KEM | 2,590 |
| [X-Wing draft](https://datatracker.ietf.org/doc/html/draft-connolly-cfrg-xwing-kem-11) | X-Wing | 3 |
| [noble-post-quantum](https://github.com/paulmillr/noble-post-quantum) | X-Wing | 10 |
| [Ethereum execution specs](https://github.com/ethereum/execution-specs) | Public key recovery | 39 |

They also give the same results as the noble libraries for random input:

| Library | Algorithms | Random inputs |
| --- | --- | ---: |
| [noble-curves 2.5.2](https://github.com/paulmillr/noble-curves) | Schnorr, ECDSA, ECDH, X25519, Public key recovery, Ed25519 | 54,000 |
| [noble-hashes 2.5.1](https://github.com/paulmillr/noble-hashes) | SHA-2, SHA-3, Keccak-256, HMAC, HKDF, PBKDF2, scrypt, Argon2 | 78,200 |
| [noble-ciphers 2.5.0](https://github.com/paulmillr/noble-ciphers) | AES-GCM, ChaCha20-Poly1305, XChaCha20-Poly1305 | 24,000 |
| [noble-post-quantum 0.8.1](https://github.com/paulmillr/noble-post-quantum) | SLH-DSA, ML-DSA, ML-KEM, X-Wing | 10,866 |

This command downloads all of it, runs it, and fails when one result or one of these counts is wrong:

```sh
nix develop -c bash tools/vectors.sh
```

CI also checks each change for timing leaks with Valgrind, and searches the memory for secrets that a call leaves behind. The page [Test vectors](docs/guide/vectors.md) says what is left out and why. Right results are no audit.

## Work on it

[Nix](https://nixos.org) gives you Blood and Clang in the versions of this repo:

```sh
nix develop
blood check
blood lint

# The tests with pure Blood, and then with AWS-LC
blood test
bash tools/test-awslc.sh
```

Without Nix, install Clang 16 or newer and the version of Blood that [workspace.blood](workspace.blood) names. CI tests on Linux only.

## License

Apache-2.0. See [LICENSE](LICENSE), and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for AWS-LC, Argon2, blood-nix, blood-pq, and the test vectors.
