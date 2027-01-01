---
description: Hashes, curves, signatures, encryption, key derivation, and post-quantum key exchange for Blood
sidebar:
  label: Introduction
---

# noble-blood

noble-blood is a crypto library for [Blood](https://blood-lang.org): hashes, curves, signatures, encryption, key derivation, and post-quantum key exchange. You write against its types. Underneath runs [AWS-LC](guide/implementations.md), the crypto library of Amazon Web Services, for all that it has, and pure Blood for the rest. One line in your `main` can switch to pure Blood for everything but RSA.

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC. Inspired by the noble libraries, not affiliated with Paul Miller.

## The packages

- `noble_blood.core` has the interfaces for hashes, signatures, ciphers, key agreement, and key encapsulation, the secret key, and the errors that the other packages share.
- `noble_blood.awslc` runs the algorithms of the other packages with AWS-LC.
- `noble_blood.ciphers` has ciphers that encrypt and authenticate: AES-128-GCM, AES-256-GCM, ChaCha20-Poly1305, and XChaCha20-Poly1305.
- `noble_blood.curves` has signatures over elliptic curves: Ed25519, ECDSA over P-256 and P-384, and ECDSA with public key recovery and Schnorr over secp256k1. It also has key agreement: X25519, and ECDH over P-256 and secp256k1.
- `noble_blood.hashes` has SHA-2, SHA-3, and Keccak-256, with HMAC and HKDF over any hash. It also has password hashes: Argon2id, scrypt, and PBKDF2.
- `noble_blood.pq` has post-quantum key encapsulation: ML-KEM-512, ML-KEM-768, ML-KEM-1024, and X-Wing, and post-quantum signatures: ML-DSA-44, ML-DSA-65, and ML-DSA-87, and SLH-DSA in its twelve parameter sets.
- `noble_blood.rsa` has RSA signatures with PKCS#1 v1.5 and PSS. They run with AWS-LC only.

## The pages

- [Install](guide/install.md): how to add noble-blood to a Blood project
- [AWS-LC or pure Blood](guide/implementations.md): what runs on what, and how to pick
- [Interfaces](guide/interfaces.md): code that works with any algorithm
- [Ciphers](guide/ciphers.md): AES-GCM, ChaCha20-Poly1305, and XChaCha20-Poly1305, and how to pick a nonce
- [Curves](guide/curves.md): Ed25519, ECDSA over P-256, P-384, and secp256k1, Schnorr, which signatures they refuse, and key agreement with X25519 and ECDH
- [Post-quantum](guide/post-quantum.md): X-Wing and ML-KEM, how to agree on a secret, what a forged ciphertext gives, and signatures with ML-DSA and SLH-DSA
- [RSA](guide/rsa.md): the signatures of JWT with RS256 and PS256, how to read a key, and which keys are refused
- [Hashes](guide/hashes.md): the hashes, HMAC with its check, and HKDF
- [Passwords](guide/passwords.md): Argon2id, scrypt, and PBKDF2, with good settings and limits
- [Test vectors](guide/vectors.md): the published vectors that noble-blood passes, and how to run them
- [Speed](guide/speed.md): how fast each algorithm is with AWS-LC and in pure Blood, and how to measure it
- [Glossary](reference/glossary.md): the terms, one meaning each
