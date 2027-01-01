# Third-party notices

The license of this repo is in [LICENSE](LICENSE). These parts come from other projects.

## Linked into a program that uses noble_blood.awslc

- **AWS-LC v5.19.0**, https://github.com/aws/aws-lc: Blood downloads it as an archive from https://github.com/anomalyco/awslc, version 5.19.0-1, when it builds a program with `noble_blood.awslc`. Nothing of it is in this repo. Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved. Licensed under Apache-2.0 OR ISC. Parts of it come from other projects and have their own licenses:
  - BoringSSL, Copyright (c) 2014-2026 Google Inc., ISC and Apache-2.0
  - OpenSSL, Copyright (c) 1998-2011 The OpenSSL Project, and SSLeay, Copyright (c) 1995-1998 Eric Young, Apache-2.0
  - mlkem-native, mldsa-native, and slhdsa-c, by their authors, Apache-2.0 OR ISC OR MIT
  - fiat-crypto, Copyright (c) 2015-2020 the fiat-crypto authors, MIT
  - s2n-bignum, Copyright Amazon.com, Inc. or its affiliates, Apache-2.0 OR ISC OR MIT-0
  - Jitterentropy, Copyright (C) 2017 - 2025 Stephan Mueller, BSD-3-Clause
  - Reference code of Keccak and AES, in the public domain or CC0

  Who gives such a program to others also has to give them these licenses. The archive has the full text in `licenses/LICENSE.aws-lc`, and it is at https://github.com/aws/aws-lc/blob/v5.19.0/LICENSE.
- **Argon2**, version 20190702, https://github.com/P-H-C/phc-winner-argon2, is in the same archive, and noble-blood calls it. Copyright 2015 Daniel Dinu, Dmitry Khovratovich, Jean-Philippe Aumasson, and Samuel Neves. Licensed under CC0-1.0 or Apache-2.0. The archive has the full text in `licenses/LICENSE.argon2`.

## In this repo

- **blood-nix**, https://github.com/grisetio/blood-nix: the way that `flake.nix` patches Blood and seals its standard library again. Copyright (c) 2026 grisetio. MIT License, below.
- **blood-pq**, https://github.com/thevilledev/blood-pq: the arithmetic of ML-KEM and the combiner of X-Wing in `pkg/pq/taken.blood`, which `pkg/pq/take.ts` copies. The code around them in `pkg/pq/ml_kem.blood` and `pkg/pq/x_wing.blood` follows it. Copyright (c) 2026 thevilledev. MIT License, below.
- **Wycheproof**, https://github.com/C2SP/wycheproof: the invalid test vectors in `pkg/core/signer_tests.blood`, the test vectors of Ed25519 in `pkg/curves/ed25519/vectors_tests.blood`, those of ECDSA and ECDH in `pkg/curves/secp256k1/vectors_tests.blood`, `pkg/curves/p256/vectors_tests.blood`, and `pkg/curves/p384/vectors_tests.blood`, those of X25519 in `pkg/curves/x25519/vectors_tests.blood`, those of AES-GCM in `pkg/ciphers/aes_gcm_vectors_tests.blood`, those of ChaCha20-Poly1305 and XChaCha20-Poly1305 in `pkg/ciphers/chacha20_poly1305_vectors_tests.blood`, a part of those of ML-KEM in `pkg/pq/ml_kem_vectors_tests.blood` and of ML-DSA in `pkg/pq/ml_dsa_vectors_tests.blood`, and a part of those of HMAC, HKDF, and PBKDF2 in `pkg/hashes/hmac_tests.blood`, `pkg/hashes/hkdf_tests.blood`, and `pkg/hashes/password_tests.blood`. Apache License 2.0, the same text as in [LICENSE](LICENSE).
- **ed25519-speccheck**, https://github.com/novifinancial/ed25519-speccheck: test vectors in `pkg/curves/ed25519/vectors_tests.blood`. Apache License 2.0, the same text as in [LICENSE](LICENSE).
- **noble-secp256k1**, https://github.com/paulmillr/noble-secp256k1: test vectors in `pkg/curves/secp256k1/vectors_tests.blood` and `tools/ctgrind/main.blood`. Copyright (c) 2019 Paul Miller (https://paulmillr.com). MIT License, below.
- **BIP 340**, https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki: all of its test vectors, in `pkg/curves/secp256k1/vectors_tests.blood`. By Pieter Wuille, Jonas Nick, and Tim Ruffing. Their license is BSD-2-Clause, MIT, or CC0-1.0, and we use them under CC0-1.0.
- **The execution specs of Ethereum**, https://github.com/ethereum/execution-specs, and the **Ethereum Improvement Proposals** 155 and 712, https://github.com/ethereum/EIPs: test vectors of the public key recovery in `pkg/curves/secp256k1/vectors_tests.blood`. CC0-1.0.
- **libsecp256k1**, https://github.com/bitcoin-core/secp256k1: test vectors of the public key recovery in `pkg/curves/secp256k1/vectors_tests.blood` and `pkg/curves/secp256k1/recovery_tests.blood`. Copyright (c) 2013 Pieter Wuille. MIT License, below.
- **RFC 8032**, https://www.rfc-editor.org/rfc/rfc8032: the test vectors of its section 7.1, in `pkg/core/signer_tests.blood` and `pkg/curves/ed25519/vectors_tests.blood`. Copyright (c) 2017 IETF Trust and the persons identified as the document authors.
- **RFC 4231**, https://www.rfc-editor.org/rfc/rfc4231, and **RFC 5869**, https://www.rfc-editor.org/rfc/rfc5869: their test vectors, in `pkg/hashes/hmac_tests.blood` and `pkg/hashes/hkdf_tests.blood`. Copyright (c) The Internet Society (2005), and (c) 2010 IETF Trust and the persons identified as the document authors. Both are subject to BCP 78.
- **RFC 6979**, https://www.rfc-editor.org/rfc/rfc6979, and **RFC 7748**, https://www.rfc-editor.org/rfc/rfc7748: test vectors in `pkg/curves/p256/vectors_tests.blood`, `pkg/curves/p384/vectors_tests.blood`, and `pkg/curves/x25519/x25519_tests.blood`. Copyright (c) 2013 and (c) 2016 IETF Trust and the persons identified as the document authors.
- **RFC 7914**, https://www.rfc-editor.org/rfc/rfc7914, and **RFC 9106**, https://www.rfc-editor.org/rfc/rfc9106: their test vectors of scrypt and Argon2, in `pkg/hashes/password_tests.blood`, and a value of RFC 9106 in `tools/memory/search/main.blood`. Copyright (c) 2016 and (c) 2021 IETF Trust and the persons identified as the document authors. Both are subject to BCP 78.
- **The tests of Argon2**, https://github.com/P-H-C/phc-winner-argon2: one of them in `pkg/hashes/password_tests.blood`, under CC0-1.0.
- **RFC 7515**, https://www.rfc-editor.org/rfc/rfc7515, and **RFC 7520**, https://www.rfc-editor.org/rfc/rfc7520: the RSA keys and tokens in `pkg/awslc/rsa_tests.blood` and `tools/ctgrind/main.blood`. Copyright (c) 2015 IETF Trust and the persons identified as the document authors.
- **noble-curves**, https://github.com/paulmillr/noble-curves: made the sums of points and the signatures with extra randomness in `pkg/curves/p256/vectors_tests.blood` and `pkg/curves/p384/vectors_tests.blood`. Copyright (c) 2022 Paul Miller (https://paulmillr.com). MIT License, below.
- **RFC 8439**, https://www.rfc-editor.org/rfc/rfc8439, and **draft-irtf-cfrg-xchacha-03**, https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-xchacha-03: their test vectors, in `pkg/ciphers/chacha20_poly1305_vectors_tests.blood` and `pkg/ciphers/ciphers_tests.blood`. Copyright (c) 2018 and (c) 2020 IETF Trust and the persons identified as the document authors.
- **NIST CAVP**, https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program: test vectors of SHA-2 and SHA-3 in `pkg/hashes/hash_tests.blood`, of public keys in `pkg/curves/p256/vectors_tests.blood` and `pkg/curves/p384/vectors_tests.blood`, and of AES-GCM in `pkg/ciphers/aes_gcm_vectors_tests.blood`. A work of the United States government, in the public domain there.
- **NIST ACVP**, https://github.com/usnistgov/ACVP-Server: test vectors of ML-KEM in `pkg/pq/ml_kem_vectors_tests.blood`, of SLH-DSA in `pkg/pq/slh_dsa_vectors_tests.blood`, and of ECDSA in `pkg/curves/p256/vectors_tests.blood` and `pkg/curves/p384/vectors_tests.blood`. A work of the United States government, in the public domain there.
- **Go**, https://github.com/golang/go: the hash over 100 keys of ML-KEM-768 in `pkg/pq/pq_tests.blood`. Copyright 2009 The Go Authors. BSD 3-Clause License, https://go.dev/LICENSE.
- **CCTV**, https://github.com/C2SP/CCTV: the hashes over 100 keys and signatures of each set of ML-DSA in `pkg/pq/ml_dsa_tests.blood`. The repository names no license.
- **draft-connolly-cfrg-xwing-kem-11**, https://datatracker.ietf.org/doc/html/draft-connolly-cfrg-xwing-kem-11: its test vectors, in `pkg/pq/x_wing_vectors_tests.blood`. Copyright (c) 2026 IETF Trust and the persons identified as the document authors.
- **The Keccak team**, https://keccak.team/obsolete/KeccakKAT-3.zip: test vectors of Keccak-256 in `pkg/hashes/hash_tests.blood`. The archive names no license.

## MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
