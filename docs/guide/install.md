---
description: How to add noble-blood to a Blood project
---

# Install

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

You need Clang 16 or newer, and the version of [Blood](https://blood-lang.org) that [workspace.blood](https://github.com/tunnckoCoreHQ/noble-blood/blob/master/workspace.blood) names.

Add `noble_blood.core` to `deps` in your `package.blood`. The tag names the release:

```rust
Dep {
    name: "noble_blood.core"
    source: .Git { url: "https://github.com/tunnckoCoreHQ/noble-blood.git", tag: "v0.4.1", path: "pkg/core" }
    caps: []
}
```

A package with algorithms is another `Dep` beside it, because your code calls the functions of `noble_blood.core`:

```rust
Dep {
    name: "noble_blood.curves"
    source: .Git { url: "https://github.com/tunnckoCoreHQ/noble-blood.git", tag: "v0.4.1", path: "pkg/curves" }
    caps: []
}
```

The package `noble_blood.awslc` runs the algorithms with [AWS-LC](implementations.md), the crypto library of Amazon Web Services. It has C code, so its `Dep` allows that:

```rust
Dep {
    name: "noble_blood.awslc"
    source: .Git { url: "https://github.com/tunnckoCoreHQ/noble-blood.git", tag: "v0.4.1", path: "pkg/awslc" }
    caps: []
    allow_ffi: true
}
```

The packages `noble_blood.curves` and `noble_blood.pq` use `noble_blood.hashes`. Blood fetches that one by itself, from the same commit, so you add a `Dep` for it only when your own code calls it. You need no `Grant` for any of them.

Then pin the exact commit in `package.lock`:

```sh
blood pkg lock
```

The empty `caps` say that a package gets no access to files, the network, randomness or anything else of the machine. Only a program that draws random bytes needs `.Random`, such as for a [new secret key](interfaces.md#a-new-secret-key) or a [nonce](ciphers.md#the-nonce), and it needs it for itself.

## Pick AWS-LC in main

One line in `main` says what runs the algorithms, for the whole program. A function that calls this library says that it `needs` the choice:

```rust
pub fn digest_of(data: [u8]) -> Vec<u8> needs { noble_blood.core.Crypto } {
    noble_blood.core.hash<noble_blood.hashes.Sha256>(data)
}

pub fn main() needs { std.sys.Stdio } {
    provide { noble_blood.awslc.AwsLc } {
        std.sys.Stdio.eprintln(std.text.to_hex(digest_of("noble blood")))
    }
}
```

For WebAssembly, for a project without C code, and for tests, write `provide { noble_blood.core.PureBlood }` and leave out the `Dep` for `noble_blood.awslc`. The page [AWS-LC or pure Blood](implementations.md) says what runs on what, and which targets AWS-LC has.

## Try the nightly

Each merge to `master` replaces the [nightly prerelease](https://github.com/tunnckoCoreHQ/noble-blood/releases/tag/nightly) and moves the tag `nightly` to the newest commit. Its page lists what changed. To try it, name this tag in place of the one of the release:

```rust
Dep {
    name: "noble_blood.core"
    source: .Git { url: "https://github.com/tunnckoCoreHQ/noble-blood.git", tag: "nightly", path: "pkg/core" }
    caps: []
}
```

Your `package.lock` keeps the commit that it has when the tag moves, and `blood pkg update` takes the new one. But a machine that does not have the packages yet, such as a CI runner, then refuses the old lock. There, `blood pkg lock` moves it to the new commit.

So a moving tag is only for trying something out. A project that you keep needs the `Dep` from the start of this page, or `rev` with the full SHA of a commit.

## The packages

| Package | What it has |
| --- | --- |
| `noble_blood.core` | The [interfaces](interfaces.md) `Hash`, `Keyed`, `Signer`, `Aead`, `KeyAgreement`, and `Kem`, `SecretKey`, `SharedSecret`, `Error`, `check_length`, which refuses bytes of the wrong length, and [Crypto and PureBlood](implementations.md) |
| `noble_blood.awslc` | [AWS-LC](implementations.md) for the algorithms of the other packages |
| `noble_blood.ciphers` | [Ciphers](ciphers.md) that encrypt and authenticate: AES-128-GCM, AES-256-GCM, ChaCha20-Poly1305, and XChaCha20-Poly1305 |
| `noble_blood.curves` | Signatures over elliptic curves: [Ed25519](curves.md#ed25519), [ECDSA over P-256](curves.md#ecdsa-over-p-256), [ECDSA over secp256k1](curves.md#ecdsa-over-secp256k1) with [public key recovery](curves.md#recover-the-public-key), and [Schnorr over secp256k1](curves.md#schnorr-over-secp256k1). [Key agreement](curves.md#key-agreement): X25519, and ECDH over P-256 and secp256k1 |
| `noble_blood.hashes` | [Hashes](hashes.md): SHA-2, SHA-3, and Keccak-256, and HMAC and HKDF over any of them |
| `noble_blood.pq` | [Post-quantum](post-quantum.md) key encapsulation: ML-KEM-512, ML-KEM-768, ML-KEM-1024, and X-Wing, and post-quantum signatures: ML-DSA-44, ML-DSA-65, and ML-DSA-87, and [SLH-DSA](post-quantum.md#signatures) in its twelve parameter sets |

A call that refuses its input fails with `noble_blood.core.Error`:

```rust
pub fn read_key(bytes: [u8]) -> u64 fails { noble_blood.core.Error } {
    noble_blood.core.check_length(bytes, 32)?
    bytes.len()
}
```
