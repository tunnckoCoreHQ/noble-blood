---
description: How to add noble-blood to a Blood project
---

# Install

You need Clang 16 or newer, and the version of [Blood](https://blood-lang.org) that [workspace.blood](https://github.com/tunnckoCoreHQ/noble-blood/blob/master/workspace.blood) names. There is no release yet, so a project depends on the branch `master`.

Add the package to `deps` in your `package.blood`:

```rust
Dep {
    name: "noble.core"
    source: .Git { url: "https://github.com/tunnckoCoreHQ/noble-blood.git", branch: "master", path: "pkg/core" }
    caps: []
}
```

A package with algorithms is another `Dep` beside it, because your code calls the functions of `noble.core`:

```rust
Dep {
    name: "noble.curves"
    source: .Git { url: "https://github.com/tunnckoCoreHQ/noble-blood.git", branch: "master", path: "pkg/curves" }
    caps: []
}
```

Then pin the exact commit in `package.lock`:

```sh
blood pkg lock
```

The empty `caps` say that the package gets no access to files, the network, randomness or anything else of the machine. Only a program that makes [new secret keys](interfaces.md#a-new-secret-key) needs `.Random`, and it needs it for itself.

## The packages

| Package | What it has |
| --- | --- |
| `noble.core` | The [interfaces](interfaces.md) `Hash` and `Signer`, `SecretKey`, `Error`, and `check_length`, which refuses bytes of the wrong length |
| `noble.curves` | Signatures over elliptic curves: [Ed25519](curves.md) |
| `noble.hashes` | [Hashes](hashes.md): SHA-2, SHA-3, and Keccak-256, and HMAC and HKDF over any of them |

A call that refuses its input fails with `noble.core.Error`:

```rust
pub fn read_key(bytes: [u8]) -> u64 fails { noble.core.Error } {
    noble.core.check_length(bytes, 32)?
    bytes.len()
}
```
