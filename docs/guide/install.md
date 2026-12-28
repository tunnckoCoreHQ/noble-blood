---
title: Install
description: How to install the CLI, the library, and the nightly
---

# Install

The binary is `noble-blood`. It needs a stable Rust toolchain:

```sh
cargo install --locked noble-blood-cli
```

A program that links the library uses `noble-blood-core`:

```sh
cargo add noble-blood-core
```

## Without Rust

Each [release](https://github.com/tunnckoCoreHQ/noble-blood/releases) has the binary for Linux on `x86_64` and `aarch64`:

```sh
curl -fsSL "https://github.com/tunnckoCoreHQ/noble-blood/releases/latest/download/noble-blood-$(uname -m)-unknown-linux-gnu.tar.gz" \
  | tar -xz -C ~/.local/bin noble-blood
```

## Nightly

The [nightly](https://github.com/tunnckoCoreHQ/noble-blood/releases/tag/nightly) is the build of the last change on `master`. Cargo takes a nightly only by its exact version, and the notes of the release give the command.
