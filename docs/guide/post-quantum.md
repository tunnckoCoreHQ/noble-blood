---
description: X-Wing and ML-KEM, how two sides agree on a secret, what a forged ciphertext gives, and signatures with ML-DSA and SLH-DSA
---

# Post-quantum

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library. That includes the calls of AWS-LC.

The package `noble_blood.pq` lets two sides agree on a shared secret even when others read everything that they send. It also [signs](#signatures). The algorithms are made to hold also against an attacker with a large quantum computer. Each one is a type for the functions of [noble_blood.core](interfaces.md).

## Key encapsulation

| Type | Secret key | Public key | Ciphertext | Specification |
| --- | --- | --- | --- | --- |
| `XWing` | 32 bytes | 1216 bytes | 1120 bytes | [draft-connolly-cfrg-xwing-kem-11](https://datatracker.ietf.org/doc/html/draft-connolly-cfrg-xwing-kem-11) |
| `MlKem768` | 64 bytes | 1184 bytes | 1088 bytes | [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) |
| `MlKem1024` | 64 bytes | 1568 bytes | 1568 bytes | [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) |
| `MlKem512` | 64 bytes | 800 bytes | 768 bytes | [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) |

The shared secret has 32 bytes in each of them.

Use `XWing` when you are free to choose. It runs ML-KEM-768 and X25519 together, so its secret holds as long as one of the two does. It is still a draft, and a later one can change it. Take an ML-KEM alone when a protocol asks for it. For X25519 or ECDH alone, see [Key agreement](curves.md#key-agreement). They do not hold against a large quantum computer.

## Send a message to a public key

The receiver makes a secret key and publishes the public key. The sender calls `encapsulate` with it, and gets a ciphertext to send and a shared secret. The receiver gets the same secret from the ciphertext with `decapsulate`.

The secret is not the message. Derive a key from it, and encrypt with a [cipher](ciphers.md):

```rust
pub struct Letter {
    pub encapsulated: Vec<u8>,
    pub message: Vec<u8>,
}

fn cipher_key(
    secret: noble_blood.core.SharedSecret,
) -> noble_blood.core.SecretKey<
    noble_blood.ciphers.XChaCha20Poly1305
>
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    let bytes = noble_blood.hashes.hkdf<
        noble_blood.hashes.Sha256
    >(
        [],
        secret.expose_bytes(),
        "my app, letters, version 1",
        32,
    )?

    noble_blood.core.SecretKey.from_mut<
        noble_blood.ciphers.XChaCha20Poly1305
    >(mut bytes.view_of_mut())?
}

pub fn write_letter(
    public_key: [u8],
    message: [u8],
) -> Letter
    needs {
        noble_blood.core.Crypto,
        std.sys.Random,
    }
    fails {
        noble_blood.core.Error,
        std.os.Errno,
    }
{
    let (encapsulated, secret) =
        noble_blood.core.encapsulate<
            noble_blood.pq.XWing
        >(
            public_key,
            { n => std.sys.Random.bytes(n)? },
        )?
    defer secret.wipe()

    let key = cipher_key(secret)?
    defer key.wipe()

    let ciphertext = noble_blood.core.encrypt(
        key,
        [0u8; 24],
        [],
        message,
    )?
    Letter { encapsulated, message: ciphertext }
}

pub fn read_letter(
    key: noble_blood.core.SecretKey<
        noble_blood.pq.XWing
    >,
    letter: Letter,
) -> Vec<u8>
    needs { noble_blood.core.Crypto }
    fails { noble_blood.core.Error }
{
    let secret = noble_blood.core.decapsulate(
        key,
        letter.encapsulated.view_of(),
    )?
    defer secret.wipe()

    let cipher = cipher_key(secret)?
    defer cipher.wipe()

    noble_blood.core.decrypt(
        cipher,
        [0u8; 24],
        [],
        letter.message.view_of(),
    )?
}
```

The nonce of zeros is right only here, because each letter has a key of its own that encrypts one message. For more messages under one key, see [The nonce](ciphers.md#the-nonce).

## A forged ciphertext gives no error

**The function `decapsulate` cannot tell you that a ciphertext is wrong.** When somebody changed it, or made it for another key, you get 32 bytes that look like any other shared secret. They are wrong, nobody else has them, and there is no error.

Both specifications want it so. An attacker who learns which changed ciphertexts are refused can compute the secret key from that, over many tries.

So treat a new shared secret as unproven, and let the next step find out:

- **Decrypt with it.** A wrong secret gives a wrong key, and `decrypt` then fails with `DecryptionFailed`, as in the example.
- **Or let the other side prove it.** Each side sends an authentication code over the messages so far, made with a key from the secret. Check it with [verify_hmac](hashes.md#hmac).

Until then, send nothing that depends on the secret, and tell the sender only that the message did not decrypt.

## Whose public key it is

A key encapsulation does not prove who made a public key or a ciphertext. Somebody between the two sides can replace the public key with their own, and read everything. So get the public key over a way that you trust, or check a [signature](#signatures) over it.

Who gets the secret key later can read every ciphertext that was made for it. Make a new key for each connection when that matters, and wipe it afterwards.

## What is refused

These errors depend only on bytes that everybody can see:

- **`WrongLength`:** the public key or the ciphertext does not have the length of the algorithm, or your source gave another number of random bytes.
- **`InvalidPublicKey`:** `encapsulate` gives it for bytes that no secret key has as its public key. In ML-KEM, that is a number that is not below 3329.
- **`InvalidPublicKey` and `InvalidCiphertext` in X-Wing:** the part of X25519 is one of the few points that give zero for every secret key. No honest side sends one. These are the only forged ciphertexts with an error. The draft has no such check, so another library can give a secret for them.

## The formats

- **The secret key of ML-KEM is the seed,** `d` and then `z` in the words of FIPS 203. Some libraries store the longer decapsulation key of 1632, 2400, or 3168 bytes. This library does not take it, and the seed cannot be computed from it.
- **The secret key of X-Wing is the seed of 32 bytes** of the draft.
- **The secret key of ML-DSA is the seed of 32 bytes,** `xi` in the words of FIPS 204. Some libraries store the longer key of 2560, 4032, or 4896 bytes. This library does not take it, and the seed cannot be computed from it.
- **The secret key of SLH-DSA is `SK.seed`, `SK.prf`, and `PK.seed`** in the words of FIPS 205. The key of the standard has `PK.root` after them. To use such a key here, take its first three quarters. To get it back, add the second half of the public key.
- **Public keys, ciphertexts, and signatures** have the bytes of the specification. In X-Wing, the part of ML-KEM-768 comes first, and then the 32 bytes of X25519.

An encapsulation takes 32 random bytes in ML-KEM and 64 in X-Wing. Who knows them knows the shared secret. So `encapsulate` asks your source for them and wipes them, and you never hold them.

## Signatures

There are two algorithms:

- **ML-DSA** of [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) signs and verifies fast, and its signatures have 2 to 5 KB. It rests on a problem over lattices, as ML-KEM does. Take it when nothing speaks against it.
- **SLH-DSA** of [FIPS 205](https://csrc.nist.gov/pubs/fips/205/final) signs with nothing but a hash. When the hash holds, so do the signatures. But the signatures are large, and it takes long to make one.

For signatures over elliptic curves, which are smaller, see [Curves](curves.md). They do not hold against a large quantum computer.

```rust
pub fn sign_and_verify(message: [u8]) -> bool
    needs {
        noble_blood.core.Crypto,
        std.sys.Random,
    }
    fails {
        noble_blood.core.Error,
        std.os.Errno,
    }
{
    let key: noble_blood.core.SecretKey<
        noble_blood.pq.MlDsa65
    > = noble_blood.core.SecretKey.generate({
        n => std.sys.Random.bytes(n)?
    })?
    defer key.wipe()

    let public = noble_blood.core.public_key(key)
    let randomness = std.sys.Random.bytes(32)?
    let sig =
        noble_blood.core.sign_with_randomness(
            key,
            message,
            randomness.view_of(),
        )?

    noble_blood.core.verify<
        noble_blood.pq.MlDsa65
    >(public.view_of(), message, sig.view_of())
}
```

The message can have any length. A signature is over the whole message, so do not hash it first.

### ML-DSA

Each of the three parameter sets is a type:

| Type | Secret key | Public key | Signature | Randomness | About as strong as |
| --- | --- | --- | --- | --- | --- |
| `MlDsa44` | 32 bytes | 1312 bytes | 2420 bytes | 32 bytes | SHA-256 against a collision |
| `MlDsa65` | 32 bytes | 1952 bytes | 3309 bytes | 32 bytes | AES-192 |
| `MlDsa87` | 32 bytes | 2592 bytes | 4627 bytes | 32 bytes | AES-256 |

These are the times in microseconds, on one core of an AMD Ryzen 5 5625U. With [AWS-LC](implementations.md), the public key and `verify` run there. The signer is pure Blood with both:

| Type | Public key, AWS-LC | Verify, AWS-LC | Public key, pure Blood | Verify, pure Blood | Sign |
| --- | ---: | ---: | ---: | ---: | ---: |
| `MlDsa44` | 21 | 21 | 67 | 74 | 760 |
| `MlDsa65` | 35 | 35 | 112 | 114 | 1200 |
| `MlDsa87` | 53 | 54 | 169 | 172 | 1340 |

The time to sign is an average over messages that [CCTV](https://github.com/C2SP/CCTV/tree/main/ML-DSA/benchmark) picked for that. The signer tries until a signature tells nothing about the key, four to five times, and some messages need many more. That number of tries can show in the time, and FIPS 204 allows it. It tells nothing about the secret key. But with `sign`, it can tell something about the message, so use `sign_with_randomness` when the message is confidential.

### SLH-DSA

The type `SlhDsa` takes one of twelve parameter sets, such as `SlhDsa<Sha2_128s>`. The number is the strength in bits, `s` has small signatures, and `f` signs fast. Each has a version with SHA-2 and one with SHAKE256, which have the same lengths:

| Parameter set | Secret key | Public key | Signature | Randomness |
| --- | --- | --- | --- | --- |
| `Sha2_128s`, `Shake_128s` | 48 bytes | 32 bytes | 7856 bytes | 16 bytes |
| `Sha2_128f`, `Shake_128f` | 48 bytes | 32 bytes | 17088 bytes | 16 bytes |
| `Sha2_192s`, `Shake_192s` | 72 bytes | 48 bytes | 16224 bytes | 24 bytes |
| `Sha2_192f`, `Shake_192f` | 72 bytes | 48 bytes | 35664 bytes | 24 bytes |
| `Sha2_256s`, `Shake_256s` | 96 bytes | 64 bytes | 29792 bytes | 32 bytes |
| `Sha2_256f`, `Shake_256f` | 96 bytes | 64 bytes | 49856 bytes | 32 bytes |

These are the times in milliseconds, on one core of an AMD Ryzen 5 5625U, which has instructions for SHA-256:

| Set | Public key, SHA-2 | Sign, SHA-2 | Verify, SHA-2 | Public key, SHAKE | Sign, SHAKE | Verify, SHAKE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `128s` | 26 | 460 | 0.2 | 95 | 1700 | 0.7 |
| `128f` | 0.4 | 21 | 0.6 | 1.4 | 70 | 1.9 |
| `192s` | 41 | 920 | 0.4 | 136 | 2800 | 1.0 |
| `192f` | 0.6 | 36 | 0.9 | 2.2 | 117 | 3.0 |
| `256s` | 26 | 770 | 0.5 | 89 | 2400 | 1.5 |
| `256f` | 1.6 | 72 | 0.9 | 5.7 | 245 | 2.9 |

- **Take an `s` set** when somebody signs seldom and many verify or store the signatures, such as for a release of a program. It also verifies faster.
- **Take an `f` set** when signing has to be quick.
- **Take SHA-2** when the processor has instructions for it, because it is faster there.

### Extra randomness

The function `sign` gives the same signature each time. Both standards allow that, and their default is extra randomness, which `sign_with_randomness` takes. It makes errors of the computer and measurements of its power use harder to exploit. Use it when you have a source of random bytes. A bad source does not make the signature weaker than the one of `sign`.

### When the computer makes an error

One wrong bit in memory while signing can give a signature that tells others the secret key of ML-DSA, or lets them forge more signatures of SLH-DSA. The function `verify` can call such a signature valid. So the signer makes each signature twice and compares the two. When they differ, you get `SigningFailed` and no signature. The times above have both.

It does not find a secret key or a message that was already wrong before the call. It also does not find an error that is the same both times, such as one that stays in the memory of the program, and such a signature can still give the key away or let others forge.

### What verify refuses

The function `verify` is true only for the exact message, public key, and parameter set. It is false for a wrong length and for every changed bit, and it never fails. A signature of ML-DSA ends with a list of places, and only one order of that list is valid.

### What it does not do

- **No context.** Both standards let a signer add a context of up to 255 bytes. Here it is always empty, so a signature with another one is refused.
- **No signature of a digest.** The versions "HashML-DSA" and "HashSLH-DSA" are not here, and their signatures are refused.

## Secrets in memory

The type `SharedSecret` must end in `wipe()` on every path, or the code does not compile, like a [secret key](interfaces.md#secret-keys). The library wipes the keys that it derives, and the stack that it used. Registers are not wiped, and a trap ends the program without a wipe.

Each call needs about 64 KB of stack, and about 130 KB in a build with `--dev`. The public key of ML-DSA with AWS-LC needs about 130 KB, and twice as much with `--dev`. Signing with ML-DSA also takes about 110 KB of the heap. Signing with SLH-DSA also takes up to 600 KB of the heap and a copy of the message.
