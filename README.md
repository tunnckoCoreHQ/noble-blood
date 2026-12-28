# noble-blood [![license](https://badgen.net/github/license/tunnckoCoreHQ/noble-blood)](LICENSE)

Inspired by the noble libraries. Not affiliated with Paul Miller, and not audited.

[![depot ci](https://badgen.net/github/checks/tunnckoCoreHQ/noble-blood/master?label=depot%20ci&icon=https://depot.dev/favicon-dark/favicon.svg)](https://github.com/tunnckoCoreHQ/noble-blood/commits/master)

> [!WARNING]
> **Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library.

**One crypto API for [Blood](https://blood-lang.org).** You write against the types of noble-blood. Underneath runs the native `std.crypto` of Blood, another package, or our own code. When Blood ships something native, we swap it in, and your code does not change.

**Thank you, [Depot CI](https://depot.dev/products/ci), for powering our builds and publishing.**

[Site](https://noble-blood.wgw.lol) - [Docs](https://noble-blood.wgw.lol/docs) - [Glossary](docs/reference/glossary.md) - [Knowledge base](lat.md/lat.md)

## What is there

There is no release yet. These packages are on `master`:

- `noble_blood.core` has the interfaces for hashes and signatures, the secret key, and the errors that the other packages share.
- `noble_blood.curves` has signatures over elliptic curves: Ed25519.
- `noble_blood.hashes` has SHA-2, SHA-3, and Keccak-256, with HMAC and HKDF over any hash.

The page [Install](docs/guide/install.md) says how to add it to a project, [Interfaces](docs/guide/interfaces.md) how to use it, [Curves](docs/guide/curves.md) what the signatures accept and refuse, and [Hashes](docs/guide/hashes.md) how to use HMAC and HKDF.

## Work on it

[Nix](https://nixos.org) gives you Blood and Clang in the versions of this repo:

```sh
nix develop
blood check
blood lint
blood test
```

Without Nix, install Clang 16 or newer and the version of Blood that [workspace.blood](workspace.blood) names. CI tests on Linux only.

## License

Apache-2.0. See [LICENSE](LICENSE), and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for blood-nix.
