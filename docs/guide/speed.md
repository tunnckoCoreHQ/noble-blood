---
description: How fast noble-blood is with AWS-LC and in pure Blood on one core, beside the noble libraries in JavaScript, and how to measure it on your machine
search:
  keywords: [benchmark, speed, performance, fast, slow, throughput, latency, MB/s, noble, noble JS, JavaScript, Node]
---

# Speed

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

These are the numbers of one computer, and yours gives others. Use them to compare the columns. For the time on your machine, [run the command](#run-it).

## The numbers

One core of an AMD Ryzen 5 5625U, a laptop processor, with Node 24.22.3. `MB/s` counts 1,000,000 bytes as one MB, and `calls/s` is calls in a second. In the name of a call, KB and MB mean 1,024 and 1,048,576 bytes.

**The factor says how many times as fast as noble JS each call is.** The name noble JS means the noble libraries of Paul Miller, written in JavaScript: [noble-hashes](https://github.com/paulmillr/noble-hashes), [noble-ciphers](https://github.com/paulmillr/noble-ciphers), [noble-curves](https://github.com/paulmillr/noble-curves), and [noble-post-quantum](https://github.com/paulmillr/noble-post-quantum). At 38x, noble-blood is 38 times as fast. Below 1x, it is the slower one. Every factor is rounded down.

### Hashes

| Call | AWS-LC | MB/s | pure Blood | MB/s | noble JS, MB/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| SHA-256, 64 B | **4.7x** | 388 | **10x** | 830 | 82.1 |
| SHA-256, 1 KB | **9.2x** | 1,652 | **10x** | 1,922 | 178 |
| SHA-256, 16 KB | **9.9x** | 2,053 | **10x** | 2,085 | 207 |
| SHA-256, 1 MB | **9.7x** | 2,080 | **9.7x** | 2,087 | 214 |
| SHA3-256, 64 B | **2.8x** | 163 | **3.9x** | 226 | 57.1 |
| SHA3-256, 1 KB | **3.7x** | 469 | **4.1x** | 520 | 126 |
| SHA3-256, 16 KB | **3.3x** | 536 | **3.5x** | 561 | 158 |
| SHA3-256, 1 MB | **3.2x** | 535 | **3.4x** | 562 | 163 |
| HMAC-SHA-256, 32 B | **2.1x** | 22.7 | **2.3x** | 24.4 | 10.5 |

### Ciphers

| Call | AWS-LC | MB/s | pure Blood | MB/s | noble JS, MB/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| AES-256-GCM, 64 B | **1.9x** | 46.3 | **1.7x** | 41.3 | 23.7 |
| AES-256-GCM, 1 KB | **7.3x** | 650 | **6.3x** | 565 | 88.3 |
| AES-256-GCM, 16 KB | **26x** | 3,469 | **23x** | 2,999 | 130 |
| AES-256-GCM, 1 MB | **38x** | 4,716 | **32x** | 4,024 | 123 |
| ChaCha20-Poly1305, 64 B | **1.1x** | 48.1 | **1.2x** | 50.7 | 40.6 |
| ChaCha20-Poly1305, 1 KB | **2.6x** | 608 | **2.8x** | 647 | 227 |
| ChaCha20-Poly1305, 16 KB | **7.5x** | 2,392 | **8.6x** | 2,740 | 317 |
| ChaCha20-Poly1305, 1 MB | **8.6x** | 2,882 | **10x** | 3,444 | 333 |

### Signatures

| Call | AWS-LC | calls/s | pure Blood | calls/s | noble JS, calls/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ed25519, sign | **32x** | 67,787 | **26x** | 56,339 | 2,095 |
| Ed25519, verify | **16x** | 15,365 | **32x** | 30,140 | 928 |
| ECDSA-P-256, sign | **0.6x** | 1,668 | **0.6x** | 1,674 | 2,627 |
| ECDSA-P-256, sign_randomized | **26x** | 68,107 | **0.6x** | 1,671 | 2,590 |
| ECDSA-P-256, verify | **28x** | 17,450 | **5.5x** | 3,419 | 614 |
| ECDSA-P-384, sign | **0.3x** | 459 | **0.3x** | 460 | 1,417 |
| ECDSA-P-384, sign_randomized | **9.3x** | 12,988 | **0.3x** | 462 | 1,396 |
| ECDSA-P-384, verify | **16x** | 4,903 | **3.0x** | 910 | 298 |
| ECDSA-secp256k1, sign | **1.2x** | 3,092 | **1.2x** | 3,060 | 2,532 |
| ECDSA-secp256k1, verify | **5.0x** | 4,276 | **7.4x** | 6,393 | 854 |
| Schnorr, sign | **5.0x** | 2,736 | **5.1x** | 2,752 | 537 |
| Schnorr, verify | **7.7x** | 6,844 | **7.7x** | 6,859 | 884 |
| Recovery, recover | **7.5x** | 6,439 | **7.5x** | 6,458 | 853 |
| RSA-2048, sign |  | 1,352 |  | none | none |
| RSA-2048, verify |  | 63,235 |  | none | none |

### Key exchange

| Call | AWS-LC | calls/s | pure Blood | calls/s | noble JS, calls/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| X25519, agree | **41x** | 44,067 | **29x** | 31,720 | 1,068 |

### Post-quantum

| Call | AWS-LC | calls/s | pure Blood | calls/s | noble JS, calls/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| ML-KEM-768, encapsulate | **6.5x** | 86,548 | **0.7x** | 9,496 | 13,272 |
| ML-KEM-768, decapsulate | **4.0x** | 41,945 | **0.4x** | 4,598 | 10,361 |
| X-Wing, encapsulate | **41x** | 24,937 | **10x** | 6,034 | 595 |
| X-Wing, decapsulate | **31x** | 19,192 | **5.8x** | 3,621 | 614 |
| ML-DSA-65, sign | **0.4x** | 720 | **0.4x** | 717 | 1,510 |
| ML-DSA-65, verify | **6.5x** | 28,689 | **1.8x** | 8,226 | 4,362 |
| SLH-DSA-SHA2-128f, sign | **1.4x** | 58.7 | **1.4x** | 58.7 | 41.5 |
| SLH-DSA-SHA2-128f, verify | **3.3x** | 2,089 | **3.3x** | 2,071 | 622 |

### Passwords

| Call | AWS-LC | calls/s | pure Blood | calls/s | noble JS, calls/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| Argon2id, hash | **5.2x** | 60.0 | **4.5x** | 51.9 | 11.4 |
| scrypt, hash | **1.3x** | 3.64 | **1.2x** | 3.44 | 2.79 |
| PBKDF2-SHA-256, hash | **7.5x** | 15.3 | **8.3x** | 16.8 | 2.02 |

The 7 rounds differed by at most 7.0% for noble-blood and 28% for noble JS, counted as half of the distance between the slowest and the fastest round.

**AWS-LC and pure Blood are native code, and noble JS is JavaScript.** Node compiles it while it runs. So a row says how long a call takes, and not which code is written better. Where a cell says "none", that side has no such algorithm, and the row has no factor.

## What the numbers say

- **Hashes and ciphers are fastest with long input,** because AWS-LC and the `std.crypto` of Blood use the instructions of the processor for SHA-256 and AES.
- **Short messages cost more for each byte.** Each call of a cipher also wipes the stack that it used, and that time is the same for 64 bytes and for 16 KB.
- **AWS-LC is not always the faster one.** Its `verify` of Ed25519 is slower here, because we run a second one for [the keys that AWS-LC takes and we refuse](implementations.md#what-runs-on-what). Pure Blood is also faster for short hashes, SHA3-256, ChaCha20-Poly1305, and `verify` over secp256k1.
- **Some rows are the same code in both columns.** Signing with ECDSA and ML-DSA, Schnorr, public key recovery, and SLH-DSA run in [pure Blood](implementations.md#what-runs-on-what) with both.
- **`sign_randomized` is about 40 times as fast as `sign` over P-256** with AWS-LC, and about 28 times over P-384. It promises [no equal signatures, and has no check](curves.md#sign-many-tokens). In pure Blood it is the same code as `sign`.
- **RSA verifies fast and signs slowly.** It needs about 47 times as long for a signature as for its check. It runs with [AWS-LC only](implementations.md#what-only-aws-lc-has).
- **A password hash is slow on purpose.** The three rows use the least that OWASP names, which are [the defaults](passwords.md#settings). One call of Argon2id takes about 17 milliseconds with AWS-LC, and one of scrypt about 275.

### Where noble-blood is slower

- **Signing with ML-DSA.** Our signer makes [each signature twice](post-quantum.md#when-the-computer-makes-an-error) and compares the two, and it makes the whole key from the seed in each call. The code of noble JS signs one time, with a key that it expanded before.
- **`sign` with ECDSA over P-256 and P-384.** Our signer [checks each new signature](curves.md#ecdsa-over-p-256) before it gives it to you. The code of noble JS does not by default. With AWS-LC, `sign_randomized` is the fast one.
- **ML-KEM-768 in pure Blood,** both calls. For `decapsulate`, our secret key is the seed, so the call makes the whole key from it each time. The code of noble JS takes the expanded key. With AWS-LC, both calls are faster than the ones of noble JS.

## A small program

This program makes a public key, signs one message with Ed25519, and verifies it. The time is from the start of the process to its end, and it has the work of Bash to start it. The program `true` of GNU shows how much that is, because it does nothing. The memory is the most that the program used at one time.

| Small program | Size, bytes | Time, ms | Memory, MB |
| --- | ---: | ---: | ---: |
| AWS-LC | 2,813,664 | 1.04 | 2.7 |
| pure Blood | 305,080 | 0.86 | 2.1 |
| `true`, which does nothing | | 0.94 | |

The times of the 7 rounds differed by at most 2.9%, counted in the same way.

## How it is measured

- **The same calls.** Each side gets the same keys, messages, and randomness, and takes them through its public API. The script compares a hash of the results and stops when two of them differ. The libraries of noble JS run with the rules of ours, such as no signature of Ed25519 that only ZIP 215 allows.
- **One core.** Every program runs on the same core, one after the other.
- **The median of all rounds.** A round has every case with each of the three. The order changes from round to round. The percentages below the tables are half of the distance between the slowest and the fastest round, in percent of the median. They are the largest ones of any row. No round is thrown away.
- **Rows that were measured again.** In the full run, 13 rows had more than 8% in one of their columns, mostly because of one slow round. The table has them from a second run of seven rounds, right after the first. The other cores were 2% busy in both.
- **A warm-up.** Each case runs in a process of its own. Before the clock starts, Node runs the calls for 0.7 seconds, so that it has compiled them, and the native program for 0.05 seconds. Then each one runs for at least 0.2 seconds.
- **A release build** of the packages as they are, for the default processor of Blood, `x86-64-v3`.
- **ML-DSA signs 147 messages** that [CCTV](https://github.com/C2SP/CCTV/tree/main/ML-DSA/benchmark) picked, because the number of tries depends on the message. The number in the table is their mean.
- **HMAC in MB/s** counts the 32 bytes of its message.
- **The other calls** use a message of 26 bytes for a signature, and the ciphers have no extra data. The ciphers only encrypt.

## Run it

In a checkout of [the repo](https://github.com/tunnckoCoreHQ/noble-blood), on Linux:

```sh
nix develop -c bash bench/run.sh
```

It takes about eight minutes, and prints the tables of this page. Close other programs first: a build on the other cores heats the processor, and the numbers then drop by a tenth to a third. The first line of the output says how busy the other cores were.

It gets the libraries of noble JS at the versions that the [test vectors](vectors.md#random-input) use. The variable `BENCH_CORE` picks another core, and `BENCH_ROUNDS` another number of rounds. `BENCH_ONLY="SHA-256 64,X25519 agree"` measures only these rows. With the name of a file after the command, it also writes every round into that file as JSON.

CI does not run it, because its machines do other work at the same time.
