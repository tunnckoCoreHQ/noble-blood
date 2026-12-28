---
description: X-Wing and ML-KEM, how two sides agree on a secret, and what a forged ciphertext gives
---

# Post-quantum

**Do not use this in production.** Blood is a pre-alpha language, and nobody audited its cryptography or this library.

The package `noble_blood.pq` lets two sides agree on a shared secret even when others read everything that they send. The algorithms are made to hold also against an attacker with a large quantum computer. Each one is a type for the functions of [noble_blood.core](interfaces.md#key-encapsulation).

| Type | Secret key | Public key | Ciphertext | Specification |
| --- | --- | --- | --- | --- |
| `XWing` | 32 bytes | 1216 bytes | 1120 bytes | [draft-connolly-cfrg-xwing-kem-11](https://datatracker.ietf.org/doc/html/draft-connolly-cfrg-xwing-kem-11) |
| `MlKem768` | 64 bytes | 1184 bytes | 1088 bytes | [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) |
| `MlKem1024` | 64 bytes | 1568 bytes | 1568 bytes | [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) |
| `MlKem512` | 64 bytes | 800 bytes | 768 bytes | [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) |

The shared secret has 32 bytes in each of them.

Use `XWing` when you are free to choose. It runs ML-KEM-768 and X25519 together, so its secret holds as long as one of the two does. It is still a draft, and a later one can change it. Take an ML-KEM alone when a protocol asks for it.

## Send a message to a public key

The receiver makes a secret key and publishes the public key. The sender calls `encapsulate` with it, and gets a ciphertext to send and a shared secret. The receiver gets the same secret from the ciphertext with `decapsulate`.

The secret is not the message. Derive a key from it, and encrypt with a [cipher](ciphers.md):

```rust
pub struct Letter { pub encapsulated: Vec<u8>, pub message: Vec<u8> }

fn cipher_key(secret: noble_blood.core.SharedSecret) -> noble_blood.core.SecretKey<noble_blood.ciphers.XChaCha20Poly1305> fails { noble_blood.core.Error } {
    let bytes = noble_blood.hashes.hkdf<noble_blood.hashes.Sha256>([], secret.expose_bytes(), "my app, letters, version 1", 32)?
    noble_blood.core.SecretKey.from_mut<noble_blood.ciphers.XChaCha20Poly1305>(mut bytes.view_of_mut())?
}

pub fn write_letter(public_key: [u8], message: [u8]) -> Letter needs { std.sys.Random } fails { noble_blood.core.Error, std.os.Errno } {
    let (encapsulated, secret) = noble_blood.core.encapsulate<noble_blood.pq.XWing>(public_key, { n => std.sys.Random.bytes(n)? })?
    defer secret.wipe()
    let key = cipher_key(secret)?
    defer key.wipe()
    Letter { encapsulated, message: noble_blood.core.encrypt(key, [0u8; 24], [], message)? }
}

pub fn read_letter(key: noble_blood.core.SecretKey<noble_blood.pq.XWing>, letter: Letter) -> Vec<u8> fails { noble_blood.core.Error } {
    let secret = noble_blood.core.decapsulate(key, letter.encapsulated.view_of())?
    defer secret.wipe()
    let cipher = cipher_key(secret)?
    defer cipher.wipe()
    noble_blood.core.decrypt(cipher, [0u8; 24], [], letter.message.view_of())?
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

Nothing here proves who made a public key or a ciphertext. Somebody between the two sides can replace the public key with their own, and read everything. So get the public key over a way that you trust, or check a [signature](curves.md) over it.

Who gets the secret key later can read every ciphertext that was made for it. Make a new key for each connection when that matters, and wipe it afterwards.

## What is refused

These errors depend only on bytes that everybody can see:

- **`WrongLength`:** the public key or the ciphertext does not have the length of the algorithm, or your source gave another number of random bytes.
- **`InvalidPublicKey`:** `encapsulate` gives it for bytes that no secret key has as its public key. In ML-KEM, that is a number that is not below 3329.
- **`InvalidPublicKey` and `InvalidCiphertext` in X-Wing:** the part of X25519 is one of the few points that give zero for every secret key. No honest side sends one. These are the only forged ciphertexts with an error. The draft has no such check, so another library can give a secret for them.

## The formats

- **The secret key of ML-KEM is the seed,** `d` and then `z` in the words of FIPS 203. Some libraries store the longer decapsulation key of 1632, 2400, or 3168 bytes. This library does not take it, and the seed cannot be computed from it.
- **The secret key of X-Wing is the seed of 32 bytes** of the draft.
- **Public keys and ciphertexts** have the bytes of the specification. In X-Wing, the part of ML-KEM-768 comes first, and then the 32 bytes of X25519.

An encapsulation takes 32 random bytes in ML-KEM and 64 in X-Wing. Who knows them knows the shared secret. So `encapsulate` asks your source for them and wipes them, and you never hold them.

## Secrets in memory

The type `SharedSecret` must end in `wipe()` on every path, or the code does not compile, like a [secret key](interfaces.md#secret-keys). The library wipes the keys that it derives, and the stack that it used. Registers are not wiped, and a trap ends the program without a wipe.

Each call needs about 64 KB of stack, and about 130 KB in a build with `--dev`.
