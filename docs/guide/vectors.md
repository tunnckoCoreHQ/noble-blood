---
description: The published test vectors that noble-blood passes, what is left out and why, and how to run them
---

# Test vectors

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

A test vector is an input with its published result. The [README](https://github.com/tunnckoCoreHQ/noble-blood#test-vectors) has a table with the number of vectors from each source that the packages of noble-blood pass. Each one runs with [AWS-LC and with pure Blood](implementations.md), and it counts only when both are right. [RSA](rsa.md) runs with AWS-LC only. There, pure Blood is right when it fails with `Unsupported`.

Passing them shows that the results are right for these inputs. It does not show that the code is safe: a leak of a secret through time, or a mistake in how a program uses the library, gives the right results too.

## Run them

In a checkout of [the repo](https://github.com/tunnckoCoreHQ/noble-blood):

```sh
nix develop -c bash tools/vectors.sh
```

The command builds the packages as a release and calls them the way that a program does. Without Nix, it needs Blood, Clang, Node 20.19 or newer, and `unzip`.

It downloads the sources into the folder `~/.cache/noble-blood/vectors`, about 220 MB, and every checkout uses the same folder. The repo pins each file by its checksum. The next run checks the files again and downloads only what is missing, changed, or damaged. You can delete the folder at any time.

It prints the counts for each source and each algorithm. It fails when a result is wrong, and also when a count is not the one that the repo expects, so a skipped file does not go unnoticed. CI runs it once a week, and after each move to a new version of Blood.

## What counts

- **One input counts once.** Wycheproof has the same ECDSA signature in more than one file, and then only the first one counts.
- **A refusal is a pass** when the source says that the input is invalid.
- **We refuse some inputs that a source accepts or leaves open.** Wycheproof calls an ECDSA signature over secp256k1 with a high `s` valid. It leaves 29 vectors of Ed25519 and 31 of X25519 to the library. The page [Curves](curves.md) says what we refuse, and for these a refusal is a pass too. The function `ecrecover` of Ethereum also takes a high `s`. Then we must refuse it, and give the right address for the low one. For a high `s` of Wycheproof, `secp256k1_low_s` must give the low form, and `verify` must accept it.
- **An ECDSA signature over P-256 with another hash than SHA-256** is only verified. RFC 6979 takes the nonce from the hash that signs, and ours is always SHA-256.
- **An ECDSA signature over P-384** counts only with SHA-384, because that is the only hash that we sign and verify with there.
- **A signature of ML-DSA from the signing file of NIST** is only verified. That file has the secret keys in the expanded form, without the seed that ours takes. Wycheproof has the seeds, so there we also make each signature.
- **An RSA signature with PSS** is only verified, because the salt is random. With PKCS#1 v1.5 we also make the signature again, when the source has the secret key.
- **An RSA signature counts as invalid** when Wycheproof calls it "acceptable". These are old forms of the padding, which AWS-LC refuses.
- **A shorter authentication code** is compared with the start of ours. The function `verify_hmac` must refuse it, because it takes only whole codes.
- **A wrong secret for a forged ciphertext is a pass** when it is the one of the source. The page [Post-quantum](post-quantum.md#a-forged-ciphertext-gives-no-error) says why there is no error.

## Random input

A script makes random input and gives it to our packages and to the noble libraries, at the versions in the table of the README. These are no published vectors, so the README counts them in a table of their own.

The seeds are fixed, so each run has the same input. One input is one of these:

- **A hash, HMAC, or HKDF:** both sides give the same bytes. The messages for the hashes have every length up to 600 bytes. For HMAC, a code with a changed bit is refused.
- **A password hash:** random settings with a small memory. Both sides give the same bytes. Ours accepts them as the stored hash, and refuses them with a changed bit.
- **A signature:** a new key and message, sometimes with extra randomness. Both sides give the same public key and the same signature, and the same answer for that signature, for one with a changed bit, and for another message. For ML-DSA and SLH-DSA, also the same answer for random bytes in place of the signature and for a changed public key, and a signature that is too short or too long is refused. For ML-DSA, also the same answer for seven signatures with malformed hints, such as two in the wrong order. Over P-256 and P-384, both sides also accept the other form of the signature. For that, noble-curves runs with `lowS: false`, which is not its default. It also accepts a signature that ours made with `sign_randomized`. Over P-384, both sides give the same uncompressed public key, also for a key with a changed bit. Over secp256k1, ours gives the same low `s` for a signature of noble-curves with any `s`.
- **A key agreement:** two new key pairs. Both sides give the same public keys and the same shared secret, from each of the two sides. For ECDH they also agree on a changed public key, and on both forms of a public key. For X25519 they also agree on random bytes as the public key.
- **A recovery:** a new key and message, sometimes with extra randomness. Both sides give the same signature with its number, the same uncompressed public key, and the same recovered public key. They also agree on a signature with a chosen `r` for the numbers 2 and 3, which a signer almost never makes.
- **A cipher:** both sides give the same ciphertext, and ours decrypts it. With a changed bit, it is refused. The messages have every length up to 600 bytes, and a few have up to 1 MB.
- **A key encapsulation:** both sides give the same public key, ciphertext, and shared secret. For a changed ciphertext and for a random one, both give the same wrong secret. For a changed public key, both give the same result or both refuse it.

## What is left out

These vectors are in the files that the command reads, and it does not run them:

| Source | Vectors | Why |
| --- | ---: | --- |
| NIST CAVP | 700 | Monte Carlo, a chain of 1,000 hashes |
| NIST CAVP | 931 | A hash that we do not have |
| NIST CAVP | 2,341 | A curve that we do not have |
| NIST CAVP | 155 | P-384 with another hash than SHA-384 |
| NIST CAVP | 30,000 | A nonce or a tag of a length that we do not have |
| NIST CAVP | 15,750 | A key of 192 bits |
| NIST CAVP | 54 | An RSA key below 2048 bits |
| NIST CAVP | 148 | PSS with a salt of another length, or a mask of another hash |
| NIST ACVP | 7 | Monte Carlo, a chain of 100,000 hashes |
| NIST ACVP | 28 | A message of gigabytes |
| NIST ACVP | 5,260 | A message that ends inside of a byte |
| NIST ACVP | 1,768 | A hash that we do not have |
| NIST ACVP | 30 | A nonce or a tag of a length that we do not have |
| NIST ACVP | 101 | Ed448 |
| NIST ACVP | 4 | A check of a public key alone |
| NIST ACVP | 47 | Ed25519 with a context or a hashed message |
| NIST ACVP | 8,889 | A curve that we do not have |
| NIST ACVP | 418 | P-384 with another hash than SHA-384 |
| NIST ACVP | 51 | X448 |
| NIST ACVP | 60 | A secret key in the expanded form, without its seed |
| NIST ACVP | 260 | ML-DSA with a context or a hashed message |
| NIST ACVP | 270 | The inner function of FIPS 204, which signs other bytes than the message |
| NIST ACVP | 755 | SLH-DSA with a context or a hashed message |
| NIST ACVP | 336 | The inner function of FIPS 205, which signs other bytes than the message |
| NIST ACVP | 360 | RSA with the padding of ANSI X9.31 |
| NIST ACVP | 147 | An RSA exponent below 65537, or above 33 bits |
| NIST ACVP | 56 | PSS with a salt of another length, or a mask of another hash |
| Wycheproof | 76 | A nonce or a tag of a length that we do not have |
| Wycheproof | 103 | A key of 192 bits |
| Wycheproof | 5,822 | The same input as another vector |
| Wycheproof | 3,046 | An invalid signature in malformed DER, or with a number that is too long |
| Wycheproof | 808 | A public key of another algorithm, or in malformed ASN.1 or JWK |
| Wycheproof | 247 | A secret key in the expanded form, without its seed |
| Wycheproof | 33 | ML-DSA with a context or a hashed message |
| Wycheproof | 42 | A digest of the message in place of the message |
| Wycheproof | 160 | A hash that we do not have |
| Wycheproof | 41 | An RSA key below 2048 bits |
| Wycheproof | 10 | An RSA exponent below 65537, or above 33 bits |
| Wycheproof | 1,020 | PSS with a salt of another length, or a mask of another hash |
| Keccak team | 2,240 | A message that ends inside of a byte |
| Keccak team | 100 | Monte Carlo, a chain of 1,000 hashes |
| Keccak team | 1 | A message of gigabytes |
| RFC 4231, 5869, 6979, 7748, 7914, 8032, 8439, and 9106 | 11 | A hash that we do not have |
| RFC 4231, 5869, 6979, 7748, 7914, 8032, 8439, and 9106 | 20 | DSA |
| RFC 4231, 5869, 6979, 7748, 7914, 8032, 8439, and 9106 | 130 | A curve that we do not have |
| RFC 4231, 5869, 6979, 7748, 7914, 8032, 8439, and 9106 | 8 | P-384 with another hash than SHA-384 |
| RFC 4231, 5869, 6979, 7748, 7914, 8032, 8439, and 9106 | 2 | A chain of 1,000 or 1,000,000 key agreements |
| RFC 4231, 5869, 6979, 7748, 7914, 8032, 8439, and 9106 | 7 | X448 |
| RFC 4231, 5869, 6979, 7748, 7914, 8032, 8439, and 9106 | 5 | Ed25519 with a context or a hashed message |
| RFC 4231, 5869, 6979, 7748, 7914, 8032, 8439, and 9106 | 11 | Ed448 |
| XChaCha draft | 1 | HChaCha20, a step inside of the algorithm |
| noble-secp256k1 | 11 | A public key that is not compressed |
| noble-secp256k1 | 6 | The same input as another vector |
| CCTV | 5 | The same input as another vector |
| Ethereum execution specs | 13 | A `v` that stands for no recovery number |

The command does not read the files for algorithms that noble-blood does not have, such as SHA-1, SHAKE, RSA encryption, or ECDSA over P-521. Of the files for RSA that make a key, it reads none, because we make no RSA keys. NIST ACVP has no file for ECDH over P-256 at this commit, only for other curves.
