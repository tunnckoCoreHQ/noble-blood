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
| SHA-256 | 64 bytes | 377 MB/s ±6.1% | 838 MB/s ±1.4% | 82.0 MB/s ±7.5% |
| SHA-256 | 1,024 bytes | 1,621 MB/s ±2.0% | 1,922 MB/s ±1.9% | 174 MB/s ±2.9% |
| SHA-256 | 16,384 bytes | 2,057 MB/s ±1.0% | 2,080 MB/s ±0.8% | 206 MB/s ±19% |
| SHA-256 | 1,048,576 bytes | 2,094 MB/s ±0.6% | 2,101 MB/s ±0.6% | 214 MB/s ±2.4% |
| SHA3-256 | 64 bytes | 164 MB/s ±7.1% | 237 MB/s ±2.7% | 56.8 MB/s ±2.7% |
| SHA3-256 | 1,024 bytes | 468 MB/s ±2.2% | 521 MB/s ±2.5% | 122 MB/s ±5.5% |
| SHA3-256 | 16,384 bytes | 528 MB/s ±1.6% | 558 MB/s ±2.6% | 158 MB/s ±1.0% |
| SHA3-256 | 1,048,576 bytes | 533 MB/s ±2.9% | 548 MB/s ±2.9% | 161 MB/s ±1.5% |
| AES-256-GCM | 64 bytes | 47.1 MB/s ±1.8% | 41.1 MB/s ±7.3% | 23.6 MB/s ±8.9% |
| AES-256-GCM | 1,024 bytes | 647 MB/s ±1.1% | 568 MB/s ±1.7% | 88.8 MB/s ±6.7% |
| AES-256-GCM | 16,384 bytes | 3,463 MB/s ±1.7% | 2,983 MB/s ±9.6% | 129 MB/s ±1.9% |
| AES-256-GCM | 1,048,576 bytes | 4,710 MB/s ±1.3% | 4,079 MB/s ±1.5% | 127 MB/s ±2.3% |
| ChaCha20-Poly1305 | 64 bytes | 49.3 MB/s ±0.8% | 51.9 MB/s ±1.9% | 40.1 MB/s ±1.7% |
| ChaCha20-Poly1305 | 1,024 bytes | 611 MB/s ±2.3% | 643 MB/s ±1.3% | 227 MB/s ±1.4% |
| ChaCha20-Poly1305 | 16,384 bytes | 2,398 MB/s ±2.1% | 2,681 MB/s ±2.3% | 317 MB/s ±3.6% |
| ChaCha20-Poly1305 | 1,048,576 bytes | 2,926 MB/s ±7.6% | 3,368 MB/s ±2.9% | 331 MB/s ±4.0% |
| HMAC-SHA-256 | 32 bytes | 722,746/s ±1.2% | 765,350/s ±0.7% | 323,051/s ±1.9% |
| Argon2id | hash | 56.3/s ±24% | 46.7/s ±24% | 10.7/s ±63% |
| scrypt | hash | 3.54/s ±38% | 3.11/s ±44% | 2.62/s ±11% |
| PBKDF2-SHA-256 | hash | 16.4/s ±42% | 16.7/s ±17% | 1.93/s ±69% |
| Ed25519 | sign | 68,030/s ±0.6% | 57,226/s ±1.4% | 2,074/s ±2.1% |
| Ed25519 | verify | 15,462/s ±0.9% | 30,412/s ±2.5% | 923/s ±1.9% |
| ECDSA-P-256 | sign | 1,665/s ±2.7% | 1,678/s ±0.6% | 2,626/s ±3.1% |
| ECDSA-P-256 | sign_randomized | 69,460/s ±6.5% | 1,682/s ±1.2% | 2,577/s ±2.8% |
| ECDSA-P-256 | verify | 17,112/s ±5.8% | 3,415/s ±4.4% | 611/s ±8.5% |
| ECDSA-P-384 | sign | 462/s ±0.5% | 457/s ±5.0% | 1,426/s ±3.1% |
| ECDSA-P-384 | sign_randomized | 13,095/s ±0.8% | 463/s ±1.0% | 1,414/s ±1.4% |
| ECDSA-P-384 | verify | 4,982/s ±0.5% | 932/s ±0.8% | 299/s ±1.7% |
| ECDSA-secp256k1 | sign | 3,072/s ±0.6% | 3,091/s ±0.6% | 2,550/s ±1.6% |
| ECDSA-secp256k1 | verify | 4,574/s ±1.2% | 6,442/s ±0.7% | 855/s ±1.8% |
| Schnorr | sign | 2,804/s ±13% | 2,808/s ±3.3% | 537/s ±9.6% |
| Schnorr | verify | 6,911/s ±12% | 6,777/s ±15% | 872/s ±3.0% |
| Recovery | recover | 6,515/s ±2.5% | 6,582/s ±1.6% | 834/s ±26% |
| X25519 | agree | 44,072/s ±5.0% | 32,132/s ±1.6% | 1,051/s ±19% |
| ML-KEM-768 | encapsulate | 87,168/s ±5.4% | 11,316/s ±7.1% | 13,180/s ±3.8% |
| ML-KEM-768 | decapsulate | 42,112/s ±2.6% | 5,513/s ±2.3% | 10,287/s ±3.4% |
| X-Wing | encapsulate | 24,974/s ±9.5% | 6,732/s ±15% | 585/s ±5.3% |
| X-Wing | decapsulate | 18,891/s ±22% | 4,151/s ±1.4% | 624/s ±26% |
| ML-DSA-65 | sign | 678/s ±3.1% | 680/s ±32% | 1,521/s ±2.1% |
| ML-DSA-65 | verify | 28,470/s ±5.4% | 8,741/s ±1.1% | 4,332/s ±2.8% |
| SLH-DSA-SHA2-128f | sign | 59.1/s ±2.2% | 59.0/s ±0.5% | 41.0/s ±3.2% |
| SLH-DSA-SHA2-128f | verify | 2,092/s ±0.8% | 2,100/s ±5.3% | 645/s ±3.9% |

**The first two columns are native code, and the third is JavaScript.** Node compiles it while it runs. So a row says how long a call takes, and not which code is written better.

## What the numbers say

- **Hashes and ciphers with long input** are the fastest rows, because AWS-LC and the `std.crypto` of Blood use the instructions of the processor for SHA-256 and AES.
- **Short messages cost more for each byte.** Each call of a cipher also wipes the stack that it used, and that time is the same for 64 bytes and for 16 KB.
- **AWS-LC is not always the faster one.** Its `verify` of Ed25519 is slower here, because we run a second one for [the keys that AWS-LC takes and we refuse](implementations.md#what-runs-on-what). Pure Blood is also faster for short hashes, SHA3-256, ChaCha20-Poly1305, and `verify` over secp256k1.
- **Some rows are the same code in both columns.** Signing with ECDSA and ML-DSA, Schnorr, public key recovery, and SLH-DSA run in [pure Blood](implementations.md#what-runs-on-what) with both.
- **`sign_randomized` is about 40 times as fast as `sign` over P-256** with AWS-LC, and about 28 times over P-384. It promises [no equal signatures, and has no check](curves.md#sign-many-tokens). In pure Blood it is the same code as `sign`.
- **The rows of ECDSA are from another run than the rest,** on the same computer.
- **A password hash is slow on purpose.** The three rows use the least that OWASP names, which are [the defaults](passwords.md#settings). One call of Argon2id takes about 20 milliseconds, and one of scrypt about 300. These rows are from another run than the rest. Other programs ran at the same time in three of its seven rounds, so the numbers after ± are large.

### Where noble-blood is slower

- **Signing with ML-DSA.** Our signer makes [each signature twice](post-quantum.md#when-the-computer-makes-an-error) and compares the two, and it makes the whole key from the seed in each call. The noble library signs one time, with a key that it expanded before.
- **`sign` with ECDSA over P-256 and P-384.** Our signer [checks each new signature](curves.md#ecdsa-over-p-256) before it gives it to you. The noble library does not by default. With AWS-LC, `sign_randomized` is the fast one.
- **ML-KEM-768 in pure Blood,** both calls. For `decapsulate`, our secret key is the seed, so the call makes the whole key from it each time. The noble library takes the expanded key. With AWS-LC, both calls are faster than the ones in JavaScript.

## A small program

This program makes a public key, signs one message with Ed25519, and verifies it. The time is from the start of the process to its end, and it has the work of Bash to start it. The program `true` of GNU shows how much that is, because it does nothing.

| Small program | Size | Start, work, and end | Peak memory |
| --- | ---: | ---: | ---: |
| AWS-LC | 2,792,024 bytes | 1.01 ms ±1.5% | 2.5 MB |
| pure Blood | 305,656 bytes | 0.84 ms ±1.8% | 2.0 MB |
| `true`, which does nothing | | 0.89 ms ±1.7% | |

## How it is measured

- **The same calls.** Each side gets the same keys, messages, and randomness, and takes them through its public API. The script compares a hash of the results and stops when two of them differ. The noble libraries run with the rules of ours, such as no signature of Ed25519 that only ZIP 215 allows.
- **One core.** Every program runs on the same core, one after the other.
- **The median of all rounds.** A round has every case with each of the three. The order changes from round to round. The number after ± is half of the distance between the slowest and the fastest round, in percent of the median. No round is thrown away.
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

It gets the noble libraries at the versions that the [test vectors](vectors.md#random-input) use. The variable `BENCH_CORE` picks another core, and `BENCH_ROUNDS` another number of rounds. With the name of a file after the command, it also writes every round into that file as JSON.

CI does not run it, because its machines do other work at the same time.
