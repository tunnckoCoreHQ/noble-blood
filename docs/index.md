---
description: One crypto API for Blood, and what it has so far
sidebar:
  label: Introduction
---

# noble-blood

Inspired by the noble libraries. Not affiliated with Paul Miller, and not audited.

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library.

noble-blood is one crypto API for [Blood](https://blood-lang.org). You write against its types. Underneath runs the native `std.crypto` of Blood, another package, or our own code, and noble-blood picks which one. When that changes, your code does not.

There is no cryptography yet. The only package is `noble.core`, with the error type that the later packages share.

- [Install](guide/install.md): how to add noble-blood to a Blood project
- [Glossary](reference/glossary.md): the terms, one meaning each
