---
description: How fast noble-blood is with AWS-LC and in pure Blood on one core, beside the noble libraries in JavaScript, and how to measure it on your machine
search:
  keywords: [benchmark, speed, performance, fast, slow, throughput, latency, MB/s, noble, JavaScript, Node]
---

# Speed

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

These are the numbers of one computer, and yours gives others. Use them to compare the columns. For the time on your machine, [run the command](#run-it).

One core of an AMD Ryzen 5 5625U, a laptop processor, with Node 24.22.3. MB is 1,000,000 bytes, and `/s` is calls in a second:

| Algorithm | Call | AWS-LC | pure Blood | noble (JavaScript) |
| --- | --- | ---: | ---: | ---: |
| SHA-256 | 64 bytes | 388 MB/s ±1.8% | 830 MB/s ±2.1% | 82.1 MB/s ±7.5% |
| SHA-256 | 1,024 bytes | 1,652 MB/s ±1.1% | 1,922 MB/s ±0.4% | 178 MB/s ±3.0% |
| SHA-256 | 16,384 bytes | 2,053 MB/s ±2.2% | 2,085 MB/s ±1.1% | 207 MB/s ±9.5% |
| SHA-256 | 1,048,576 bytes | 2,080 MB/s ±1.8% | 2,087 MB/s ±0.9% | 214 MB/s ±3.5% |
| SHA3-256 | 64 bytes | 163 MB/s ±2.9% | 226 MB/s ±1.7% | 57.1 MB/s ±5.7% |
| SHA3-256 | 1,024 bytes | 469 MB/s ±2.9% | 520 MB/s ±7.0% | 126 MB/s ±6.4% |
| SHA3-256 | 16,384 bytes | 536 MB/s ±1.2% | 561 MB/s ±1.5% | 158 MB/s ±3.4% |
| SHA3-256 | 1,048,576 bytes | 535 MB/s ±2.4% | 562 MB/s ±5.0% | 163 MB/s ±7.6% |
| AES-256-GCM | 64 bytes | 46.3 MB/s ±1.0% | 41.3 MB/s ±1.0% | 23.7 MB/s ±1.8% |
| AES-256-GCM | 1,024 bytes | 650 MB/s ±1.4% | 565 MB/s ±0.9% | 88.3 MB/s ±1.1% |
| AES-256-GCM | 16,384 bytes | 3,469 MB/s ±1.3% | 2,999 MB/s ±1.4% | 130 MB/s ±6.0% |
| AES-256-GCM | 1,048,576 bytes | 4,716 MB/s ±1.1% | 4,024 MB/s ±6.8% | 123 MB/s ±5.2% |
| ChaCha20-Poly1305 | 64 bytes | 48.1 MB/s ±5.0% | 50.7 MB/s ±3.0% | 40.6 MB/s ±1.5% |
| ChaCha20-Poly1305 | 1,024 bytes | 608 MB/s ±1.4% | 647 MB/s ±3.5% | 227 MB/s ±3.2% |
| ChaCha20-Poly1305 | 16,384 bytes | 2,392 MB/s ±1.5% | 2,740 MB/s ±1.9% | 317 MB/s ±2.3% |
| ChaCha20-Poly1305 | 1,048,576 bytes | 2,882 MB/s ±1.1% | 3,444 MB/s ±1.8% | 333 MB/s ±2.7% |
| HMAC-SHA-256 | 32 bytes | 710,738/s ±1.0% | 763,034/s ±1.6% | 326,682/s ±1.8% |
| Argon2id | hash | 60.0/s ±2.3% | 51.9/s ±4.1% | 11.4/s ±5.9% |
| scrypt | hash | 3.64/s ±1.8% | 3.44/s ±1.5% | 2.79/s ±1.8% |
| PBKDF2-SHA-256 | hash | 15.3/s ±1.3% | 16.8/s ±3.0% | 2.02/s ±2.7% |
| Ed25519 | sign | 67,787/s ±1.0% | 56,339/s ±2.3% | 2,095/s ±2.2% |
| Ed25519 | verify | 15,365/s ±1.2% | 30,140/s ±0.7% | 928/s ±1.0% |
| ECDSA-P-256 | sign | 1,668/s ±3.5% | 1,674/s ±2.2% | 2,627/s ±1.1% |
| ECDSA-P-256 | sign_randomized | 68,107/s ±3.3% | 1,671/s ±0.5% | 2,590/s ±0.8% |
| ECDSA-P-256 | verify | 17,450/s ±0.9% | 3,419/s ±0.8% | 614/s ±3.5% |
| ECDSA-P-384 | sign | 459/s ±1.7% | 460/s ±1.0% | 1,417/s ±3.9% |
| ECDSA-P-384 | sign_randomized | 12,988/s ±1.7% | 462/s ±1.9% | 1,396/s ±1.8% |
| ECDSA-P-384 | verify | 4,903/s ±1.6% | 910/s ±1.0% | 298/s ±1.8% |
| ECDSA-secp256k1 | sign | 3,092/s ±1.4% | 3,060/s ±2.0% | 2,532/s ±1.8% |
| ECDSA-secp256k1 | verify | 4,276/s ±1.5% | 6,393/s ±1.8% | 854/s ±1.5% |
| Schnorr | sign | 2,736/s ±3.0% | 2,752/s ±2.8% | 537/s ±2.3% |
| Schnorr | verify | 6,844/s ±3.0% | 6,859/s ±2.3% | 884/s ±14% |
| Recovery | recover | 6,439/s ±0.6% | 6,458/s ±0.7% | 853/s ±7.6% |
| RSA-2048 | sign | 1,352/s ±1.9% | none | none |
| RSA-2048 | verify | 63,235/s ±1.9% | none | none |
| X25519 | agree | 44,067/s ±3.8% | 31,720/s ±0.4% | 1,068/s ±1.2% |
| ML-KEM-768 | encapsulate | 86,548/s ±2.8% | 9,496/s ±2.1% | 13,272/s ±2.0% |
| ML-KEM-768 | decapsulate | 41,945/s ±1.2% | 4,598/s ±2.4% | 10,361/s ±1.0% |
| X-Wing | encapsulate | 24,937/s ±1.6% | 6,034/s ±0.5% | 595/s ±1.7% |
| X-Wing | decapsulate | 19,192/s ±1.1% | 3,621/s ±1.3% | 614/s ±28% |
| ML-DSA-65 | sign | 720/s ±2.3% | 717/s ±1.5% | 1,510/s ±1.8% |
| ML-DSA-65 | verify | 28,689/s ±1.3% | 8,226/s ±1.2% | 4,362/s ±2.9% |
| SLH-DSA-SHA2-128f | sign | 58.7/s ±1.3% | 58.7/s ±2.6% | 41.5/s ±4.8% |
| SLH-DSA-SHA2-128f | verify | 2,089/s ±0.5% | 2,071/s ±0.6% | 622/s ±3.0% |

**The first two columns are native code, and the third is JavaScript.** Node compiles it while it runs. So a row says how long a call takes, and not which code is written better. Where a cell says "none", that side has no such algorithm.

## What the numbers say

- **Hashes and ciphers with long input** are the fastest rows, because AWS-LC and the `std.crypto` of Blood use the instructions of the processor for SHA-256 and AES.
- **Short messages cost more for each byte.** Each call of a cipher also wipes the stack that it used, and that time is the same for 64 bytes and for 16 KB.
- **AWS-LC is not always the faster one.** Its `verify` of Ed25519 is slower here, because we run a second one for [the keys that AWS-LC takes and we refuse](implementations.md#what-runs-on-what). Pure Blood is also faster for short hashes, SHA3-256, ChaCha20-Poly1305, and `verify` over secp256k1.
- **Some rows are the same code in both columns.** Signing with ECDSA and ML-DSA, Schnorr, public key recovery, and SLH-DSA run in [pure Blood](implementations.md#what-runs-on-what) with both.
- **`sign_randomized` is about 40 times as fast as `sign` over P-256** with AWS-LC, and about 28 times over P-384. It promises [no equal signatures, and has no check](curves.md#sign-many-tokens). In pure Blood it is the same code as `sign`.
- **RSA verifies fast and signs slowly.** It needs about 47 times as long for a signature as for its check. It runs with [AWS-LC only](implementations.md#what-only-aws-lc-has).
- **A password hash is slow on purpose.** The three rows use the least that OWASP names, which are [the defaults](passwords.md#settings). One call of Argon2id takes about 17 milliseconds with AWS-LC, and one of scrypt about 275.

### Where noble-blood is slower

- **Signing with ML-DSA.** Our signer makes [each signature twice](post-quantum.md#when-the-computer-makes-an-error) and compares the two, and it makes the whole key from the seed in each call. The noble library signs one time, with a key that it expanded before.
- **`sign` with ECDSA over P-256 and P-384.** Our signer [checks each new signature](curves.md#ecdsa-over-p-256) before it gives it to you. The noble library does not by default. With AWS-LC, `sign_randomized` is the fast one.
- **ML-KEM-768 in pure Blood,** both calls. For `decapsulate`, our secret key is the seed, so the call makes the whole key from it each time. The noble library takes the expanded key. With AWS-LC, both calls are faster than the ones in JavaScript.

## A small program

This program makes a public key, signs one message with Ed25519, and verifies it. The time is from the start of the process to its end, and it has the work of Bash to start it. The program `true` of GNU shows how much that is, because it does nothing.

| Small program | Size | Start, work, and end | Peak memory |
| --- | ---: | ---: | ---: |
| AWS-LC | 2,813,664 bytes | 1.04 ms ±1.9% | 2.7 MB |
| pure Blood | 305,080 bytes | 0.86 ms ±1.5% | 2.1 MB |
| `true`, which does nothing | | 0.94 ms ±2.9% | |

## How it is measured

- **The same calls.** Each side gets the same keys, messages, and randomness, and takes them through its public API. The script compares a hash of the results and stops when two of them differ. The noble libraries run with the rules of ours, such as no signature of Ed25519 that only ZIP 215 allows.
- **One core.** Every program runs on the same core, one after the other.
- **The median of all rounds.** A round has every case with each of the three. The order changes from round to round. The number after ± is half of the distance between the slowest and the fastest round, in percent of the median. No round is thrown away.
- **Rows that were measured again.** In the full run, 13 rows had more than ±8% in one of their columns, mostly because of one slow round. The table has them from a second run of seven rounds, right after the first. The other cores were 2% busy in both.
- **A warm-up.** Each case runs in a process of its own. Before the clock starts, Node runs the calls for 0.7 seconds, so that it has compiled them, and the native program for 0.05 seconds. Then each one runs for at least 0.2 seconds.
- **A release build** of the packages as they are, for the default processor of Blood, `x86-64-v3`.
- **ML-DSA signs 147 messages** that [CCTV](https://github.com/C2SP/CCTV/tree/main/ML-DSA/benchmark) picked, because the number of tries depends on the message. The number in the table is their mean.
- **The other calls** use a message of 26 bytes for a signature, and the ciphers have no extra data. The ciphers only encrypt.

## Run it

In a checkout of [the repo](https://github.com/tunnckoCoreHQ/noble-blood), on Linux:

```sh
nix develop -c bash bench/run.sh
```

It takes about eight minutes, and prints the tables of this page. Close other programs first: a build on the other cores heats the processor, and the numbers then drop by a tenth to a third. The first line of the output says how busy the other cores were.

It gets the noble libraries at the versions that the [test vectors](vectors.md#random-input) use. The variable `BENCH_CORE` picks another core, and `BENCH_ROUNDS` another number of rounds. `BENCH_ONLY="SHA-256 64,X25519 agree"` measures only these rows. With the name of a file after the command, it also writes every round into that file as JSON.

CI does not run it, because its machines do other work at the same time.
