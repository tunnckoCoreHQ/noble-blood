# noble-blood

A crypto library for [Blood](https://blood-lang.org): hashes, signatures, encryption, key derivation, and post-quantum key exchange.

[![license](https://badgen.net/github/license/tunnckoCoreHQ/noble-blood)](LICENSE) [![depot ci](https://badgen.net/github/checks/tunnckoCoreHQ/noble-blood/master?label=depot%20ci&icon=https://depot.dev/favicon-dark/favicon.svg)](https://github.com/tunnckoCoreHQ/noble-blood/commits/master)

> [!WARNING]
> **Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC. Inspired by the noble libraries, not affiliated with Paul Miller.

**Thank you, [Depot CI](https://depot.dev/products/ci), for powering our builds and publishing.**

[Site](https://noble-blood.wgw.lol) - [Docs](https://noble-blood.wgw.lol/docs) - [Glossary](docs/reference/glossary.md) - [Knowledge base](lat.md/lat.md)

## What is there

Underneath runs [AWS-LC](docs/guide/implementations.md), the crypto library of Amazon Web Services, for all that it has, and pure Blood for the rest. Your program says so in one line, and another line switches everything but RSA to pure Blood:

```rust
pub fn main() {
    provide { noble_blood.awslc.AwsLc } {
        // Everything in here runs with AWS-LC.
        // The other line provides
        // `noble_blood.core.PureBlood`.
    }
}
```

There are seven packages:

- `noble_blood.core` has the interfaces for hashes, signatures, ciphers, key agreement, and key encapsulation, the secret key, and the errors that the other packages share.
- `noble_blood.awslc` runs the algorithms of the other packages with AWS-LC.
- `noble_blood.ciphers` has ciphers that encrypt and authenticate: AES-128-GCM, AES-256-GCM, ChaCha20-Poly1305, and XChaCha20-Poly1305.
- `noble_blood.curves` has signatures over elliptic curves: Ed25519, ECDSA over P-256 and P-384, and ECDSA with public key recovery and Schnorr over secp256k1. It also has key agreement: X25519, and ECDH over P-256 and secp256k1.
- `noble_blood.hashes` has SHA-2, SHA-3, and Keccak-256, with HMAC and HKDF over any hash. It also has password hashes: Argon2id, scrypt, and PBKDF2.
- `noble_blood.pq` has post-quantum key encapsulation: ML-KEM-512, ML-KEM-768, ML-KEM-1024, and X-Wing, and post-quantum signatures: ML-DSA-44, ML-DSA-65, and ML-DSA-87, and SLH-DSA in its twelve parameter sets.
- `noble_blood.rsa` has RSA signatures with PKCS#1 v1.5 and PSS, as in JWT. They run with AWS-LC only.

These pages say how to use them:

- [Install](docs/guide/install.md): how to add noble-blood to a project
- [AWS-LC or pure Blood](docs/guide/implementations.md): what runs on what, and how to pick
- [Interfaces](docs/guide/interfaces.md): how to write code that works with any algorithm
- [Ciphers](docs/guide/ciphers.md): how to encrypt, and how to pick a nonce
- [Curves](docs/guide/curves.md): what the signatures accept and refuse, and how two sides agree on a secret
- [Post-quantum](docs/guide/post-quantum.md): how to send a secret to a public key, and how to sign
- [RSA](docs/guide/rsa.md): how to sign and verify as JWT does with RS256 and PS256, and which keys are refused
- [Hashes](docs/guide/hashes.md): how to use the hashes, HMAC, and HKDF
- [Passwords](docs/guide/passwords.md): how to hash and check passwords, and with which settings
- [Speed](docs/guide/speed.md): the numbers for each algorithm, and where noble-blood is slower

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

## Speed

One core of an AMD Ryzen 5 5625U, a laptop processor. The name noble JS means the noble libraries of Paul Miller in the [table above](#test-vectors), written in JavaScript. They run in Node, and noble-blood is native code. The factor says how many times as fast as noble JS each call is: at 38x, noble-blood is 38 times as fast, and below 1x it is slower. Every factor is rounded down.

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
