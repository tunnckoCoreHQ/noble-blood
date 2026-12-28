---
description: The terms of noble-blood, one meaning each
---

# Glossary

This glossary owns the terms of noble-blood. Use one term for one concept, and repeat it. The file `GLOSSARY.md` in the root is a link to this page.

## Language

**Algorithm**:
A named cryptographic function with a public specification.
_Avoid_: Cipher suite, scheme

**Implementation**:
The code that runs an algorithm underneath the API: the native `std.crypto` of Blood, another package, or our own code.
_Avoid_: Backend, provider, engine

**Test vector**:
An input with the result that an algorithm must give for it.
_Avoid_: Fixture, sample

**Invalid test vector**:
An input that an algorithm must refuse, such as a changed signature or a key that is cut off.
_Avoid_: Negative test, bad case

**Release**:
A version with the tag `v<version>` and a GitHub release.
_Avoid_: Stable release, production release

**Nightly**:
The last commit on `master`, before the next release.
_Avoid_: Canary, snapshot
